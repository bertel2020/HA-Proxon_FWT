"""Controller of the hot water heat pump (TWWP): runs `twwp.decide` and applies the result.

Free of Home Assistant imports: the readings, the switch calls and the storage
are passed in, so the controller can be unit tested with plain pytest.

In dry-run mode (`control` off, the default) nothing is switched. The
controller keeps its own state and reports what it would switch, so it can run
next to an existing automation and be compared with it before it takes over.
"""
from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass, field
from typing import Any, Protocol

from .twwp import (
    CONF_CONTROL,
    CONF_ENABLE_PV_SWITCH,
    CONF_ENABLE_SWITCH,
    CONF_MIN_OFF,
    CONF_MIN_ON,
    DEFAULT_HYSTERESIS,
    DEFAULT_LOCK_MINUTES,
    DEFAULT_TARGETS,
    HYST_RANGE,
    PROGRAM_OFF,
    PROGRAMS,
    PV_NONE,
    PV_STATES,
    PV_TOO_COLD,
    REASON_LOCKED,
    REASON_NONE,
    REASON_PV_END,
    REASON_SENSOR_UNAVAILABLE,
    TARGET_MAX_C,
    TARGET_MIN_C,
    TwwpDecision,
    target_order_violation,
    build_input,
    decide,
    lock_active,
)

_LOGGER = logging.getLogger(__name__)

RUN_INTERVAL = 60  # seconds between two decisions
# A missing sensor or target only triggers the fail-safe after this long. Right after a (re)start of
# Home Assistant the foreign sensors are often still "unavailable"; until then nothing is changed.
SAVE_DELAY = 10  # seconds: a dragged slider writes once, not once per step
SENSOR_GRACE = 180


class Store(Protocol):
    async def async_load(self) -> Any: ...
    async def async_save(self, data: Any) -> None: ...
    # optional: Home Assistant's Store collects quick changes (a dragged slider) into one write
    # def async_delay_save(self, data_func: Callable[[], Any], delay: float = 0) -> None: ...


@dataclass
class TwwpState:
    """What the entities show."""

    control: bool = False
    water: float | None = None
    program: str = PROGRAM_OFF
    pv_status: str = PV_NONE
    targets: dict[str, float] = field(default_factory=lambda: dict(DEFAULT_TARGETS))
    hysteresis: dict[str, float] = field(default_factory=lambda: dict(DEFAULT_HYSTERESIS))
    reason: str | None = None
    last_run: float | None = None
    last_error: str | None = None
    # Switches the decision wants in another state than they are in now: [(entity_id, "on"|"off")].
    planned: list[tuple[str, str]] = field(default_factory=list)
    # Last seen state of the main enable switch and when it changed (for the minimum run/pause time).
    switch_state: str | None = None
    switch_since: float | None = None


class TwwpController:
    """One heat pump: keeps program and targets, decides, and (if enabled) switches."""

    def __init__(
        self,
        config: Mapping[str, Any],
        read_state: Callable[[str], str | None],
        call_service: Callable[[str, str], Awaitable[None]],
        store: Store,
        clock: Callable[[], float] = time.time,
    ) -> None:
        self._config = config
        self._read = read_state
        self._call = call_service  # (entity_id, "on" | "off") -> switches the entity
        self._store = store
        self._clock = clock
        self._lock = asyncio.Lock()
        self._delay_save = False  # the next save follows a slider step: let the store collect them
        self._warned: set[str] = set()  # switches whose failure was already logged (one line per outage, not one per minute)
        self._saved: dict[str, Any] | None = None  # what the store holds, to skip identical writes
        self._missing_since: float | None = None  # since when a sensor or target is missing
        self._listeners: list[Callable[[], None]] = []
        # The setup form no longer asks for it; a value in the config is only the starting point.
        self.state = TwwpState(control=bool(config.get(CONF_CONTROL, False)))

    @property
    def control(self) -> bool:
        """True: the controller switches. False: dry run, it only reports what it would switch."""
        return self.state.control

    async def async_set_control(self, on: bool) -> None:
        """Switch between dry run and controlling, and decide again right away."""
        self.state.control = bool(on)
        await self.async_run()

    @property
    def switches(self) -> list[str]:
        """The enable switches this controller operates."""
        return [e for e in (self._config.get(CONF_ENABLE_SWITCH), self._config.get(CONF_ENABLE_PV_SWITCH)) if e]

    def add_listener(self, listener: Callable[[], None]) -> Callable[[], None]:
        self._listeners.append(listener)
        return lambda: self._listeners.remove(listener)

    def _notify(self) -> None:
        for listener in list(self._listeners):
            listener()

    async def async_load(self) -> None:
        """Restore program and targets saved by an earlier run."""
        data = await self._store.async_load()
        if not isinstance(data, dict):
            return
        if isinstance(data.get("control"), bool):
            self.state.control = data["control"]
        if data.get("program") in PROGRAMS:
            self.state.program = data["program"]
        if data.get("pv_status") in PV_STATES:
            self.state.pv_status = data["pv_status"]
        if data.get("switch_state") in ("on", "off"):
            self.state.switch_state = data["switch_state"]
            since = data.get("switch_since")
            if isinstance(since, (int, float)) and not isinstance(since, bool):
                self.state.switch_since = float(since)
        saved = data.get("targets")
        if isinstance(saved, dict):
            for key in self.state.targets:
                value = saved.get(key)
                if isinstance(value, (int, float)) and not isinstance(value, bool):
                    self.state.targets[key] = min(TARGET_MAX_C, max(TARGET_MIN_C, float(value)))
        saved_h = data.get("hysteresis")
        if isinstance(saved_h, dict):
            for key, (low, high) in HYST_RANGE.items():
                value = saved_h.get(key)
                if isinstance(value, (int, float)) and not isinstance(value, bool) and low <= value <= high:
                    self.state.hysteresis[key] = float(value)

    async def _async_save(self, delayed: bool = False) -> None:
        """Save program, targets and so on, but only when they differ from what was saved last
        (the controller runs every minute; identical writes would only wear out SD cards)."""
        data = {
            "control": self.state.control,
            "program": self.state.program,
            "pv_status": self.state.pv_status,
            "targets": dict(self.state.targets),
            "hysteresis": dict(self.state.hysteresis),
            "switch_state": self.state.switch_state,
            "switch_since": self.state.switch_since,
        }
        if data == self._saved:
            return
        if delayed and hasattr(self._store, "async_delay_save"):
            self._store.async_delay_save(lambda: data, SAVE_DELAY)  # one write after the last step of a dragged slider
        else:
            await self._store.async_save(data)
        self._saved = data

    async def async_set_target(self, key: str, value: float) -> None:
        """Change a target temperature and decide again."""
        if key not in self.state.targets:
            raise KeyError(key)
        new = min(TARGET_MAX_C, max(TARGET_MIN_C, float(value)))
        if (bad := target_order_violation({**self.state.targets, key: new}, key)) is not None:
            raise ValueError(f"target {bad[0]} must not be above target {bad[1]}")
        self.state.targets[key] = new
        self._delay_save = True
        await self.async_run()

    async def async_set_hysteresis(self, key: str, value: float) -> None:
        """Change the start or stop band (kept inside the range the entity accepts) and decide again."""
        if key not in HYST_RANGE:
            raise KeyError(key)
        low, high = HYST_RANGE[key]
        self.state.hysteresis[key] = min(high, max(low, float(value)))
        self._delay_save = True
        await self.async_run()

    def _observe_switch(self) -> None:
        """Note when the main enable switch changed, also when somebody else changed it."""
        entity = self._config.get(CONF_ENABLE_SWITCH)
        current = self._read(entity) if entity else None
        if current in ("on", "off") and current != self.state.switch_state:
            # The first sighting has no known change time: nothing is held back then.
            self.state.switch_since = self._clock() if self.state.switch_state is not None else None
            self.state.switch_state = current

    def _only_ends_pv_release(self, decision: TwwpDecision) -> bool:
        """The end of the PV release leaves the main enable switch as it is (on): the minimum run and pause times
        protect the compressor and so only hold back switching that one, not the release of the higher PV target."""
        entity = self._config.get(CONF_ENABLE_SWITCH)
        return decision.reason == REASON_PV_END and bool(entity) and self._read(entity) == "on"

    def _locked(self) -> bool:
        return lock_active(
            self.state.switch_state,
            self.state.switch_since,
            self._clock(),
            float(self._config.get(CONF_MIN_ON, DEFAULT_LOCK_MINUTES)),
            float(self._config.get(CONF_MIN_OFF, DEFAULT_LOCK_MINUTES)),
        )

    async def async_run(self) -> TwwpDecision:
        """Decide once and apply the decision (if control is on)."""
        async with self._lock:
            inp = build_input(self._read, self._config, self.state.program, self.state.targets, self.state.hysteresis)
            decision = decide(inp)
            # A missing PV reading reads as "no PV power": the end of the PV program waits for the same grace
            # period as the other sensors (a restart or a short cloud outage must not end it).
            pv_gap = (
                decision.reason == REASON_PV_END
                and decision.pv_status != PV_TOO_COLD  # the frost limit is no reading gap
                and (inp.pv_power is None or inp.pv_power_avg is None)
            )
            if decision.reason == REASON_SENSOR_UNAVAILABLE or pv_gap:
                now = self._clock()
                if self._missing_since is None:
                    self._missing_since = now
                if now - self._missing_since < SENSOR_GRACE:
                    decision = TwwpDecision(REASON_SENSOR_UNAVAILABLE)  # short gap: change nothing yet
            else:
                self._missing_since = None
            state = self.state
            self._observe_switch()
            if (
                decision.reason != REASON_SENSOR_UNAVAILABLE
                and decision.reason != REASON_NONE
                and self._locked()
                and not self._only_ends_pv_release(decision)
            ):
                # Held back: neither program nor switches change; the PV status is still tracked.
                decision = TwwpDecision(REASON_LOCKED, pv_status=decision.pv_status)
            state.reason = decision.reason
            state.water = inp.water
            state.last_run = self._clock()
            if decision.pv_status is not None:
                state.pv_status = decision.pv_status
            if decision.program is not None:
                state.program = decision.program

            wanted = [
                (self._config.get(CONF_ENABLE_SWITCH), decision.enable),
                (self._config.get(CONF_ENABLE_PV_SWITCH), decision.enable_pv),
            ]
            state.planned = [
                (entity, "on" if on else "off")
                for entity, on in wanted
                if entity and on is not None and self._read(entity) != ("on" if on else "off")
            ]

            error = None
            if self.control:
                for entity, target in state.planned:
                    try:
                        await self._call(entity, target)
                        if entity == self._config.get(CONF_ENABLE_SWITCH):
                            state.switch_state, state.switch_since = target, self._clock()
                        self._warned.discard(entity)
                    except Exception as err:  # noqa: BLE001 - one failing switch must not stop the controller
                        error = f"{entity}: {err}"
                        if entity not in self._warned:  # an unreachable switch is tried every minute: log it once
                            self._warned.add(entity)
                            _LOGGER.warning("TWWP: switching %s %s failed: %s", entity, target, err)
            state.last_error = error
            await self._async_save(delayed=self._delay_save)
            self._delay_save = False
        self._notify()
        return decision

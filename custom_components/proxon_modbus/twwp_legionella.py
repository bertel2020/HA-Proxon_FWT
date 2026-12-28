"""Legionella protection of the hot water heat pump (TWWP): state and decision.

Pure (Home Assistant independent), so it can be unit tested with plain pytest.
The controller calls `step` about once a minute. While it returns "run", both
enable switches are meant to be on, whatever `twwp.decide` says; "end" is
returned once, when a run is over.

Times are epoch seconds; `LegionellaInput.local` is the same moment as local
wall-clock time (time window and "next day").
"""
from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import datetime, time, timedelta

KEY_DAYS = "days"  # interval: the water has to be hot again after this many days
KEY_TEMP = "temp"  # degC that counts as hot enough
KEY_HOLD = "hold"  # minutes the temperature has to be held
SETTINGS = {KEY_DAYS: (7, 90, 1), KEY_TEMP: (55, 65, 1), KEY_HOLD: (10, 180, 10)}  # min, max, step
DEFAULTS = {KEY_DAYS: 30.0, KEY_TEMP: 60.0, KEY_HOLD: 60.0}

HOLD_TOLERANCE = 2.0  # K below the target at which the hold time still goes on
HOLD_GAP = 300  # s without a reading after which the hold time starts again
PV_WAIT = 3 * 86400  # s a due run waits for PV surplus before it starts without
RUN_LIMIT = 12 * 3600  # s after which a run is given up
NOT_BEFORE_MAX = 2 * 86400  # s: a `not_before` further ahead than this cannot be genuine
WINDOW = (10, 16)  # local hours that count as day when there is no brightness reading

STATUSES = ("off", "ready", "due", "too_cold", "heating", "holding", "failed")


@dataclass
class LegionellaState:
    """What is remembered between calls (and saved across restarts)."""

    enabled: bool = False
    settings: dict[str, float] = field(default_factory=lambda: dict(DEFAULTS))
    last_reached: float | None = None
    due_since: float | None = None
    hold_since: float | None = None
    hold_seen: float | None = None  # last reading that belonged to the hold
    run_since: float | None = None
    run_begun: bool = False  # the run (or the last one) got as far as switching on; set by the controller
    peak: float | None = None  # highest water temperature of the run
    not_before: float | None = None  # no automatic start before this
    failed: bool = False
    failed_peak: float | None = None  # highest water temperature of the run that failed; a retry has its own `peak`
    status: str = "off"


@dataclass(frozen=True)
class LegionellaInput:
    """Readings for one call. None means unavailable."""

    water: float | None
    now: float
    local: datetime
    pv: bool
    too_cold: bool
    brightness: float | None
    day_above: float
    control: bool  # False: dry run, nothing is really switched


def track(state: LegionellaState, inp: LegionellaInput) -> bool:
    """Follow the hold time, in every program; True when one has just been completed.

    A missing reading neither completes the hold nor counts as seen; the hold goes on after a gap of up to HOLD_GAP.
    """
    target = state.settings[KEY_TEMP]
    if state.hold_since is not None and (
        state.hold_seen is None
        or (inp.water is not None and inp.water < target - HOLD_TOLERANCE)
        or inp.now - state.hold_seen > HOLD_GAP
    ):
        state.hold_since = state.hold_seen = None
    if inp.water is None:
        return False
    if state.hold_since is None:
        if inp.water < target:
            return False
        state.hold_since = inp.now
    state.hold_seen = inp.now
    if inp.now - state.hold_since < state.settings[KEY_HOLD] * 60:
        return False
    state.last_reached = inp.now
    state.failed, state.failed_peak = False, None
    state.not_before = state.due_since = None
    state.hold_since = state.hold_seen = None
    return True


def next_due(state: LegionellaState) -> float | None:
    """When the next run is due; None while it is unknown when the water was last hot (due at once)."""
    if state.last_reached is None:
        return None
    return state.last_reached + state.settings[KEY_DAYS] * 86400


def step(state: LegionellaState, inp: LegionellaInput) -> str | None:
    """Track the water, start or end a run and set `state.status`; "run", "end" or None."""
    # Times from the future (clock set far back, damaged store) must not keep a run going or block one for ever.
    if state.run_since is not None and state.run_since > inp.now:
        state.run_since = inp.now
    if state.not_before is not None and state.not_before > inp.now + NOT_BEFORE_MAX:
        state.not_before = None
    reached = track(state, inp)
    if not state.enabled:
        state.due_since = None
        state.failed, state.failed_peak = False, None
    else:
        due_at = next_due(state)
        if due_at is not None and inp.now < due_at:
            state.due_since = None
        elif state.due_since is None:
            state.due_since = inp.now

    result = None
    if state.run_since is not None:
        _record_peak(state, inp.water)
        if reached or not state.enabled:
            state.run_since = None
            result = "end"
        elif inp.now - state.run_since >= RUN_LIMIT:
            _give_up(state, inp)
            if inp.control:  # a dry run neither fails nor undoes an earlier failure
                state.failed, state.failed_peak = True, state.peak
            result = "end"
        else:
            result = "run"
    elif _may_start(state, inp):
        _begin(state, inp.now)  # not `start`: a retry keeps `failed` until it succeeds
        _record_peak(state, inp.water)
        result = "run"

    state.status = _status(state, inp)
    return result


def start(state: LegionellaState, now: float) -> None:
    """Start a run by hand; a run that is already going keeps its time limit."""
    if state.run_since is not None:
        return
    _begin(state, now)
    state.failed, state.failed_peak = False, None


def _begin(state: LegionellaState, now: float) -> None:
    state.run_since = now
    state.run_begun = False
    state.peak = None


def cancel(state: LegionellaState, inp: LegionellaInput) -> bool:
    """End the run without a result; no new automatic start before tomorrow. True if one was running."""
    if state.run_since is None:
        return False
    _give_up(state, inp)
    state.status = _status(state, inp)
    return True


def _give_up(state: LegionellaState, inp: LegionellaInput) -> None:
    """End an unsuccessful run and hold back the next one until local midnight."""
    state.run_since = None
    tomorrow = inp.local.date() + timedelta(days=1)
    state.not_before = datetime.combine(tomorrow, time(), tzinfo=inp.local.tzinfo).timestamp()


def _record_peak(state: LegionellaState, water: float | None) -> None:
    if water is not None and (state.peak is None or water > state.peak):
        state.peak = water


def _may_start(state: LegionellaState, inp: LegionellaInput) -> bool:
    """A due run starts with PV surplus, or without it by day once it has waited long enough."""
    if state.due_since is None or inp.too_cold:
        return False
    if state.not_before is not None and inp.now < state.not_before:
        return False
    if inp.pv:
        return True
    if inp.now - state.due_since < PV_WAIT:
        return False
    if inp.brightness is None:
        return WINDOW[0] <= inp.local.hour < WINDOW[1]
    return inp.brightness > inp.day_above


def _status(state: LegionellaState, inp: LegionellaInput) -> str:
    if not state.enabled:
        return "off"
    if state.run_since is not None:
        return "heating" if state.hold_since is None else "holding"
    if state.failed:
        return "failed"
    if state.due_since is None:
        return "ready"
    return "too_cold" if inp.too_cold else "due"


def dump(state: LegionellaState) -> dict:
    """The state as plain data for the storage."""
    return asdict(state)


def load(data: object) -> LegionellaState:
    """The state from stored data; whatever is missing or nonsense gets its default."""
    state = LegionellaState()
    if not isinstance(data, dict):
        return state
    state.enabled = data.get("enabled") is True
    state.failed = data.get("failed") is True
    stored = data.get("settings")
    if isinstance(stored, dict):
        for key, (low, high, _step) in SETTINGS.items():
            if (value := _number(stored.get(key))) is not None:
                state.settings[key] = min(max(value, float(low)), float(high))
    for key in ("last_reached", "due_since", "hold_since", "hold_seen", "run_since", "peak", "not_before", "failed_peak"):
        setattr(state, key, _number(data.get(key)))
    # A stored run without the mark counts as begun: its time limit then keeps counting.
    state.run_begun = data.get("run_begun", state.run_since is not None) is True
    if data.get("status") in STATUSES:
        state.status = data["status"]
    return state


def _number(value: object) -> float | None:
    """A finite number of sensible size (bool is not a number here), else None."""
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not -1e12 < value < 1e12:
        return None
    return float(value)

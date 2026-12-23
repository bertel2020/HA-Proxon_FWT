"""Pure (Home Assistant independent) logic: fan stage restore and run statistics.

Kept free of Home Assistant imports so it can be unit tested with plain pytest.
"""
from __future__ import annotations

import math
import time
from datetime import date, datetime
from typing import Any

ECO_MODES = frozenset({1, 2})
VALID_STAGES = frozenset({0, 1, 2, 3, 4})
FILTER_GRACE_DAYS = 21  # days between the unit's "change filter" message and the forced shutdown


# The unit preheats the fresh air with the heat pump (solenoid valve, not readable). Measured over 24 h the rise
# after the preheater is bimodal (about +1 K off, about +15 K on), so 5 K tells the two states apart.
PREHEAT_MIN_RISE = 5.0
# With the preheater on, the sensor after it reads about 3 K warmer than the air that reaches the exchanger on average.
# 0.8 of the rise keeps the recovery rate near its preheater-off value (about 83 %). Empirical, from one winter day.
PREHEAT_RISE_FACTOR = 0.8
# The unit does not report defrosting either. Bypass open while the compressor runs and the fresh air is below this
# temperature is read as defrost (same rule and value as in the frontend, www/lib/constants.js).
DEFROST_MAX_FRESH = 10.0


def preheat_active(fresh: float | None, post_preheat: float | None, supply_fan_rpm: float | None) -> bool | None:
    """Whether the heat pump preheater is warming the fresh air (derived from the rise after the preheater).

    Without airflow the sensor after the preheater drifts towards room temperature, so a stopped fan means off.
    """
    if fresh is None or post_preheat is None or supply_fan_rpm is None:
        return None
    return supply_fan_rpm > 0 and post_preheat - fresh >= PREHEAT_MIN_RISE


def defrost_active(
    bypass: bool | None, cooling: bool | None, compressor_rpm: float | None, fresh: float | None
) -> bool | None:
    """Whether the unit is defrosting the evaporator (derived, the defrost valve cannot be read)."""
    if bypass is None:
        return None
    if not bypass or cooling:
        return False
    if compressor_rpm is None or fresh is None:
        return None
    return compressor_rpm > 0 and fresh < DEFROST_MAX_FRESH


def exchanger_inlet(fresh: float, post_preheat: float | None) -> float:
    """Air temperature entering the exchanger: fresh air, plus most of the preheater's rise while it is on."""
    if post_preheat is not None and post_preheat - fresh >= PREHEAT_MIN_RISE:
        return fresh + PREHEAT_RISE_FACTOR * (post_preheat - fresh)
    return fresh


def heat_recovery(
    extract: float | None,
    fresh: float | None,
    pre_evaporator: float | None,
    bypass: bool = False,
    post_preheat: float | None = None,
) -> int | None:
    """Heat recovery rate of the cross-counterflow exchanger in percent.

    Uses the exhaust side after the exchanger ("before evaporator"), which the
    heat pump does not influence: (extract - exhaust) / (extract - inlet).
    The inlet is the fresh air, or while the heat pump preheater is on (the
    sensor after it is at least PREHEAT_MIN_RISE warmer) the corrected
    temperature after the preheater, see `exchanger_inlet`.
    None while the summer bypass is open (the exchanger is bypassed) or when
    the temperature difference is too small to be meaningful.
    """
    if bypass or extract is None or fresh is None or pre_evaporator is None:
        return None
    inlet = exchanger_inlet(fresh, post_preheat)
    if abs(extract - inlet) < 3:
        return None
    return round(max(0.0, min(100.0, (extract - pre_evaporator) / (extract - inlet) * 100)))


class FanStageTracker:
    """Remember the fan stage the user chose and say when to write it back.

    The unit raises the fan stage in the same poll in which the heat pump
    starts and never lowers it again. A stage is therefore only learned when
    the heat pump was off in the previous poll *and* in this one. When the
    heat pump stops, `update` returns the stage to restore.

    A stage is only learned when the unit reports a *different* one than in the
    poll before (or nothing is remembered yet), so that an unchanged stage does
    not overwrite the preference set in the select.
    """

    def __init__(self) -> None:
        self.enabled = False
        self.preferred: int | None = None
        self._prev_running: bool | None = None
        self._prev_stage: int | None = None
        self._guard = 0
        self._settle_stage: int | None = None
        self._settle_polls = 0

    def settle_to(self, stage: int, polls: int = 10) -> None:
        """Do not learn from the polls until the unit reports `stage` (or `polls` polls passed).

        After a boost the unit steps down one stage every minute or two; the stages on the way
        are not the user's choice and must not become the stage to restore later.
        """
        self._settle_stage, self._settle_polls = stage, polls

    def update(
        self, *, running: bool, mode: int | None, auto: bool, stage: int | None
    ) -> int | None:
        prev, self._prev_running = self._prev_running, running
        last_stage = self._prev_stage
        if stage in VALID_STAGES:
            self._prev_stage = stage  # also while running/auto: a raise seen there is no choice of the user later
        if mode not in ECO_MODES or auto or stage not in VALID_STAGES or running:
            return None
        if prev is True:
            if self.enabled and self.preferred is not None and stage != self.preferred:
                self._guard = 3
                return self.preferred
            return None
        if self._settle_polls:
            self._settle_polls -= 1
            if stage == self._settle_stage:
                self._settle_polls = 0
            else:
                return None  # still stepping down after a boost: don't adopt an intermediate stage
        if self._guard:
            self._guard -= 1
            if stage == self.preferred:
                self._guard = 0
            else:
                return None  # restore still settling: don't adopt the raised stage
        if self.preferred is None or (last_stage is not None and stage != last_stage):
            self.preferred = stage
        return None


class WriteTracker:
    """Check whether a value written to the unit was applied.

    Every "Soll" register has a matching "Ist" register (the room setpoint
    200+n is confirmed by 180+n, 305..313 by 306..314, PTC 301 by 302). The
    value sent is remembered per write register and compared with what the
    unit reports on the following polls. The write counts as applied once the
    two match, and as not applied when they still differ after `TIMEOUT`
    seconds (the unit may have rejected, clamped or overridden it). A unit
    that moves to the value in steps (the fan stage goes down one stage every
    minute or two) is not judged on an intermediate value: the deadline starts
    again whenever the reported value changes, up to `MAX_TIMEOUT` in total.
    Only the last write to a register counts, and a change made at the unit
    after the confirmation is not looked at.
    """

    TIMEOUT = 30  # seconds the unit gets to confirm a written value, or to change the reported one
    MAX_TIMEOUT = 300  # upper limit for the whole write, however often the reported value moves
    TOLERANCE = 0.5  # the write registers take whole numbers

    def __init__(self) -> None:
        self._writes: dict[int, dict[str, Any]] = {}
        self.not_applied_count = 0
        self._last_verdict: str | None = None

    def sent(self, key: int, value: float, now: float, stamp: Any = None) -> None:
        """Remember a value just written to register `key` (`now`: monotonic seconds, `stamp`: shown to the user)."""
        self._writes[key] = {"sent": value, "at": now, "stamp": stamp, "status": "pending", "confirmed": None, "moved": now}

    def pending(self) -> list[int]:
        """Write registers still waiting for a verdict."""
        return [key for key, entry in self._writes.items() if entry["status"] == "pending"]

    def check(self, key: int, confirmed: float | None, now: float) -> str | None:
        """Compare with the value the unit reports; return "confirmed" or "not_applied" when the verdict is new."""
        entry = self._writes.get(key)
        if entry is None or entry["status"] != "pending" or confirmed is None:
            return None
        previous, entry["confirmed"] = entry["confirmed"], confirmed
        if previous is not None and previous != confirmed:
            entry["moved"] = now  # the unit is on its way: give it another TIMEOUT
        if abs(confirmed - entry["sent"]) < self.TOLERANCE:
            entry["status"] = "confirmed"
        elif now - entry["moved"] >= self.TIMEOUT or now - entry["at"] >= self.MAX_TIMEOUT:
            entry["status"] = "not_applied"
            self.not_applied_count += 1
        else:
            return None
        self._last_verdict = entry["status"]
        return entry["status"]

    def overall(self) -> str:
        """"not_applied" until a later write is confirmed, else "pending" while one waits for its verdict, else "ok"."""
        if self._last_verdict == "not_applied":
            return "not_applied"
        return "pending" if self.pending() else "ok"

    def states(self) -> dict[int, dict[str, Any]]:
        """The last write of every register that was written."""
        return {key: self.state(key) for key in self._writes}

    def state(self, key: int) -> dict[str, Any] | None:
        """Last write to `key`: sent value, time, status and the value last seen from the unit."""
        entry = self._writes.get(key)
        if entry is None:
            return None
        return {"sent": entry["sent"], "stamp": entry["stamp"], "status": entry["status"], "confirmed": entry["confirmed"]}


def boost_kind(capabilities: dict[str, bool], function_block: dict[str, Any]) -> str | None:
    """How a boost (Stoßlüften) can be done right now: "intensive", "stage" (stage 4) or None."""
    if capabilities.get("intensive_ventilation_selectable"):
        return "intensive"
    if (
        function_block.get("operating_mode_read") in ECO_MODES
        and function_block.get("fan_stage_read") in VALID_STAGES
        and capabilities.get("fan_stage_4_selectable", True)
    ):
        return "stage"
    return None


class Boost:
    """A running boost: what to put back and when. Persisted so a restart cannot leave the unit boosted."""

    def __init__(self) -> None:
        self.until: float | None = None  # epoch seconds
        self.kind: str | None = None
        self.stage: int | None = None  # fan stage to restore ("stage" kind)
        self.auto = False  # fan auto to restore ("stage" kind)
        self.owner: str | None = None  # "ptc": fan raised for a PTC element, which then also ends it

    @property
    def active(self) -> bool:
        return self.until is not None

    def start(self, now: float, minutes: float, kind: str, stage: int | None, auto: bool, owner: str | None = None) -> None:
        if not self.active:  # extending a running boost keeps the original stage to restore
            self.kind, self.stage, self.auto, self.owner = kind, stage, auto, owner
        elif owner is None:  # someone starts a boost while the fan is up for a PTC: it is theirs now
            self.owner = None
        self.until = now + minutes * 60

    def remaining(self, now: float) -> float | None:
        return None if self.until is None else max(0.0, self.until - now)

    def clear(self) -> None:
        self.until = self.kind = self.stage = self.owner = None
        self.auto = False

    def as_dict(self) -> dict[str, Any]:
        return {"until": self.until, "kind": self.kind, "stage": self.stage, "auto": self.auto, "owner": self.owner}

    def load(self, data: dict[str, Any] | None) -> None:
        self.clear()
        if not data or not isinstance(data.get("until"), (int, float)) or data.get("kind") not in ("intensive", "stage"):
            return
        self.until, self.kind = float(data["until"]), data["kind"]
        self.stage = data["stage"] if data.get("stage") in VALID_STAGES else None
        self.auto = bool(data.get("auto"))
        self.owner = data["owner"] if data.get("owner") == "ptc" else None


class RunStats:
    """Heat pump runtime/starts and filter operating hours, persisted by the coordinator."""

    def __init__(self) -> None:
        self.hp_seconds = 0.0
        self.hp_starts = 0
        self.day: str | None = None
        self.hp_seconds_today = 0.0
        self.hp_starts_today = 0
        self.filter_seconds = 0.0
        self.recirc_seconds = 0.0
        self.filter_changed: float | None = None  # epoch seconds of the last device filter change
        self.filter_due_since: float | None = None  # epoch seconds the unit first reported "change filter"
        self._ack = False  # change confirmed by hand while the unit still reports "change due"
        self._prev_running: bool | None = None
        self._prev_filter: bool | None = None
        self._prev_recirc: bool | None = None

    def update(
        self,
        today: date,
        elapsed: float,
        *,
        running: bool | None,
        unit_on: bool | None,
        filter_due: bool | None,
        recirc_due: bool | None,
        ts: float | None = None,
    ) -> None:
        """Account for one poll. `elapsed` is the (capped) time since the last poll."""
        ts = time.time() if ts is None else ts
        iso = today.isoformat()
        if self.day != iso:
            self.day = iso
            self.hp_seconds_today = 0.0
            self.hp_starts_today = 0
        if running is not None:
            if running:
                self.hp_seconds += elapsed
                self.hp_seconds_today += elapsed
                if self._prev_running is False:
                    self.hp_starts += 1
                    self.hp_starts_today += 1
            self._prev_running = running
        if unit_on:
            self.filter_seconds += elapsed
            self.recirc_seconds += elapsed
        # "Change due" message of the device filter: remember when it appeared (the
        # forced shutdown follows FILTER_GRACE_DAYS later); falling back to "ok" means replaced.
        if filter_due is not None:
            if filter_due:
                if self.filter_due_since is None and not self._ack:
                    self.filter_due_since = ts
            else:
                if self._prev_filter or self.filter_due_since is not None:
                    self.mark_filter_changed(ts)
                self._ack = False
            self._prev_filter = filter_due
        if recirc_due is not None:
            if self._prev_recirc and not recirc_due:
                self.recirc_seconds = 0.0
            self._prev_recirc = recirc_due

    def mark_filter_changed(self, ts: float | None = None, *, manual: bool = False) -> None:
        self.filter_seconds = 0.0
        self.filter_changed = time.time() if ts is None else ts
        self.filter_due_since = None
        if manual and self._prev_filter:
            self._ack = True  # the unit still shows the message: don't restart the countdown

    def filter_age_days(self, ts: float | None = None) -> float | None:
        if self.filter_changed is None:
            return None
        return max(0.0, ((time.time() if ts is None else ts) - self.filter_changed) / 86400)

    def filter_shutdown_days(self, ts: float | None = None) -> int | None:
        """Whole days left until the forced shutdown, None while no message is active."""
        if self.filter_due_since is None:
            return None
        left = FILTER_GRACE_DAYS - ((time.time() if ts is None else ts) - self.filter_due_since) / 86400
        return max(0, math.ceil(left))

    def as_dict(self) -> dict[str, Any]:
        return {
            "filter_changed": self.filter_changed,
            "filter_due_since": self.filter_due_since,
            "hp_seconds": self.hp_seconds,
            "hp_starts": self.hp_starts,
            "day": self.day,
            "hp_seconds_today": self.hp_seconds_today,
            "hp_starts_today": self.hp_starts_today,
            "filter_seconds": self.filter_seconds,
            "recirc_seconds": self.recirc_seconds,
            "filter_ack": self._ack,
        }

    def load(self, data: dict[str, Any] | None) -> None:
        if not data:
            return
        self.hp_seconds = float(data.get("hp_seconds", 0))
        self.hp_starts = int(data.get("hp_starts", 0))
        self.day = data.get("day")
        self.hp_seconds_today = float(data.get("hp_seconds_today", 0))
        self.hp_starts_today = int(data.get("hp_starts_today", 0))
        self.filter_seconds = float(data.get("filter_seconds", 0))
        self.recirc_seconds = float(data.get("recirc_seconds", 0))
        self.filter_changed = data.get("filter_changed")
        self.filter_due_since = data.get("filter_due_since")
        self._ack = bool(data.get("filter_ack", False))

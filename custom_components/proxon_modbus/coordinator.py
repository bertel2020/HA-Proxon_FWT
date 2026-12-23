"""DataUpdateCoordinator for the Proxon FWT Modbus integration."""
from __future__ import annotations

import asyncio
import logging
import math
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import CALLBACK_TYPE, HomeAssistant
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.debounce import Debouncer
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.storage import Store
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed
from homeassistant.util import dt as dt_util
from modbus_connection import ModbusConnectionError

from .const import (
    CAPABILITY_FLAGS,
    CONF_BOOST_MINUTES,
    DEFAULT_BOOST_MINUTES,
    DOMAIN,
    ECO_MODE_VALUES,
    MAX_ROOMS,
    MESSAGE_FLAGS,
    PTC_FAN_BOOST_MINUTES,
    PTC_FAN_END_POLLS,
    PTC_FAN_EXTEND_BELOW_MINUTES,
    REFRESH_COOLDOWN,
    REG_BYPASS_STATE,
    REG_CAPABILITY_FLAGS,
    REG_CO2_BASE,
    REG_COMPRESSOR_SPEED,
    REG_COOLING_ENABLE_READ,
    REG_COOLING_ENABLE_WRITE,
    REG_DEVICE_DATA_BASE,
    REG_DEVICE_DATA_COUNT,
    REG_FAN_AUTO_READ,
    REG_FAN_AUTO_WRITE,
    REG_FAN_INTENSIVE_READ,
    REG_FAN_INTENSIVE_WRITE,
    REG_FAN_SPEED_EXTRACT,
    REG_FAN_SPEED_SUPPLY,
    REG_FAN_STAGE_READ,
    REG_FAN_STAGE_WRITE,
    REG_FUNCTION_BLOCK_BASE,
    REG_FUNCTION_BLOCK_COUNT,
    REG_MESSAGES,
    REG_OPERATING_MODE_READ,
    REG_OPERATING_MODE_WRITE,
    REG_POWER_CONSUMPTION,
    REG_PTC_ENABLE_READ,
    REG_PTC_ENABLE_WRITE,
    REG_PTC_STATE,
    REG_RF_BASE,
    REG_ROOM_MID_TEMP_BASE,
    REG_ROOM_SETPOINT_READ_BASE,
    REG_ROOM_SETPOINT_WRITE_BASE,
    REG_ROOM_TEMP_BASE,
    REG_TEMP_COMPRESSOR,
    REG_TEMP_CONDENSER,
    REG_TEMP_EVAPORATOR,
    REG_TEMP_EXHAUST_AIR,
    REG_TEMP_EXTRACT_AIR,
    REG_TEMP_FRESH_AIR,
    REG_TEMP_OUTSIDE,
    REG_TEMP_POST_PREHEAT,
    REG_TEMP_PRE_CONDENSER,
    REG_TEMP_PRE_EVAPORATOR,
    REG_TEMP_SUPPLY_AIR,
    WRITE_FOLLOWUP_DELAYS,
    WRITE_SETTLE_DELAY,
)
from .logic import Boost, FanStageTracker, RunStats, WriteTracker, boost_kind
from .hub import ProxonModbusError, ProxonModbusHub, bit, decode_int16, set_bit

_LOGGER = logging.getLogger(__name__)

# Repair issues the coordinator raises (issue id: "<key>_<entry_id>"); all are deleted when the entry is removed.
ISSUE_KEYS = ("connection_lost", "write_failing", "filter_due", "boost_end_failed")

# Repair issues: raised only after a problem has persisted, so a brief
# glitch doesn't nag. Cleared automatically as soon as things work again.
CONNECTION_ISSUE_AFTER = 600  # seconds of failed polls
WRITE_ISSUE_AFTER = 3  # consecutive failed writes

# Independently polled register blocks; a failing block only makes the
# entities that depend on it unavailable (see ProxonEntity.available).
BLOCK_DEVICE = "device"
BLOCK_ROOMS = "rooms"
BLOCK_PTC = "ptc"
BLOCK_FUNCTION = "function"
BLOCK_MESSAGES = "messages"
BLOCK_CO2 = "co2"
BLOCK_HUMIDITY = "humidity"


# Write register -> key of the register in the function block that reports the value the unit actually uses.
WRITE_READBACK = {
    REG_COOLING_ENABLE_WRITE: "cooling_enable_read",
    REG_FAN_STAGE_WRITE: "fan_stage_read",
    REG_FAN_AUTO_WRITE: "fan_auto_read",
    REG_FAN_INTENSIVE_WRITE: "fan_intensive_read",
    REG_OPERATING_MODE_WRITE: "operating_mode_read",
}

STATS_SAVE_INTERVAL = 300  # seconds between statistics writes
BOOST_END_MAX_RETRIES = 5  # one retry per minute, then the boost is given up


@dataclass
class RoomData:
    """Decoded data for a single room."""

    index: int  # 0-based
    temperature: float | None = None
    setpoint: float | None = None
    mid_temperature: float | None = None
    ptc_active: bool | None = None
    ptc_enabled: bool | None = None


@dataclass
class ProxonData:
    """All decoded data for one poll cycle."""

    device: dict[str, float | int | bool] = field(default_factory=dict)
    rooms: dict[int, RoomData] = field(default_factory=dict)
    function_block: dict[str, int] = field(default_factory=dict)
    capabilities: dict[str, bool] = field(default_factory=dict)
    messages: dict[str, bool] = field(default_factory=dict)
    co2: dict[int, int] = field(default_factory=dict)
    humidity: dict[int, int] = field(default_factory=dict)
    ptc_enable_mask: int | None = None  # None: the PTC block could not be read
    # Names of the register blocks that failed to read in this poll.
    failed: set[str] = field(default_factory=set)


class ProxonModbusCoordinator(DataUpdateCoordinator[ProxonData]):
    """Polls the Proxon FWT and decodes all registers into ProxonData."""

    def __init__(
        self,
        hass: HomeAssistant,
        entry: ConfigEntry,
        hub: ProxonModbusHub,
        num_rooms: int,
        num_co2_sensors: int,
        num_rf_sensors: int,
        scan_interval: int,
    ) -> None:
        super().__init__(
            hass,
            _LOGGER,
            config_entry=entry,
            name=DOMAIN,
            update_interval=timedelta(seconds=scan_interval),
            # Writes request a refresh to read the "Ist" register back (see docs/de/technik.md, "Soll und Ist"). The default
            # cooldown of 10 s would keep the entity on the old value after a second command shortly after the first.
            request_refresh_debouncer=Debouncer(hass, _LOGGER, cooldown=REFRESH_COOLDOWN, immediate=True),
        )
        self.hub = hub
        # Registry id of the unit's central device; room devices are linked to it (set during setup).
        self.central_device_id: str | None = None
        # TWWP controllers by subentry id (set during setup; see twwp_controller.py).
        self.twwp_controllers: dict = {}
        self.num_rooms = num_rooms
        self.num_co2_sensors = num_co2_sensors
        self.num_rf_sensors = num_rf_sensors
        # Most recent failed write, shown by the "Last write error" diagnostic
        # sensor so a rejected command is visible without reading the log.
        self.last_write_error: str | None = None
        self.last_write_error_at: datetime | None = None
        self.write_error_count = 0
        # Fan stage restore: the unit raises the fan stage whenever the heat
        # pump starts and never lowers it again. We remember the stage the
        # user picked while the heat pump was idle and write it back once the
        # heat pump has stopped. See _track_fan_stage.
        self.fan_tracker = FanStageTracker()  # .enabled set by the "restore fan stage" switch
        self.fan_stage_restored_at: datetime | None = None
        # Persisted heat pump / filter statistics.
        self.stats = RunStats()
        # Written values, checked against what the unit reports back (see WriteTracker).
        self.write_tracker = WriteTracker()
        self.last_not_applied: str | None = None
        self.last_not_applied_at: datetime | None = None
        self._store: Store = Store(hass, 1, f"{DOMAIN}.{entry.entry_id}.stats")
        # Boost ventilation (Stoßlüften) with automatic return to the previous state.
        self.boost = Boost()
        self._stats_saved_at = float("-inf")
        # PTC enable bits share one register: writes are read-modify-write, so they must not interleave.
        self._ptc_lock = asyncio.Lock()
        self._ptc_pending: int | None = None
        # Start, end and expiry of a boost must not interleave (an extension would otherwise be wiped by a running end).
        self._boost_lock = asyncio.Lock()
        self._boost_end_fails = 0
        self._boost_store: Store = Store(hass, 1, f"{DOMAIN}.{entry.entry_id}.boost")
        self._boost_cancel: CALLBACK_TYPE | None = None
        # Fan to stage 4 while a PTC element heats (the "ptc_fan_boost" switch). It shares the boost machinery
        # (restore, retries, persistence) as owner "ptc", but is not shown as a boost ventilation.
        self.ptc_fan_enabled = False
        self._ptc_idle_polls = 0
        self._ptc_task: asyncio.Task | None = None
        self._scan_interval = scan_interval
        self._last_poll: float | None = None
        self._fail_since: float | None = None
        self._write_fail_streak = 0

    async def _async_update_data(self) -> ProxonData:
        try:
            data = await self._async_read_all()
        except ProxonModbusError as err:
            now = time.monotonic()
            if self._fail_since is None:
                self._fail_since = now
            if now - self._fail_since >= CONNECTION_ISSUE_AFTER:
                self._set_issue("connection_lost", True, ir.IssueSeverity.ERROR)
            raise UpdateFailed(str(err)) from err
        self._fail_since = None
        self._set_issue("connection_lost", False)
        self._check_writes(data)
        self._settle_ptc_pending(data)
        # The unit's fan stage is deliberately changed during a boost, including the refresh
        # that follows the very write which starts it (boost.active is only set afterwards).
        if not self.boost.active and not self._boost_lock.locked():
            self._track_fan_stage(data)
        self._track_stats(data)
        self.follow_ptc(data)
        return data

    def _settle_ptc_pending(self, data: ProxonData) -> None:
        """Drop the locally assumed PTC mask once the unit reports it, or once the write has its verdict.

        Register 302 can lag behind a write to 301; until it catches up (or the WriteTracker
        gives up) the next room switch must build on the mask we sent, not on the stale reading.
        """
        if self._ptc_pending is None or BLOCK_PTC in data.failed:
            return
        if data.ptc_enable_mask == self._ptc_pending or REG_PTC_ENABLE_WRITE not in self.write_tracker.pending():
            self._ptc_pending = None

    def follow_ptc(self, data: ProxonData | None = None) -> None:
        """Raise the fan while a PTC element heats and put it back afterwards (switch "ptc_fan_boost").

        Runs after every poll and when the switch is changed. The work is done in a background task:
        a boost writes registers and waits, which must not hold up the poll itself.
        """
        data = data or self.data
        if data is None or BLOCK_PTC in data.failed or self.config_entry is None:
            return
        if self._ptc_task is not None and not self._ptc_task.done():
            return
        if self.ptc_fan_enabled and any(room.ptc_active for room in data.rooms.values()):
            self._ptc_idle_polls = 0
            if self._boost_lock.locked():
                return
            remaining = self.boost.remaining(time.time())
            if not self.boost.active and self.boost_possible:
                name = "proxon_ptc_fan_start"
            elif self._ptc_boost and remaining is not None and remaining < PTC_FAN_EXTEND_BELOW_MINUTES * 60:
                name = "proxon_ptc_fan_extend"  # the PTC still runs: no write, only a later end
            else:
                return
            self._ptc_task = self.config_entry.async_create_background_task(
                self.hass, self._async_ptc_boost_start(), name
            )
            return
        self._ptc_idle_polls += 1
        if self._ptc_boost and (not self.ptc_fan_enabled or self._ptc_idle_polls >= PTC_FAN_END_POLLS):
            self._ptc_task = self.config_entry.async_create_background_task(
                self.hass, self._async_ptc_boost_end(), "proxon_ptc_fan_end"
            )

    async def _async_ptc_boost_start(self) -> None:
        try:
            await self.async_start_boost(PTC_FAN_BOOST_MINUTES, owner="ptc")
        except (ProxonModbusError, HomeAssistantError):
            return  # the write error is recorded; the next poll tries again

    async def _async_ptc_boost_end(self) -> None:
        try:
            await self.async_end_boost(owner="ptc")
        except ProxonModbusError:
            return  # async_end_boost retries on its own

    def _set_issue(
        self,
        key: str,
        active: bool,
        severity: ir.IssueSeverity = ir.IssueSeverity.WARNING,
        **placeholders: str,
    ) -> None:
        assert self.config_entry is not None
        issue_id = f"{key}_{self.config_entry.entry_id}"
        if active:
            ir.async_create_issue(
                self.hass,
                DOMAIN,
                issue_id,
                is_fixable=False,
                severity=severity,
                translation_key=key,
                translation_placeholders={"name": self.config_entry.title, **placeholders},
            )
        else:
            ir.async_delete_issue(self.hass, DOMAIN, issue_id)

    def _track_fan_stage(self, data: ProxonData) -> None:
        """Let the tracker learn/restore the fan stage (see logic.FanStageTracker)."""
        if (
            BLOCK_FUNCTION in data.failed
            or BLOCK_MESSAGES in data.failed
            or not data.function_block
        ):
            return
        func = data.function_block
        running = bool(
            data.messages.get("heat_pump_heating") or data.messages.get("heat_pump_cooling")
        )
        restore = self.fan_tracker.update(
            running=running,
            mode=func.get("operating_mode_read"),
            auto=bool(func.get("fan_auto_read")),
            stage=func.get("fan_stage_read"),
        )
        if restore is not None:
            assert self.config_entry is not None
            self.config_entry.async_create_background_task(
                self.hass,
                self._async_restore_fan_stage(restore),
                "proxon_restore_fan_stage",
            )

    def _track_stats(self, data: ProxonData) -> None:
        """Accumulate heat pump runtime/starts and filter hours."""
        now = time.monotonic()
        last, self._last_poll = self._last_poll, now
        if BLOCK_MESSAGES in data.failed:
            return
        elapsed = 0.0 if last is None else min(now - last, 3 * self._scan_interval)
        mode = data.function_block.get("operating_mode_read") if data.function_block else None
        self.stats.update(
            dt_util.now().date(),
            elapsed,
            running=bool(
                data.messages.get("heat_pump_heating") or data.messages.get("heat_pump_cooling")
            ),
            unit_on=None if mode is None else mode != 0,
            filter_due=data.messages.get("filter_device"),
            recirc_due=data.messages.get("filter_recirculation"),
        )
        days = self.stats.filter_shutdown_days()
        self._set_issue(
            "filter_due",
            days is not None,
            ir.IssueSeverity.ERROR if days is not None and days <= 7 else ir.IssueSeverity.WARNING,
            days=str(days),
        )
        # async_delay_save restarts its timer on every call, so calling it each poll would never write.
        now = time.monotonic()
        if now - self._stats_saved_at >= STATS_SAVE_INTERVAL:
            self._stats_saved_at = now
            # Delay as long as the interval: a save is then always pending and gets written at shutdown.
            self._store.async_delay_save(self.stats.as_dict, STATS_SAVE_INTERVAL)

    async def async_save_stats(self) -> None:
        """Write the statistics and the boost state right away (entry unload / reload).

        The boost is normally saved with a short delay; a reload right after a change would
        otherwise load the old file.
        """
        await self._store.async_save(self.stats.as_dict())
        await self._boost_store.async_save(self.boost.as_dict())

    def async_mark_filter_changed(self) -> None:
        """The user replaced the device filter ("Filter changed" button)."""
        self.stats.mark_filter_changed(manual=True)
        self._set_issue("filter_due", False)
        self._store.async_delay_save(self.stats.as_dict, 5)
        self.async_update_listeners()

    async def async_load_stats(self) -> None:
        self.stats.load(await self._store.async_load())
        self.boost.load(await self._boost_store.async_load())
        if self.boost.active:  # HA restarted during a boost: finish it on time (or right away)
            self._schedule_boost_end(max(5.0, self.boost.remaining(time.time()) or 0.0))

    # ---- boost ventilation ------------------------------------------------

    @property
    def boost_possible(self) -> bool:
        return boost_kind(self.data.capabilities, self.data.function_block) is not None

    @property
    def _ptc_boost(self) -> bool:
        return self.boost.active and self.boost.owner == "ptc"

    @property
    def user_boost_active(self) -> bool:
        """A boost ventilation someone started; the fan raised for a PTC element does not count."""
        return self.boost.active and self.boost.owner != "ptc"

    @property
    def boost_minutes(self) -> int:
        assert self.config_entry is not None
        return int(self.config_entry.options.get(CONF_BOOST_MINUTES, DEFAULT_BOOST_MINUTES))

    def _schedule_boost_end(self, seconds: float) -> None:
        self.async_cancel_boost_timer()
        self._boost_cancel = async_call_later(self.hass, seconds, self._async_boost_expired)

    def async_cancel_boost_timer(self) -> None:
        if self._boost_cancel is not None:
            self._boost_cancel()
            self._boost_cancel = None

    async def async_start_boost(self, minutes: float | None = None, owner: str | None = None) -> None:
        """Run the fan at the highest level for a while, then put everything back."""
        async with self._boost_lock:
            if owner == "ptc" and self.user_boost_active:  # never touch a boost that someone started meanwhile
                return
            kind = boost_kind(self.data.capabilities, self.data.function_block)
            if kind is None:
                raise HomeAssistantError(translation_domain=DOMAIN, translation_key="boost_unavailable")
            minutes = minutes or self.boost_minutes
            func = self.data.function_block
            # "auto" holds what to put back: the fan automatic ("stage" boost) or an intensive ventilation that was already on.
            was_on = bool(func.get("fan_intensive_read" if kind == "intensive" else "fan_auto_read"))
            if not self.boost.active:
                if kind == "intensive":
                    if not was_on:
                        await self.async_write_register(REG_FAN_INTENSIVE_WRITE, 1)
                else:
                    auto_off = False
                    try:
                        if was_on:
                            await self.async_write_register(REG_FAN_AUTO_WRITE, 0)
                            auto_off = True
                        await self.async_write_register(REG_FAN_STAGE_WRITE, 4)
                    except (ProxonModbusError, asyncio.CancelledError) as err:
                        # No boost is stored yet, so nothing else would switch the automatic back on. A cancelled start
                        # (reload, shutdown) may have stopped right after the write: then the automatic may be off too.
                        if was_on and (auto_off or isinstance(err, asyncio.CancelledError)):
                            try:
                                await self.async_write_register(REG_FAN_AUTO_WRITE, 1)
                            except (ProxonModbusError, asyncio.CancelledError):
                                _LOGGER.warning("Could not restore the fan automatic after a failed boost start")
                        raise
            self.boost.start(time.time(), minutes, kind, func.get("fan_stage_read"), was_on, owner)
            self._boost_end_fails = 0
            self._set_issue("boost_end_failed", False)
            self._boost_store.async_delay_save(self.boost.as_dict, 1)
            self._schedule_boost_end(minutes * 60)
            self.async_update_listeners()

    def _boost_end_failed(self) -> None:
        """Count a failed end of the boost: retry in a minute, give up after a few attempts."""
        self._boost_end_fails += 1
        if self._boost_end_fails < BOOST_END_MAX_RETRIES:
            self._schedule_boost_end(60)  # retry
        else:
            _LOGGER.warning("Giving up restoring the fan after the boost; please check the unit")
            self._finish_boost()
            self._set_issue("boost_end_failed", True)

    async def async_end_boost(self, owner: str | None = None) -> None:
        """Back to the state before the boost. Raises if the unit rejects the write; the boost then stays active
        and the end is retried for a few minutes."""
        async with self._boost_lock:
            if not self.boost.active or (owner is not None and self.boost.owner != owner):
                return
            self.async_cancel_boost_timer()
            # A stage boost only makes sense in Eco mode; the intensive boost is tied to a capability flag instead.
            mode = self.data.function_block.get("operating_mode_read") if self.data else None
            if self.boost.kind != "intensive" and (mode is None or (self.data and BLOCK_FUNCTION in self.data.failed)):
                # The operating mode is unknown (block unreadable): not the same as "changed", so retry later.
                self._boost_end_failed()
                raise ProxonModbusError("Operating mode unknown, boost end postponed")
            still_applies = self.boost.kind == "intensive" or mode in ECO_MODE_VALUES
            try:
                if not still_applies:
                    # The operating mode was changed during the boost: the stored stage no longer fits, don't write it back.
                    _LOGGER.info("Boost ended without restoring the fan: operating mode changed meanwhile")
                elif self.boost.kind == "intensive":
                    if not self.boost.auto:  # it was already on before the boost: leave it on
                        await self.async_write_register(REG_FAN_INTENSIVE_WRITE, 0)
                else:
                    if self.boost.stage is not None:
                        await self.async_write_register(REG_FAN_STAGE_WRITE, self.boost.stage)
                        self.fan_tracker.settle_to(self.boost.stage)
                    if self.boost.auto:
                        await self.async_write_register(REG_FAN_AUTO_WRITE, 1)
            except ProxonModbusError:
                self._boost_end_failed()
                raise
            self._finish_boost()
            self._set_issue("boost_end_failed", False)

    def _finish_boost(self) -> None:
        self._boost_end_fails = 0
        self.boost.clear()
        self._boost_store.async_delay_save(self.boost.as_dict, 1)
        self.async_update_listeners()

    async def _async_boost_expired(self, _now: datetime) -> None:
        self._boost_cancel = None
        if self.data is None:  # first refresh still running (HA restarted during a boost)
            self._schedule_boost_end(5)
            return
        try:
            await self.async_end_boost()
        except ProxonModbusError:
            _LOGGER.warning("Could not end the boost ventilation, retrying in a minute")

    async def _async_restore_fan_stage(self, stage: int) -> None:
        try:
            await self.async_write_register(REG_FAN_STAGE_WRITE, stage)
        except ProxonModbusError:
            return  # recorded by async_write_register ("Last write error")
        self.fan_stage_restored_at = dt_util.utcnow()
        self.async_update_listeners()

    def ensure_selectable(self, flag: str) -> None:
        """Refuse a write the unit itself reports as not possible (capability flags, register 315).

        Only an explicit "not possible" blocks; unknown flags (block not read) let the write through.
        """
        if self.data.capabilities.get(flag) is False:
            raise ServiceValidationError(
                translation_domain=DOMAIN, translation_key="change_not_allowed", translation_placeholders={"flag": flag}
            )

    async def async_set_ptc_enable(self, room_index: int, on: bool) -> None:
        """Set one room's PTC enable bit without losing the bits of other rooms written at the same time."""
        async with self._ptc_lock:
            base = self._ptc_pending if self._ptc_pending is not None else self.data.ptc_enable_mask
            if base is None:  # unknown mask: writing from 0 would switch off the other rooms
                raise HomeAssistantError(translation_domain=DOMAIN, translation_key="ptc_unknown")
            new_mask = set_bit(base, room_index, on)
            previous, self._ptc_pending = self._ptc_pending, new_mask  # set before the refresh inside the write
            try:
                await self.async_write_register(REG_PTC_ENABLE_WRITE, new_mask)
            except BaseException:
                self._ptc_pending = previous
                raise

    async def async_set_fan_stage(self, stage: int) -> None:
        """Set the fan stage; a stage chosen on purpose in Eco mode (automatic off) is also the one to restore.

        The tracker only learns from polls while the heat pump idles, so a stage set while it runs
        (e.g. the night setback) would otherwise be overwritten with the old day stage afterwards.
        """
        await self.async_write_register(REG_FAN_STAGE_WRITE, stage)
        func = self.data.function_block if self.data else {}
        if func.get("operating_mode_read") in ECO_MODE_VALUES and not func.get("fan_auto_read"):
            self.fan_tracker.preferred = stage
            self.async_update_listeners()

    async def async_set_room_setpoint(self, room_index: int, temperature: float) -> None:
        await self.async_write_register(REG_ROOM_SETPOINT_WRITE_BASE + room_index, math.floor(temperature + 0.5))

    def _readback(self, data: ProxonData, address: int) -> float | None:
        """The value the unit reports for a write register (None: unknown, e.g. its block could not be read)."""
        room_index = address - REG_ROOM_SETPOINT_WRITE_BASE
        if 0 <= room_index < MAX_ROOMS:
            room = data.rooms.get(room_index)
            return room.setpoint if room else None
        if address == REG_PTC_ENABLE_WRITE:
            return data.ptc_enable_mask
        key = WRITE_READBACK.get(address)
        return data.function_block.get(key) if key else None

    def _check_writes(self, data: ProxonData) -> None:
        now = time.monotonic()
        for address in self.write_tracker.pending():
            if self.write_tracker.check(address, self._readback(data, address), now) != "not_applied":
                continue
            last = self.write_tracker.state(address)
            self.last_not_applied = (
                f"Register {address}: sent {last['sent']}, the unit still reports {last['confirmed']}"
            )
            self.last_not_applied_at = dt_util.utcnow()
            _LOGGER.warning("%s (no further change for %d s)", self.last_not_applied, WriteTracker.TIMEOUT)

    async def async_write_register(self, address: int, value: int) -> None:
        """Write a "Soll" register, then refresh once the device has had a
        moment to apply it and reflect the change in its "Ist" register."""
        try:
            await self.hub.async_write_register(address, value)
        except ProxonModbusError as err:
            self.last_write_error = str(err)[:255]
            self.last_write_error_at = dt_util.utcnow()
            self.write_error_count += 1
            self._write_fail_streak += 1
            if self._write_fail_streak >= WRITE_ISSUE_AFTER:
                self._set_issue("write_failing", True)
            self.async_update_listeners()
            raise
        self._write_fail_streak = 0
        self._set_issue("write_failing", False)
        self.write_tracker.sent(address, value, time.monotonic(), dt_util.utcnow())
        await asyncio.sleep(WRITE_SETTLE_DELAY)
        await self.async_request_refresh()
        if address in self.write_tracker.pending() and self.config_entry is not None:
            self.config_entry.async_create_background_task(
                self.hass, self._async_followup_refresh(address), "proxon_write_followup"
            )

    async def _async_followup_refresh(self, address: int) -> None:
        """Poll again shortly while the unit has not yet reported the value written to `address`."""
        for delay in WRITE_FOLLOWUP_DELAYS:
            await asyncio.sleep(delay)
            if address not in self.write_tracker.pending():
                return
            await self.async_request_refresh()

    async def _async_read_all(self) -> ProxonData:
        """Read every register block independently.

        A block that fails to read only marks its own entities unavailable
        (see `ProxonData.failed` and `ProxonEntity.available`); the whole
        update fails only when no block answered at all, which usually means
        the connection is gone.
        """
        data = ProxonData(
            rooms={i: RoomData(index=i) for i in range(self.num_rooms)}
        )
        blocks = {
            BLOCK_DEVICE: self._read_device,
            BLOCK_ROOMS: self._read_rooms,
            BLOCK_PTC: self._read_ptc,
            BLOCK_FUNCTION: self._read_function,
            BLOCK_MESSAGES: self._read_messages,
        }
        # Readers without configured sensors would do no I/O and count as "answered".
        if self.num_co2_sensors:
            blocks[BLOCK_CO2] = self._read_co2
        if self.num_rf_sensors:
            blocks[BLOCK_HUMIDITY] = self._read_humidity
        first_error: ProxonModbusError | None = None
        any_ok = False
        link_errors = 0  # leading blocks that failed on the link itself (timeout, refused, connection lost), not with a Modbus exception
        for name, reader in blocks.items():
            try:
                await reader(data)
                any_ok = True
            except ProxonModbusError as err:
                _LOGGER.debug("Register block %s failed to read: %s", name, err)
                data.failed.add(name)
                first_error = first_error or err
                if not any_ok and len(data.failed) == link_errors + 1 and isinstance(err.__cause__, (OSError, TimeoutError, ModbusConnectionError)):
                    link_errors += 1
                    if link_errors >= 2:  # the connection is gone: don't wait for a timeout per remaining block
                        raise first_error from err
        if first_error is not None and len(data.failed) == len(blocks):
            raise first_error
        return data

    async def _read_device(self, data: ProxonData) -> None:
        # Device / system data (100..115)
        device_regs = await self.hub.async_read_holding_registers(
            REG_DEVICE_DATA_BASE, REG_DEVICE_DATA_COUNT
        )

        def dev(addr: int) -> int:
            return device_regs[addr - REG_DEVICE_DATA_BASE]

        data.device["temp_supply_air"] = decode_int16(dev(REG_TEMP_SUPPLY_AIR)) / 10
        data.device["temp_extract_air"] = decode_int16(dev(REG_TEMP_EXTRACT_AIR)) / 10
        data.device["temp_exhaust_air"] = decode_int16(dev(REG_TEMP_EXHAUST_AIR)) / 10
        data.device["temp_fresh_air"] = decode_int16(dev(REG_TEMP_FRESH_AIR)) / 10
        data.device["temp_pre_evaporator"] = (
            decode_int16(dev(REG_TEMP_PRE_EVAPORATOR)) / 10
        )
        data.device["temp_evaporator"] = decode_int16(dev(REG_TEMP_EVAPORATOR)) / 10
        data.device["temp_post_preheat"] = decode_int16(dev(REG_TEMP_POST_PREHEAT)) / 10
        data.device["temp_pre_condenser"] = (
            decode_int16(dev(REG_TEMP_PRE_CONDENSER)) / 10
        )
        data.device["temp_condenser"] = decode_int16(dev(REG_TEMP_CONDENSER)) / 10
        data.device["temp_compressor"] = decode_int16(dev(REG_TEMP_COMPRESSOR)) / 10
        data.device["temp_outside"] = decode_int16(dev(REG_TEMP_OUTSIDE)) / 10
        data.device["compressor_speed"] = decode_int16(dev(REG_COMPRESSOR_SPEED))
        data.device["bypass_active"] = bool(dev(REG_BYPASS_STATE))
        data.device["power_consumption"] = decode_int16(dev(REG_POWER_CONSUMPTION)) / 10
        data.device["fan_speed_supply"] = decode_int16(dev(REG_FAN_SPEED_SUPPLY))
        data.device["fan_speed_extract"] = decode_int16(dev(REG_FAN_SPEED_EXTRACT))


    async def _read_rooms(self, data: ProxonData) -> None:
        # Room actual temperature (150..)
        room_temp_regs = await self.hub.async_read_holding_registers(
            REG_ROOM_TEMP_BASE, self.num_rooms
        )
        # --- Room setpoint, device-confirmed (180..) ---
        room_setpoint_regs = await self.hub.async_read_holding_registers(
            REG_ROOM_SETPOINT_READ_BASE, self.num_rooms
        )
        # --- Mid-room temperature (220..), rooms 2..N only ---
        mid_temp_regs: list[int] = []
        if self.num_rooms > 1:
            mid_temp_regs = await self.hub.async_read_holding_registers(
                REG_ROOM_MID_TEMP_BASE, self.num_rooms - 1
            )

        for i in range(self.num_rooms):
            room = data.rooms[i]
            room.temperature = decode_int16(room_temp_regs[i]) / 10
            room.setpoint = decode_int16(room_setpoint_regs[i]) / 10
            if i > 0:
                room.mid_temperature = decode_int16(mid_temp_regs[i - 1]) / 10

    async def _read_ptc(self, data: ProxonData) -> None:
        ptc_state_reg = (
            await self.hub.async_read_holding_registers(REG_PTC_STATE, 1)
        )[0]
        ptc_enable_reg = (
            await self.hub.async_read_holding_registers(REG_PTC_ENABLE_READ, 1)
        )[0]
        data.ptc_enable_mask = ptc_enable_reg
        for i in range(self.num_rooms):
            data.rooms[i].ptc_active = bit(ptc_state_reg, i)
            data.rooms[i].ptc_enabled = bit(ptc_enable_reg, i)

    async def _read_function(self, data: ProxonData) -> None:
        # Functional parameter block (305..315)
        func_regs = await self.hub.async_read_holding_registers(
            REG_FUNCTION_BLOCK_BASE, REG_FUNCTION_BLOCK_COUNT
        )

        def func(addr: int) -> int:
            return func_regs[addr - REG_FUNCTION_BLOCK_BASE]

        data.function_block = {
            "cooling_enable_write": func(REG_COOLING_ENABLE_WRITE),
            "cooling_enable_read": func(REG_COOLING_ENABLE_READ),
            "fan_stage_write": func(REG_FAN_STAGE_WRITE),
            "fan_stage_read": func(REG_FAN_STAGE_READ),
            "fan_auto_write": func(REG_FAN_AUTO_WRITE),
            "fan_auto_read": func(REG_FAN_AUTO_READ),
            "fan_intensive_write": func(REG_FAN_INTENSIVE_WRITE),
            "fan_intensive_read": func(REG_FAN_INTENSIVE_READ),
            "operating_mode_write": func(REG_OPERATING_MODE_WRITE),
            "operating_mode_read": func(REG_OPERATING_MODE_READ),
        }

        capability_reg = func(REG_CAPABILITY_FLAGS)
        data.capabilities = {
            key: bit(capability_reg, idx) for idx, key in CAPABILITY_FLAGS.items()
        }


    async def _read_messages(self, data: ProxonData) -> None:
        # Messages (380)
        messages_reg = (await self.hub.async_read_holding_registers(REG_MESSAGES, 1))[0]
        data.messages = {
            key: bit(messages_reg, idx) for idx, key in MESSAGE_FLAGS.items()
        }


    async def _read_co2(self, data: ProxonData) -> None:
        if self.num_co2_sensors:
            co2_regs = await self.hub.async_read_holding_registers(
                REG_CO2_BASE, self.num_co2_sensors
            )
            data.co2 = {i: co2_regs[i] for i in range(self.num_co2_sensors)}

    async def _read_humidity(self, data: ProxonData) -> None:
        if self.num_rf_sensors:
            rf_regs = await self.hub.async_read_holding_registers(
                REG_RF_BASE, self.num_rf_sensors
            )
            data.humidity = {i: rf_regs[i] for i in range(self.num_rf_sensors)}

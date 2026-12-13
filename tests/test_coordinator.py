"""Coordinator behaviour (boost, PTC mask, stats saving, link errors) without Home Assistant.

Home Assistant is not installed for these tests (and `pytest-homeassistant-custom-component` needs a
newer Python than this project's dev setup), so the few HA modules the coordinator imports are replaced
by small stand-ins, and the package is loaded without running its `__init__.py`.
"""
import asyncio
import importlib
import sys
import time
import types
from datetime import datetime, timezone
from pathlib import Path

import pytest

PKG_DIR = Path(__file__).resolve().parents[1] / "custom_components" / "proxon_modbus"


class HomeAssistantError(Exception):
    def __init__(self, *args, **kwargs):
        super().__init__(*args)


class ServiceValidationError(HomeAssistantError):
    pass


class UpdateFailed(Exception):
    pass


class FakeStore:
    instances: list = []

    def __init__(self, hass, version, key):
        self.key, self.delay_saves, self.saves = key, [], []
        FakeStore.instances.append(self)

    async def async_load(self):
        return None

    def async_delay_save(self, data_func, delay=0):
        self.delay_saves.append(delay)

    async def async_save(self, data):
        self.saves.append(data)


class FakeDataUpdateCoordinator:
    def __init__(self, hass, logger, *, config_entry=None, name=None, update_interval=None, request_refresh_debouncer=None):
        self.hass, self.config_entry, self.data = hass, config_entry, None

    def __class_getitem__(cls, item):
        return cls

    def async_update_listeners(self):
        pass

    async def async_request_refresh(self):
        pass


def _install_stubs():
    def mod(name, **attrs):
        m = types.ModuleType(name)
        m.__dict__.update(attrs)
        sys.modules[name] = m
        return m

    class IssueSeverity:
        WARNING, ERROR = "warning", "error"

    ha = mod("homeassistant")
    mod("homeassistant.const", CONF_HOST="host", CONF_PORT="port", CONF_NAME="name")
    mod("homeassistant.config_entries", ConfigEntry=object)
    mod("homeassistant.core", CALLBACK_TYPE=object, HomeAssistant=object, callback=lambda f: f)
    mod("homeassistant.exceptions", HomeAssistantError=HomeAssistantError, ServiceValidationError=ServiceValidationError)
    helpers = mod("homeassistant.helpers")
    active_issues: set[str] = set()  # ids of the repair issues currently raised
    issues = mod("homeassistant.helpers.issue_registry", IssueSeverity=IssueSeverity,
                 async_create_issue=lambda hass, domain, issue_id, **k: active_issues.add(issue_id),
                 async_delete_issue=lambda hass, domain, issue_id: active_issues.discard(issue_id))
    issues.active = active_issues
    helpers.issue_registry = issues
    mod("homeassistant.helpers.debounce", Debouncer=lambda *a, **k: None)
    mod("homeassistant.helpers.event", async_call_later=lambda hass, delay, cb: (lambda: None))
    mod("homeassistant.helpers.storage", Store=FakeStore)
    mod("homeassistant.helpers.update_coordinator", DataUpdateCoordinator=FakeDataUpdateCoordinator, UpdateFailed=UpdateFailed)
    util = mod("homeassistant.util")
    util.dt = mod("homeassistant.util.dt", utcnow=lambda: datetime.now(timezone.utc), now=datetime.now,
                  utc_from_timestamp=lambda ts: datetime.fromtimestamp(ts, timezone.utc))
    ha.helpers, ha.util = helpers, util

    class ModbusError(Exception):
        pass

    class ModbusConnectionError(ModbusError):
        pass

    mod("modbus_connection", ModbusError=ModbusError, ModbusConnectionError=ModbusConnectionError, ModbusSerialParams=object, ModbusTcpParams=object, ModbusUnit=object)


@pytest.fixture(scope="module")
def coord():
    _install_stubs()
    pkg = types.ModuleType("proxon_pkg")
    pkg.__path__ = [str(PKG_DIR)]
    sys.modules["proxon_pkg"] = pkg
    module = importlib.import_module("proxon_pkg.coordinator")
    module.WRITE_SETTLE_DELAY = 0
    return module


class FakeHub:
    def __init__(self, hub_error):
        self.writes, self.fail_on, self.reads, self.hub_error = [], set(), 0, hub_error
        self.cause = TimeoutError("timeout")

    async def async_write_register(self, address, value):
        if address in self.fail_on:
            raise self.hub_error(f"write {address} rejected")
        self.writes.append((address, value))

    async def async_read_holding_registers(self, address, count):
        self.reads += 1
        err = self.hub_error("link down")
        err.__cause__ = self.cause
        raise err


class Entry:
    entry_id = "e1"
    title = "Proxon"
    options = {}
    def __init__(self):
        self.tasks = []
        self.keep = False  # keep the background coroutines so a test can run them

    def async_create_background_task(self, hass, coro, name):
        if self.keep:
            self.tasks.append((name, coro))
        else:
            coro.close()


def make(coord):
    from proxon_pkg.hub import ProxonModbusError  # noqa: PLC0415

    hub = FakeHub(ProxonModbusError)
    c = coord.ProxonModbusCoordinator(object(), Entry(), hub, 2, 0, 0, 30)
    c.data = coord.ProxonData(rooms={}, ptc_enable_mask=0)
    return c, hub


def fan_state(c, mode=1, stage=2, auto=True, intensive=False, caps=None):
    c.data.function_block = {"operating_mode_read": mode, "fan_stage_read": stage, "fan_auto_read": int(auto),
                             "fan_intensive_read": int(intensive)}
    c.data.capabilities = caps or {}


def run(coro):
    return asyncio.run(coro)


def test_parallel_ptc_switches_keep_each_others_bits(coord):
    c, hub = make(coord)

    async def go():
        await asyncio.gather(c.async_set_ptc_enable(0, True), c.async_set_ptc_enable(1, True))

    run(go())
    assert [v for _, v in hub.writes] == [0b01, 0b11]


def test_ptc_mask_survives_a_lagging_readback(coord):
    """Register 302 still shows the old mask on the next poll: the next room must not drop room 0's bit."""
    c, hub = make(coord)
    run(c.async_set_ptc_enable(0, True))
    assert c._ptc_pending == 0b01

    c._settle_ptc_pending(coord.ProxonData(rooms={}, ptc_enable_mask=0))  # unit has not caught up yet
    assert c._ptc_pending == 0b01
    run(c.async_set_ptc_enable(1, True))
    assert [v for _, v in hub.writes] == [0b01, 0b11]


def test_ptc_pending_is_dropped_once_confirmed_or_given_up(coord):
    c, _ = make(coord)
    run(c.async_set_ptc_enable(0, True))
    c._settle_ptc_pending(coord.ProxonData(rooms={}, ptc_enable_mask=0b01))  # unit reports our mask
    assert c._ptc_pending is None

    run(c.async_set_ptc_enable(1, True))
    assert c._ptc_pending == 0b10  # c.data still holds the old mask here, the fake hub does not poll
    c.write_tracker._writes[coord.REG_PTC_ENABLE_WRITE]["status"] = "not_applied"  # tracker gave up
    c._settle_ptc_pending(coord.ProxonData(rooms={}, ptc_enable_mask=0))
    assert c._ptc_pending is None


def test_ptc_pending_is_kept_when_the_block_could_not_be_read(coord):
    c, _ = make(coord)
    run(c.async_set_ptc_enable(0, True))
    c._settle_ptc_pending(coord.ProxonData(rooms={}, ptc_enable_mask=None, failed={coord.BLOCK_PTC}))
    assert c._ptc_pending == 0b01


def test_failed_ptc_write_does_not_leave_a_pending_mask(coord):
    c, hub = make(coord)
    hub.fail_on = {coord.REG_PTC_ENABLE_WRITE}
    with pytest.raises(Exception, match="rejected"):
        run(c.async_set_ptc_enable(0, True))
    assert c._ptc_pending is None


def test_stage_boost_roundtrip_restores_stage_and_auto(coord):
    c, hub = make(coord)
    fan_state(c, mode=1, stage=2, auto=True)

    async def go():
        await c.async_start_boost(15)
        assert c.boost.active
        await c.async_end_boost()

    run(go())
    assert hub.writes == [(coord.REG_FAN_AUTO_WRITE, 0), (coord.REG_FAN_STAGE_WRITE, 4),
                          (coord.REG_FAN_STAGE_WRITE, 2), (coord.REG_FAN_AUTO_WRITE, 1)]
    assert not c.boost.active


def test_ending_a_stage_boost_makes_the_tracker_wait_for_the_old_stage(coord):
    c, hub = make(coord)
    fan_state(c, mode=1, stage=2, auto=False)
    c.fan_tracker.preferred = 2
    run(c.async_start_boost(15))
    run(c.async_end_boost())
    # unit still on its way down from stage 4: this must not be learned
    assert c.fan_tracker.update(running=False, mode=1, auto=False, stage=3) is None
    assert c.fan_tracker.preferred == 2


def test_chosen_fan_stage_becomes_the_stage_to_restore(coord):
    c, hub = make(coord)
    fan_state(c, mode=1, stage=2, auto=False)
    c.fan_tracker.preferred = 3
    run(c.async_set_fan_stage(1))
    assert hub.writes == [(coord.REG_FAN_STAGE_WRITE, 1)]
    assert c.fan_tracker.preferred == 1


def test_chosen_fan_off_is_also_the_stage_to_restore(coord):
    c, _ = make(coord)
    fan_state(c, mode=1, stage=2, auto=False)
    c.fan_tracker.preferred = 3
    run(c.async_set_fan_stage(0))
    assert c.fan_tracker.preferred == 0


def test_fan_stage_not_adopted_outside_eco_or_with_automatic_on(coord):
    c, hub = make(coord)
    c.fan_tracker.preferred = 3
    fan_state(c, mode=1, stage=2, auto=True)
    run(c.async_set_fan_stage(1))
    fan_state(c, mode=3, stage=2, auto=False)
    run(c.async_set_fan_stage(1))
    assert c.fan_tracker.preferred == 3


def test_rejected_fan_stage_write_keeps_the_preferred_stage(coord):
    c, hub = make(coord)
    fan_state(c, mode=1, stage=2, auto=False)
    c.fan_tracker.preferred = 3
    hub.fail_on = {coord.REG_FAN_STAGE_WRITE}
    with pytest.raises(Exception, match="rejected"):
        run(c.async_set_fan_stage(1))
    assert c.fan_tracker.preferred == 3


def test_failed_boost_start_switches_the_automatic_back_on(coord):
    c, hub = make(coord)
    fan_state(c, mode=1, stage=2, auto=True)
    hub.fail_on = {coord.REG_FAN_STAGE_WRITE}

    with pytest.raises(Exception, match="rejected"):
        run(c.async_start_boost(15))
    assert hub.writes == [(coord.REG_FAN_AUTO_WRITE, 0), (coord.REG_FAN_AUTO_WRITE, 1)]
    assert not c.boost.active


def test_cancelled_boost_start_switches_the_automatic_back_on(coord):
    """A reload or shutdown cancels the background task between the two writes: the automatic must not stay off."""
    import asyncio

    c, hub = make(coord)
    fan_state(c, mode=1, stage=2, auto=True)
    real = hub.async_write_register

    async def cancelling(address, value):
        if address == coord.REG_FAN_STAGE_WRITE:
            raise asyncio.CancelledError
        await real(address, value)

    hub.async_write_register = cancelling
    with pytest.raises(asyncio.CancelledError):
        run(c.async_start_boost(15))
    assert hub.writes == [(coord.REG_FAN_AUTO_WRITE, 0), (coord.REG_FAN_AUTO_WRITE, 1)]
    assert not c.boost.active


def test_stage_boost_does_not_write_back_after_mode_change(coord):
    c, hub = make(coord)
    fan_state(c, mode=1, stage=2, auto=False)
    run(c.async_start_boost(15))
    hub.writes.clear()
    fan_state(c, mode=3, stage=4, auto=False)  # operating mode changed to comfort meanwhile
    run(c.async_end_boost())
    assert hub.writes == []
    assert not c.boost.active


def test_intensive_boost_keeps_an_already_active_intensive_ventilation(coord):
    c, hub = make(coord)
    fan_state(c, mode=3, intensive=True, caps={"intensive_ventilation_selectable": True})
    run(c.async_start_boost(15))
    run(c.async_end_boost())
    assert hub.writes == []

    c2, hub2 = make(coord)
    fan_state(c2, mode=3, intensive=False, caps={"intensive_ventilation_selectable": True})
    run(c2.async_start_boost(15))
    run(c2.async_end_boost())
    assert hub2.writes == [(coord.REG_FAN_INTENSIVE_WRITE, 1), (coord.REG_FAN_INTENSIVE_WRITE, 0)]


def test_boost_end_is_given_up_after_repeated_failures(coord):
    c, hub = make(coord)
    fan_state(c, mode=1, stage=2, auto=False)
    run(c.async_start_boost(15))
    hub.fail_on = {coord.REG_FAN_STAGE_WRITE}
    for _ in range(coord.BOOST_END_MAX_RETRIES - 1):
        with pytest.raises(Exception, match="rejected"):
            run(c.async_end_boost())
        assert c.boost.active
    ids = sys.modules["homeassistant.helpers.issue_registry"].active
    assert "boost_end_failed_e1" not in ids
    with pytest.raises(Exception, match="rejected"):
        run(c.async_end_boost())
    assert not c.boost.active
    assert "boost_end_failed_e1" in ids  # the user is told the fan may still be raised

    hub.fail_on = set()  # the notice goes away once a later boost ends normally
    run(c.async_start_boost(15))
    assert "boost_end_failed_e1" not in ids
    ids.add("boost_end_failed_e1")
    run(c.async_end_boost())
    assert "boost_end_failed_e1" not in ids


def test_stats_are_saved_at_most_every_interval(coord):
    c, _ = make(coord)
    data = coord.ProxonData(rooms={})
    store = c._store
    for _ in range(10):
        c._track_stats(data)
    assert len(store.delay_saves) == 1
    c._stats_saved_at -= coord.STATS_SAVE_INTERVAL + 1
    c._track_stats(data)
    assert len(store.delay_saves) == 2


def test_poll_stops_after_two_link_errors(coord):
    c, hub = make(coord)
    with pytest.raises(Exception, match="link down"):
        run(c._async_read_all())
    assert hub.reads == 2  # not one timeout per remaining block


def test_poll_stops_early_when_the_modbus_library_reports_a_lost_connection(coord):
    import sys  # noqa: PLC0415

    c, hub = make(coord)
    hub.cause = sys.modules["modbus_connection"].ModbusConnectionError("connection lost")
    with pytest.raises(Exception, match="link down"):
        run(c._async_read_all())
    assert hub.reads == 2


def test_poll_reads_every_block_after_an_ordinary_modbus_error(coord):
    import sys  # noqa: PLC0415

    c, hub = make(coord)
    hub.cause = sys.modules["modbus_connection"].ModbusError("illegal address")
    with pytest.raises(Exception, match="link down"):
        run(c._async_read_all())
    assert hub.reads == 5  # no link error: every block is tried


def test_capability_flags_block_only_explicit_refusals(coord):
    c, _ = make(coord)
    c.data.capabilities = {"fan_off_selectable": False, "fan_auto_selectable": True}
    with pytest.raises(ServiceValidationError):
        c.ensure_selectable("fan_off_selectable")
    c.ensure_selectable("fan_auto_selectable")
    c.ensure_selectable("unknown_flag")


def test_ptc_write_refused_when_mask_unknown(coord):
    c, hub = make(coord)
    c.data.ptc_enable_mask = None
    with pytest.raises(Exception):
        run(c.async_set_ptc_enable(0, True))
    assert hub.writes == []


def test_boost_end_is_retried_when_function_block_unreadable(coord):
    c, hub = make(coord)
    fan_state(c, mode=1, stage=2, auto=True)
    run(c.async_start_boost(15))
    c.data.function_block = {}
    c.data.failed = {coord.BLOCK_FUNCTION}
    with pytest.raises(Exception):
        run(c.async_end_boost())
    assert c.boost.active  # not given up: retried later


def test_write_check_confirms_and_flags_each_kind_of_write(coord):
    c, hub = make(coord)
    c.data.rooms = {0: coord.RoomData(index=0), 1: coord.RoomData(index=1)}
    run(c.async_set_room_setpoint(1, 22.4))  # whole degrees go to the unit
    run(c.async_write_register(coord.REG_FAN_STAGE_WRITE, 3))
    run(c.async_set_ptc_enable(0, True))
    assert (coord.REG_ROOM_SETPOINT_WRITE_BASE + 1, 22) in hub.writes

    data = coord.ProxonData(rooms={0: coord.RoomData(index=0), 1: coord.RoomData(index=1, setpoint=22.0)},
                            function_block={"fan_stage_read": 1}, ptc_enable_mask=0b01)
    c._check_writes(data)  # setpoint and PTC confirmed, the fan stage is still on its old value
    assert c.write_tracker.pending() == [coord.REG_FAN_STAGE_WRITE]
    assert c.last_not_applied is None

    for key in ("at", "moved"):

        c.write_tracker._writes[coord.REG_FAN_STAGE_WRITE][key] -= 60  # deadline passed
    c._check_writes(data)
    assert c.write_tracker.pending() == []
    assert "Register %d" % coord.REG_FAN_STAGE_WRITE in c.last_not_applied
    assert c.write_tracker.not_applied_count == 1


def test_write_check_gives_no_verdict_while_the_block_is_unreadable(coord):
    c, hub = make(coord)
    c.data.rooms = {0: coord.RoomData(index=0)}
    run(c.async_write_register(coord.REG_OPERATING_MODE_WRITE, 2))
    for key in ("at", "moved"):
        c.write_tracker._writes[coord.REG_OPERATING_MODE_WRITE][key] -= 60
    c._check_writes(coord.ProxonData(rooms={}, failed={coord.BLOCK_FUNCTION}))  # function block not read
    assert c.write_tracker.pending() == [coord.REG_OPERATING_MODE_WRITE]


def refresh_counter(c):
    calls = []

    async def fake_refresh():
        calls.append(1)

    c.async_request_refresh = fake_refresh
    return calls


def test_write_schedules_followup_refresh_while_unconfirmed(coord):
    c, _ = make(coord)
    calls = refresh_counter(c)
    c.config_entry.keep = True
    run(c.async_write_register(coord.REG_FAN_STAGE_WRITE, 3))
    assert len(calls) == 1  # the refresh after the settle delay
    (name, coro), = c.config_entry.tasks
    assert name == "proxon_write_followup"
    coro.close()


def test_followup_refresh_repeats_until_the_unit_confirms(coord, monkeypatch):
    c, _ = make(coord)
    calls = refresh_counter(c)
    c.config_entry.keep = True
    monkeypatch.setattr(coord, "WRITE_FOLLOWUP_DELAYS", (0, 0, 0))
    run(c.async_write_register(coord.REG_FAN_STAGE_WRITE, 3))
    (_, coro), = c.config_entry.tasks
    base = len(calls)

    async def go():
        async def confirm_after_second_refresh():
            while len(calls) < base + 2:
                await asyncio.sleep(0)
            c.write_tracker.check(coord.REG_FAN_STAGE_WRITE, 3, 0)

        await asyncio.gather(coro, confirm_after_second_refresh())

    run(go())
    assert len(calls) == base + 2  # stopped as soon as the write was confirmed


def test_followup_refresh_stops_after_all_delays(coord, monkeypatch):
    c, _ = make(coord)
    calls = refresh_counter(c)
    c.config_entry.keep = True
    monkeypatch.setattr(coord, "WRITE_FOLLOWUP_DELAYS", (0, 0, 0))
    run(c.async_write_register(coord.REG_FAN_STAGE_WRITE, 3))
    (_, coro), = c.config_entry.tasks
    base = len(calls)
    run(coro)
    assert len(calls) == base + 3


def ptc_rooms(c, *active):
    c.data.rooms = {i: types.SimpleNamespace(ptc_active=a) for i, a in enumerate(active)}


def ptc_tasks(c):
    """The PTC background tasks scheduled so far (taken off the list); the write follow-ups are closed."""
    tasks, c.config_entry.tasks = c.config_entry.tasks, []
    for name, coro in tasks:
        if not name.startswith("proxon_ptc"):
            coro.close()
    return [t for t in tasks if t[0].startswith("proxon_ptc")]


def ptc_setup(coord, enabled=True):
    c, hub = make(coord)
    fan_state(c, mode=1, stage=2, auto=True)
    c.config_entry.keep = True
    c.ptc_fan_enabled = enabled
    return c, hub


def test_ptc_raises_the_fan_and_puts_it_back_when_the_ptc_stops(coord):
    c, hub = ptc_setup(coord)
    ptc_rooms(c, False, True)
    c.follow_ptc()
    (name, coro), = ptc_tasks(c)
    assert name == "proxon_ptc_fan_start"
    run(coro)
    assert hub.writes == [(coord.REG_FAN_AUTO_WRITE, 0), (coord.REG_FAN_STAGE_WRITE, 4)]
    assert c.boost.active and c._ptc_boost
    # still heating: nothing more to do
    ptc_tasks(c)
    c.follow_ptc()
    assert not ptc_tasks(c)
    # the PTC stops: the fan stays up for one more poll, then goes back
    hub.writes.clear()
    ptc_rooms(c, False, False)
    c.follow_ptc()
    assert not ptc_tasks(c)
    c.follow_ptc()
    (name, coro), = ptc_tasks(c)
    assert name == "proxon_ptc_fan_end"
    fan_state(c, mode=1, stage=4, auto=False)
    run(coro)
    assert hub.writes == [(coord.REG_FAN_STAGE_WRITE, 2), (coord.REG_FAN_AUTO_WRITE, 1)]
    assert not c.boost.active and not c._ptc_boost


def test_ptc_pause_between_two_polls_does_not_lower_the_fan(coord):
    c, _ = ptc_setup(coord)
    ptc_rooms(c, True)
    c.follow_ptc()
    run(ptc_tasks(c)[0][1])
    ptc_rooms(c, False)
    c.follow_ptc()  # one poll without PTC
    ptc_rooms(c, True)
    c.follow_ptc()
    ptc_rooms(c, False)
    c.follow_ptc()  # the idle count starts again
    assert not ptc_tasks(c)


def test_ptc_does_nothing_with_the_switch_off_or_during_another_boost(coord):
    c, _ = ptc_setup(coord, enabled=False)
    ptc_rooms(c, True)
    c.follow_ptc()
    assert not ptc_tasks(c)
    c.ptc_fan_enabled = True
    run(c.async_start_boost(15))  # the user's own boost
    c.follow_ptc()
    assert not ptc_tasks(c)
    ptc_rooms(c, False)
    for _ in range(3):
        c.follow_ptc()
    assert not ptc_tasks(c), "a boost that is not ours is never ended"
    assert c.boost.active


def test_the_fan_raised_for_a_ptc_is_not_a_boost_ventilation(coord):
    c, hub = ptc_setup(coord)
    ptc_rooms(c, True)
    c.follow_ptc()
    run(ptc_tasks(c)[0][1])
    assert c.boost.active and not c.user_boost_active
    # the user starts a boost on top: no further write, but it is theirs from now on
    hub.writes.clear()
    fan_state(c, mode=1, stage=4, auto=False)
    run(c.async_start_boost(15))
    assert hub.writes == [] and c.user_boost_active
    ptc_rooms(c, False)
    for _ in range(3):
        c.follow_ptc()
    assert not ptc_tasks(c), "the PTC stopping does not end the user's boost"
    run(c.async_end_boost())
    assert hub.writes == [(coord.REG_FAN_STAGE_WRITE, 2), (coord.REG_FAN_AUTO_WRITE, 1)]


def test_a_pending_ptc_task_leaves_a_user_boost_alone(coord):
    c, hub = ptc_setup(coord)
    run(c.async_start_boost(60))
    until = c.boost.until
    hub.writes.clear()
    run(c.async_start_boost(10, owner="ptc"))
    run(c.async_end_boost(owner="ptc"))
    assert hub.writes == [] and c.user_boost_active and c.boost.until == until


def test_switching_the_feature_off_ends_its_boost(coord):
    c, _ = ptc_setup(coord)
    ptc_rooms(c, True)
    c.follow_ptc()
    run(ptc_tasks(c)[0][1])
    c.ptc_fan_enabled = False
    c.follow_ptc()
    (name, coro), = ptc_tasks(c)
    coro.close()
    assert name == "proxon_ptc_fan_end"


def test_ptc_boost_is_extended_while_the_ptc_still_runs(coord):
    c, hub = ptc_setup(coord)
    ptc_rooms(c, True)
    c.follow_ptc()
    run(ptc_tasks(c)[0][1])
    assert c.boost.remaining(time.time()) > coord.PTC_FAN_EXTEND_BELOW_MINUTES * 60
    c.follow_ptc()
    assert not ptc_tasks(c), "plenty of time left: nothing to do"
    c.boost.until = time.time() + 60  # about to end
    hub.writes.clear()
    c.follow_ptc()
    (name, coro), = ptc_tasks(c)
    assert name == "proxon_ptc_fan_extend"
    run(coro)
    assert hub.writes == [], "extending writes nothing to the unit"
    assert c.boost.remaining(time.time()) > 25 * 60 and c._ptc_boost


def test_room_setpoint_rounds_half_up_not_to_even(coord):
    c, hub = make(coord)

    async def go():
        for t in (20.5, 21.5, 19.4, 22.6):
            await c.async_set_room_setpoint(0, t)

    run(go())
    assert [v for _, v in hub.writes] == [21, 22, 19, 23], "x.5 always goes up (Python's round() would give 20 and 22)"


def test_the_room_limit_is_defined_once(coord):
    import re
    src = (Path(__file__).resolve().parents[1] / "custom_components" / "proxon_modbus" / "coordinator.py").read_text(encoding="utf-8")
    assert not re.search(r"^MAX_ROOMS\s*=", src, re.M), "imported from const instead"


def test_a_ptc_boost_is_still_the_ptc_boost_after_a_restart(coord):
    c, hub = make(coord)
    fan_state(c, mode=1, stage=2, auto=False)
    run(c.async_start_boost(30, owner="ptc"))
    saved = c.boost.as_dict()
    c2, _ = make(coord)

    class Store:
        async def async_load(self):
            return saved

    c2._boost_store, c2._store = Store(), Store()
    c2.stats.load = lambda data: None
    run(c2.async_load_stats())
    assert c2._ptc_boost is True, "its end by the PTC logic still works"

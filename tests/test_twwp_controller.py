"""TWWP controller: observe mode, control mode, persistence, error handling."""
import asyncio
import random
from datetime import datetime, timezone

import pytest


class FakeStore:
    def __init__(self, data=None):
        self.data, self.saved = data, []

    async def async_load(self):
        return self.data

    async def async_save(self, data):
        self.saved.append(data)


class Home:
    """Entity states and recorded switch calls."""

    def __init__(self, states):
        self.states, self.calls, self.fail = dict(states), [], set()

    def read(self, entity_id):
        return self.states.get(entity_id)

    async def call(self, entity_id, target):
        if entity_id in self.fail:
            raise RuntimeError("boom")
        self.calls.append((entity_id, target))
        self.states[entity_id] = target


CONFIG = {
    "enable_switch": "switch.freigabe",
    "enable_pv_switch": "switch.freigabe_pv",
    "water_temp": "sensor.wasser",
    "outer_temp": "sensor.oberteil",
    "pv_power": "sensor.pv",
    "pv_power_avg": "sensor.pv_avg",
    "brightness": "sensor.hell",
}
STATES = {
    "switch.freigabe": "off", "switch.freigabe_pv": "off", "sensor.wasser": "45",
    "sensor.oberteil": "10", "sensor.pv": "3000", "sensor.pv_avg": "2500", "sensor.hell": "1200",
}


def make(twwp_controller, config=None, states=None, store=None):
    home = Home(states or STATES)
    ctl = twwp_controller.TwwpController(
        {**CONFIG, **(config or {})}, home.read, home.call, store or FakeStore(), clock=lambda: 1000.0
    )
    return ctl, home


def test_observe_mode_switches_nothing_but_reports(twwp_controller):
    ctl, home = make(twwp_controller)
    asyncio.run(ctl.async_run())
    assert home.calls == []
    assert ctl.state.program == "pv" and ctl.state.pv_status == "pv" and ctl.state.reason == "pv"
    assert ctl.state.planned == [("switch.freigabe", "on"), ("switch.freigabe_pv", "on")]
    assert ctl.state.last_run == 1000.0


def test_plan_only_lists_switches_that_differ(twwp_controller):
    ctl, home = make(twwp_controller, states={**STATES, "switch.freigabe": "on"})
    asyncio.run(ctl.async_run())
    assert ctl.state.planned == [("switch.freigabe_pv", "on")]


def test_control_mode_switches_and_stops_repeating(twwp_controller):
    ctl, home = make(twwp_controller, {"control": True})
    asyncio.run(ctl.async_run())
    assert home.calls == [("switch.freigabe", "on"), ("switch.freigabe_pv", "on")]
    asyncio.run(ctl.async_run())  # already in the wanted state: no repeated telegrams
    assert len(home.calls) == 2 and ctl.state.planned == []


def test_failsafe_leaves_the_heat_pump_to_itself(twwp_controller):
    ctl, home, now = make_timed(twwp_controller, {"control": True},
                                {**STATES, "switch.freigabe": "off", "switch.freigabe_pv": "on", "sensor.wasser": "unavailable"})
    asyncio.run(ctl.async_run())
    assert ctl.state.reason == "sensor_unavailable"
    assert home.calls == [] and ctl.state.program == "off"  # grace period: nothing is switched yet
    now[0] += twwp_controller.SENSOR_GRACE
    asyncio.run(ctl.async_run())
    assert ctl.state.reason == "sensor_unavailable" and ctl.state.program == "off"
    assert home.calls == [("switch.freigabe", "on"), ("switch.freigabe_pv", "off")]


def test_short_sensor_gap_keeps_program_and_switches(twwp_controller):
    ctl, home, now = make_timed(twwp_controller, {"control": True})
    asyncio.run(ctl.async_run())  # PV program, both switches on
    assert ctl.state.program == "pv"
    home.calls.clear()
    home.states["sensor.wasser"] = "unavailable"
    now[0] += 60
    asyncio.run(ctl.async_run())
    assert ctl.state.program == "pv" and home.calls == []
    home.states["sensor.wasser"] = "45"  # back before the grace period ends
    now[0] += 60
    asyncio.run(ctl.async_run())
    assert ctl.state.program == "pv" and home.calls == []
    home.states["sensor.wasser"] = "unavailable"  # a new gap starts its own grace period
    now[0] += 170
    asyncio.run(ctl.async_run())
    assert ctl.state.program == "pv" and home.calls == []


def test_one_failing_switch_does_not_stop_the_other(twwp_controller):
    ctl, home = make(twwp_controller, {"control": True})
    home.fail.add("switch.freigabe")
    asyncio.run(ctl.async_run())
    assert home.calls == [("switch.freigabe_pv", "on")]
    assert "switch.freigabe" in ctl.state.last_error


def test_target_change_decides_again(twwp_controller):
    ctl, home = make(twwp_controller, states={**STATES, "sensor.pv": "0", "sensor.pv_avg": "0", "sensor.wasser": "46"})
    asyncio.run(ctl.async_run())
    assert ctl.state.program == "normal"  # 46 <= 50 - 3
    asyncio.run(ctl.async_set_target("normal", 40))  # 46 >= 40 + 1: target reached
    assert ctl.state.program == "off" and ctl.state.targets["normal"] == 40.0
    with pytest.raises(KeyError):
        asyncio.run(ctl.async_set_target("nope", 1))


def test_state_is_saved_and_restored(twwp_controller):
    store = FakeStore()
    ctl, _ = make(twwp_controller, store=store)
    asyncio.run(ctl.async_run())
    saved = store.saved[-1]
    assert saved["program"] == "pv" and saved["targets"]["pv"] == 60.0

    store.data = {"program": "night", "pv_status": "too_cold", "targets": {"normal": 55, "pv": "x", "bogus": 1}}
    other, _ = make(twwp_controller, store=store)
    asyncio.run(other.async_load())
    assert other.state.program == "night" and other.state.pv_status == "too_cold"
    assert other.state.targets == {"normal": 55.0, "pv": 60.0, "min": 40.0}

    store.data = {"program": "garbage", "targets": 5}
    third, _ = make(twwp_controller, store=store)
    asyncio.run(third.async_load())
    assert third.state.program == "off"


def test_listeners_are_notified_and_removable(twwp_controller):
    ctl, _ = make(twwp_controller)
    seen = []
    remove = ctl.add_listener(lambda: seen.append(1))
    asyncio.run(ctl.async_run())
    remove()
    asyncio.run(ctl.async_run())
    assert seen == [1]


def test_parse_float_and_build_input(twwp_pure):
    parse = twwp_pure.parse_float
    assert parse("5.5") == 5.5 and parse("-3") == -3.0
    assert parse(None) is None and parse("unavailable") is None and parse("unknown") is None
    assert parse("abc") is None and parse("nan") is None and parse("inf") is None
    inp = twwp_pure.build_input(lambda e: None, {"water_temp": "sensor.w"}, "off", twwp_pure.DEFAULT_TARGETS)
    assert inp.water is None and inp.has_brightness is False and inp.pv_threshold == 1500.0


def test_control_can_be_switched_at_runtime(twwp_controller):
    ctl, home = make(twwp_controller)
    assert ctl.control is False
    asyncio.run(ctl.async_run())
    assert home.calls == []  # observing
    asyncio.run(ctl.async_set_control(True))  # decides again right away and now switches
    assert ctl.control is True
    assert home.calls == [("switch.freigabe", "on"), ("switch.freigabe_pv", "on")]
    asyncio.run(ctl.async_set_control(False))
    assert ctl.control is False


def test_control_is_saved_and_restored(twwp_controller):
    store = FakeStore()
    ctl, _ = make(twwp_controller, store=store)
    asyncio.run(ctl.async_set_control(True))
    assert store.saved[-1]["control"] is True

    other, _ = make(twwp_controller, store=store)
    store.data = store.saved[-1]
    asyncio.run(other.async_load())
    assert other.control is True

    store.data = {"control": "yes"}  # not a bool: ignored, the config value stays
    third, _ = make(twwp_controller, {"control": False}, store=store)
    asyncio.run(third.async_load())
    assert third.control is False


def test_switches_lists_configured_enables(twwp_controller):
    ctl, _ = make(twwp_controller)
    assert ctl.switches == ["switch.freigabe", "switch.freigabe_pv"]
    ctl, _ = make(twwp_controller, {"enable_pv_switch": None})
    assert ctl.switches == ["switch.freigabe"]


def test_hysteresis_changes_the_decision_and_is_kept_inside_its_range(twwp_controller):
    states = {**STATES, "sensor.pv": "0", "sensor.pv_avg": "0", "sensor.wasser": "49"}
    ctl, _ = make(twwp_controller, states=states)
    asyncio.run(ctl.async_run())
    assert ctl.state.reason == "none"  # 49 > 50 - 3
    asyncio.run(ctl.async_set_hysteresis("low", 0.2))  # clamped to the range minimum, 1 K
    assert ctl.state.hysteresis["low"] == 1.0 and ctl.state.reason == "normal"  # 49 <= 50 - 1
    asyncio.run(ctl.async_set_hysteresis("high", 99))
    assert ctl.state.hysteresis["high"] == 5.0
    with pytest.raises(KeyError):
        asyncio.run(ctl.async_set_hysteresis("nope", 1))


def test_hysteresis_is_saved_and_restored(twwp_controller):
    store = FakeStore()
    ctl, _ = make(twwp_controller, store=store)
    asyncio.run(ctl.async_set_hysteresis("high", 2))
    assert store.saved[-1]["hysteresis"] == {"low": 3.0, "high": 2.0}
    other, _ = make(twwp_controller, store=store)
    store.data = {"hysteresis": {"low": 4, "high": "x"}}
    asyncio.run(other.async_load())
    assert other.state.hysteresis == {"low": 4.0, "high": 1.0}  # bad values keep the default
    third, _ = make(twwp_controller, store=store)
    store.data = {"hysteresis": {"low": 99}}  # outside the range: ignored
    asyncio.run(third.async_load())
    assert third.state.hysteresis["low"] == 3.0


def test_targets_are_kept_inside_their_range(twwp_controller, twwp_pure):
    lo, hi = twwp_pure.TARGET_MIN_C, twwp_pure.TARGET_MAX_C
    assert hi == 60.0
    ctl, _ = make(twwp_controller)
    asyncio.run(ctl.async_set_target("pv", 99))
    assert ctl.state.targets["pv"] == hi
    asyncio.run(ctl.async_set_target("min", 5))
    assert ctl.state.targets["min"] == lo
    # values saved while the range was wider (up to 70) are brought back
    store = FakeStore({"targets": {"normal": 70, "pv": 61.5, "min": 20}})
    other, _ = make(twwp_controller, store=store)
    asyncio.run(other.async_load())
    assert other.state.targets == {"normal": hi, "pv": hi, "min": lo}


def make_timed(twwp_controller, config, states=None, store=None):
    home = Home(states or STATES)
    now = [1000.0]
    ctl = twwp_controller.TwwpController(
        {**CONFIG, **config}, home.read, home.call, store or FakeStore(), clock=lambda: now[0]
    )
    return ctl, home, now


def test_minimum_run_time_holds_the_switch_off_decision(twwp_controller):
    ctl, home, now = make_timed(twwp_controller, {"min_on_minutes": 10})
    asyncio.run(ctl.async_set_control(True))  # PV: both switches on at t=1000
    assert home.calls == [("switch.freigabe", "on"), ("switch.freigabe_pv", "on")]
    home.states["sensor.pv"] = home.states["sensor.pv_avg"] = "0"  # cloud: PV ends -> normal program wants to go on
    home.states["sensor.wasser"] = "62"  # PV target reached: wants everything off
    home.calls.clear()
    now[0] = 1000 + 599
    asyncio.run(ctl.async_run())
    assert home.calls == [] and ctl.state.reason == "locked" and ctl.state.program == "pv"
    now[0] = 1000 + 601
    asyncio.run(ctl.async_run())
    assert ("switch.freigabe", "off") in home.calls and ctl.state.reason == "pv_target_reached"


def test_the_end_of_the_pv_release_is_not_held_by_the_minimum_run_time(twwp_controller):
    ctl, home, now = make_timed(twwp_controller, {"min_on_minutes": 60})
    asyncio.run(ctl.async_set_control(True))  # PV program: both switches on
    home.states["sensor.pv"] = home.states["sensor.pv_avg"] = "0"  # the sun is gone, the main switch stays on
    home.calls.clear()
    now[0] = 1000 + 60
    asyncio.run(ctl.async_run())
    assert ctl.state.reason == "pv_end" and home.calls == [("switch.freigabe_pv", "off")]  # only the PV release goes, at once


def test_a_missing_pv_reading_gets_the_same_grace_as_the_other_sensors(twwp_controller):
    ctl, home, now = make_timed(twwp_controller, {"min_on_minutes": 0, "min_off_minutes": 0})
    asyncio.run(ctl.async_set_control(True))
    home.calls.clear()
    home.states["sensor.pv"] = home.states["sensor.pv_avg"] = "unavailable"  # e.g. the inverter integration after a restart
    now[0] += 60
    asyncio.run(ctl.async_run())
    assert home.calls == [] and ctl.state.program == "pv", "a short gap changes nothing"
    now[0] += twwp_controller.SENSOR_GRACE
    asyncio.run(ctl.async_run())
    assert ctl.state.reason == "pv_end" and ("switch.freigabe_pv", "off") in home.calls, "a lasting gap ends the PV release"


def test_minimum_pause_holds_the_switch_on_decision(twwp_controller):
    ctl, home, now = make_timed(twwp_controller, {"min_off_minutes": 5}, states={**STATES, "switch.freigabe": "on", "sensor.wasser": "62"})
    asyncio.run(ctl.async_set_control(True))  # first sighting: no known change, target reached -> off at t=1000
    assert home.calls == [("switch.freigabe", "off")]
    home.states["sensor.wasser"] = "30"  # now it wants to heat again
    home.calls.clear()
    now[0] = 1000 + 200
    asyncio.run(ctl.async_run())
    assert home.calls == [] and ctl.state.reason == "locked"
    now[0] = 1000 + 301
    asyncio.run(ctl.async_run())
    assert ("switch.freigabe", "on") in home.calls


def test_no_lock_without_minutes_and_for_sensor_failure(twwp_controller):
    ctl, home, now = make_timed(twwp_controller, {"min_on_minutes": 0, "min_off_minutes": 0})
    asyncio.run(ctl.async_set_control(True))
    home.states["sensor.wasser"] = "62"
    asyncio.run(ctl.async_run())
    assert ctl.state.reason == "pv_target_reached"  # nothing held back
    ctl2, home2, now2 = make_timed(twwp_controller, {"min_on_minutes": 60, "min_off_minutes": 60})
    asyncio.run(ctl2.async_set_control(True))
    home2.calls.clear()
    home2.states["sensor.wasser"] = "unavailable"
    asyncio.run(ctl2.async_run())
    now2[0] += twwp_controller.SENSOR_GRACE
    asyncio.run(ctl2.async_run())
    assert ctl2.state.reason == "sensor_unavailable" and ("switch.freigabe_pv", "off") in home2.calls  # fail-safe is never held


def test_foreign_switch_change_starts_the_lock(twwp_controller):
    ctl, home, now = make_timed(twwp_controller, {"min_on_minutes": 10}, states={**STATES, "sensor.pv": "0", "sensor.pv_avg": "0", "sensor.wasser": "62"})
    asyncio.run(ctl.async_run())  # observes "off" first
    now[0] = 2000
    home.states["switch.freigabe"] = "on"  # somebody else switched it on
    now[0] = 2060
    asyncio.run(ctl.async_run())
    assert ctl.state.reason == "locked" and ctl.state.switch_since == 2060


def test_switch_state_is_saved_and_restored(twwp_controller):
    store = FakeStore()
    ctl, home, now = make_timed(twwp_controller, {"min_on_minutes": 10}, store=store)
    asyncio.run(ctl.async_set_control(True))
    ctl2, _, _ = make_timed(twwp_controller, {"min_on_minutes": 10}, store=FakeStore(store.saved[-1]))
    asyncio.run(ctl2.async_load())
    assert ctl2.state.switch_state == "on" and ctl2.state.switch_since == 1000.0


def test_lock_is_on_by_default(twwp_controller):
    ctl, home, now = make_timed(twwp_controller, {})  # no minutes configured: 10 minutes each
    asyncio.run(ctl.async_set_control(True))
    home.states["sensor.wasser"] = "62"
    now[0] = 1000 + 300
    asyncio.run(ctl.async_run())
    assert ctl.state.reason == "locked"
    now[0] = 1000 + 601
    asyncio.run(ctl.async_run())
    assert ctl.state.reason == "pv_target_reached"


def test_unchanged_state_is_not_saved_again(twwp_controller):
    store = FakeStore()
    ctl, home = make(twwp_controller, store=store)
    asyncio.run(ctl.async_run())
    assert len(store.saved) == 1
    asyncio.run(ctl.async_run())
    asyncio.run(ctl.async_run())
    assert len(store.saved) == 1  # nothing changed: no further write
    asyncio.run(ctl.async_set_target("normal", 52))
    assert len(store.saved) == 2  # a changed target is saved


class DelayStore(FakeStore):
    """A store like Home Assistant's: quick changes are collected into one delayed write."""

    def __init__(self):
        super().__init__()
        self.delayed = []

    def async_delay_save(self, data_func, delay=0):
        self.delayed.append((data_func(), delay))


def test_a_dragged_slider_is_saved_once_through_the_delayed_store(twwp_controller):
    store = DelayStore()
    ctl, home = make(twwp_controller, store=store)
    asyncio.run(ctl.async_run())
    saved_before = len(store.saved)
    for value in (50, 51, 52, 53):
        asyncio.run(ctl.async_set_target("normal", value))
    assert len(store.saved) == saved_before, "no immediate write per step"
    assert [d["targets"]["normal"] for d, _ in store.delayed][-1] == 53.0 and store.delayed[-1][1] > 0


def test_a_target_out_of_order_is_rejected(twwp_controller):
    ctl, home = make(twwp_controller)
    with pytest.raises(ValueError):
        asyncio.run(ctl.async_set_target("min", 55))  # above the normal target of 50
    assert ctl.state.targets["min"] == 40.0
    with pytest.raises(ValueError):
        asyncio.run(ctl.async_set_target("pv", 45))  # below the normal target
    asyncio.run(ctl.async_set_target("normal", 55))  # still below PV (60) and above the minimum
    assert ctl.state.targets["normal"] == 55.0


def test_an_unreachable_switch_is_logged_once_until_it_works_again(twwp_controller, caplog):
    ctl, home = make(twwp_controller, {"min_on_minutes": 0, "min_off_minutes": 0})
    home.fail.add("switch.freigabe")
    asyncio.run(ctl.async_set_control(True))  # wants it on, the switch refuses
    for _ in range(3):
        asyncio.run(ctl.async_run())
    assert len([r for r in caplog.records if "switching switch.freigabe" in r.getMessage()]) == 1
    home.fail.clear()
    asyncio.run(ctl.async_run())  # works again
    assert home.states["switch.freigabe"] == "on"
    home.states["switch.freigabe"] = "off"
    home.fail.add("switch.freigabe")
    caplog.clear()
    asyncio.run(ctl.async_run())
    assert any("switching switch.freigabe" in r.getMessage() for r in caplog.records), "logged again after it had worked"


def test_a_pv_power_in_kilowatts_is_read_in_watts(twwp_pure):
    assert twwp_pure.scaled_power("3.2", "kW") == "3200.0"
    assert twwp_pure.scaled_power("2", "MW") == "2000000.0"
    assert twwp_pure.scaled_power("1800", "W") == "1800"
    assert twwp_pure.scaled_power("unavailable", "kW") == "unavailable"
    assert twwp_pure.scaled_power(None, "kW") is None


# --- Legionella protection -------------------------------------------------------------------------------------------

NOON = 1_767_268_800.0  # 2026-01-01 12:00 UTC
BOTH_ON = [("switch.freigabe", "on"), ("switch.freigabe_pv", "on")]
NO_PV = {"sensor.pv": "0", "sensor.pv_avg": "0"}


def make_legionella(twwp_controller, config=None, states=None, store=None, enabled=True):
    """Controller at noon with a known UTC clock; `now[0]` moves the time."""
    home = Home({**STATES, **(states or {})})
    now = [NOON]
    ctl = twwp_controller.TwwpController(
        {**CONFIG, "control": True, **(config or {})}, home.read, home.call, store or FakeStore(),
        clock=lambda: now[0], to_local=lambda ts: datetime.fromtimestamp(ts, timezone.utc),
    )
    ctl.state.legionella.enabled = enabled
    return ctl, home, now


def minutes(ctl, now, count):
    """Let `count` minutes pass, one decision each."""
    async def go():
        for _ in range(count):
            now[0] += 60
            await ctl.async_run()

    asyncio.run(go())


def running(twwp_controller, **kw):
    """A controller whose run started a minute ago (with PV surplus) and has switched both on."""
    ctl, home, now = make_legionella(twwp_controller, **kw)
    asyncio.run(ctl.async_run())
    assert ctl.state.program == "legionella"
    home.calls.clear()
    minutes(ctl, now, 1)
    return ctl, home, now


def test_legionella_off_changes_nothing(twwp_controller, twwp_pure):
    """Function off: the same as `decide` with the rules around it, in random situations, minute by minute."""
    class Plain(twwp_controller.TwwpController):
        """The controller without the legionella steps."""

        def _legionella_decision(self, inp):
            return None, False

        def _release_pv_after_run(self, decision, ended):
            return decision

    rnd = random.Random(1)
    seen = set()
    for control in (True, False):
        ctl, home, now = make_legionella(twwp_controller, {"control": control}, enabled=False)
        plain_home = Home(home.states)
        plain = Plain({**CONFIG, "control": control}, plain_home.read, plain_home.call, FakeStore(), clock=lambda: now[0])
        for _ in range(1500):
            change = {}
            if rnd.random() < 0.3:
                change["sensor.wasser"] = rnd.choice(["35", "41", "45", "49", "52", "58", "60", "62", "unavailable"])
            if rnd.random() < 0.2:
                change["sensor.pv"] = change["sensor.pv_avg"] = rnd.choice(["0", "3000", "unavailable"])
            if rnd.random() < 0.2:
                change["sensor.hell"] = rnd.choice(["100", "700", "1200", "unavailable"])
            if rnd.random() < 0.1:
                change["sensor.oberteil"] = rnd.choice(["-5", "3", "10", "unavailable"])
            if rnd.random() < 0.05:
                change[rnd.choice(["switch.freigabe", "switch.freigabe_pv"])] = rnd.choice(["on", "off", "unavailable"])
            home.states.update(change)
            plain_home.states.update(change)
            home.fail = plain_home.fail = {"switch.freigabe_pv"} if rnd.random() < 0.1 else set()
            minutes(ctl, now, 1)
            asyncio.run(plain.async_run())
            a, b = ctl.state, plain.state
            assert (a.program, a.reason, a.planned, a.pv_status) == (b.program, b.reason, b.planned, b.pv_status)
            assert home.calls == plain_home.calls
            seen.add(a.reason)
    assert seen >= set(twwp_pure.REASONS) - {"legionella", "legionella_end", "night_end"}


def test_legionella_run_overrides_night(twwp_controller):
    ctl, home, now = running(twwp_controller)
    home.states.update({"sensor.hell": "100", "sensor.wasser": "55", **NO_PV})
    minutes(ctl, now, 5)
    assert home.states["switch.freigabe"] == home.states["switch.freigabe_pv"] == "on" and home.calls == []
    assert ctl.state.program == ctl.state.reason == "legionella"


def test_run_starts_only_in_its_pv_conditions(twwp_controller):
    ctl, home, now = make_legionella(twwp_controller, states={"sensor.oberteil": "5"})  # not above the 5 degC minimum
    asyncio.run(ctl.async_run())
    assert ctl.state.legionella.run_since is None and ctl.state.legionella.status == "due"
    home.states["sensor.oberteil"] = "-1"
    minutes(ctl, now, 1)
    assert ctl.state.legionella.status == "too_cold"


def test_run_ends_and_releases_both(twwp_controller):
    ctl, home, now = running(twwp_controller)
    home.states["sensor.wasser"] = "60"
    minutes(ctl, now, 61)
    assert home.calls == [("switch.freigabe", "off"), ("switch.freigabe_pv", "off")]
    assert ctl.state.program == "off" and ctl.state.reason == "legionella_end"
    assert ctl.state.legionella.last_reached == now[0]
    minutes(ctl, now, 60)
    assert len(home.calls) == 2 and ctl.state.program == "off"


def test_end_replaces_the_ordinary_decision_of_that_pass(twwp_controller):
    ctl, home, now = running(twwp_controller, config={"min_on_minutes": 0, "min_off_minutes": 0})
    home.states["sensor.wasser"] = "45"  # `decide` wants the PV program right now
    asyncio.run(ctl.async_cancel_legionella())
    assert home.calls == [("switch.freigabe", "off"), ("switch.freigabe_pv", "off")]
    minutes(ctl, now, 1)
    assert ctl.state.program == "pv" and home.calls[2:] == BOTH_ON


def test_failed_pv_release_is_retried(twwp_controller):
    store = FakeStore()
    ctl, home, now = running(twwp_controller, store=store)
    home.states.update({"sensor.wasser": "60", **NO_PV})
    home.fail.add("switch.freigabe_pv")
    minutes(ctl, now, 65)
    assert home.calls == [("switch.freigabe", "off")] and "switch.freigabe_pv" in ctl.state.last_error
    home.states["sensor.wasser"] = "49"  # the ordinary rules have nothing to do
    home.states["switch.freigabe_pv"] = "unavailable"
    minutes(ctl, now, 15)
    assert ctl.state.reason == "none" and ctl.state.planned == []  # unknown state: not tried, not forgotten
    # the marker survives a restart
    other, home2, now2 = make_legionella(twwp_controller, store=FakeStore(store.saved[-1]), states=home.states)
    asyncio.run(other.async_load())
    now2[0] = now[0]
    home2.states["switch.freigabe_pv"] = "on"
    minutes(other, now2, 1)
    assert home2.calls == [("switch.freigabe_pv", "off")]
    minutes(other, now2, 1)
    home2.states["switch.freigabe_pv"] = "on"  # switched on by somebody else later: left alone
    minutes(other, now2, 1)
    assert len(home2.calls) == 1


def test_cancel_right_after_start_respects_min_on(twwp_controller):
    ctl, home, now = running(twwp_controller)
    home.states.update(NO_PV)
    asyncio.run(ctl.async_cancel_legionella())
    assert home.calls == [("switch.freigabe_pv", "off")] and home.states["switch.freigabe"] == "on"
    assert ctl.state.program == "normal" and ctl.state.reason == "legionella_end"
    minutes(ctl, now, 5)
    assert ctl.state.legionella.run_since is None and home.states["switch.freigabe_pv"] == "off"


def test_switching_the_function_off_ends_the_run(twwp_controller):
    ctl, home, now = running(twwp_controller)
    asyncio.run(ctl.async_set_legionella(False))
    assert ctl.state.legionella.run_since is None and ctl.state.program == "normal"
    assert home.calls == [("switch.freigabe_pv", "off")]


def held_back(twwp_controller, store=None):
    """The main switch has just been switched off, then the protection is enabled."""
    ctl, home, now = make_legionella(
        twwp_controller, states={"switch.freigabe": "on", "sensor.wasser": "62"}, store=store, enabled=False)
    asyncio.run(ctl.async_run())
    assert home.calls == [("switch.freigabe", "off")]
    home.calls.clear()
    home.states["sensor.wasser"] = "50"
    now[0] += 60
    asyncio.run(ctl.async_set_legionella(True))
    return ctl, home, now


def test_start_waits_for_min_off(twwp_controller):
    store = FakeStore()
    ctl, home, now = held_back(twwp_controller, store)
    writes = len(store.saved)
    assert ctl.state.reason == "locked" and ctl.state.program == "off" and home.calls == []
    minutes(ctl, now, 8)
    assert ctl.state.reason == "locked" and ctl.state.legionella.run_since == now[0]
    assert len(store.saved) <= writes + 1  # the moving start time is not written every minute
    minutes(ctl, now, 1)
    assert ctl.state.reason == ctl.state.program == "legionella" and home.calls == BOTH_ON
    assert ctl.state.legionella.run_since == now[0] - 60


def test_cancel_while_held_back_leaves_the_main_switch_off(twwp_controller):
    ctl, home, now = held_back(twwp_controller)
    asyncio.run(ctl.async_cancel_legionella())
    assert home.calls == [] and ctl.state.program == "off" and ctl.state.legionella.run_since is None


def test_a_foreign_switch_off_does_not_extend_the_run(twwp_controller):
    ctl, home, now = running(twwp_controller)
    began = ctl.state.legionella.run_since
    home.states["switch.freigabe"] = "off"
    minutes(ctl, now, 3)
    assert ctl.state.reason == "locked" and ctl.state.legionella.run_since == began


def test_dry_run_only_plans(twwp_controller):
    ctl, home, now = make_legionella(twwp_controller, {"control": False})
    asyncio.run(ctl.async_run())
    assert home.calls == [] and ctl.state.planned == BOTH_ON and ctl.state.program == "legionella"
    home.states.update({"switch.freigabe_pv": "on", "sensor.wasser": "49", **NO_PV})
    asyncio.run(ctl.async_cancel_legionella())
    assert ctl.state.planned == [("switch.freigabe_pv", "off")]
    minutes(ctl, now, 1)
    assert ctl.state.planned == [] and home.calls == []  # no plan that stays for ever


def test_enabling_control_drops_simulated_run(twwp_controller):
    ctl, home, now = make_legionella(twwp_controller, {"control": False}, {"sensor.wasser": "49"})
    asyncio.run(ctl.async_run())
    assert ctl.state.legionella.run_since is not None
    home.states.update(NO_PV)
    asyncio.run(ctl.async_set_control(True))
    assert ctl.state.legionella.run_since is None and not ctl.state.legionella.failed
    assert ctl.state.program == "off" and home.calls == []


def test_control_on_again_keeps_a_real_run_and_off_drops_it(twwp_controller):
    ctl, home, now = running(twwp_controller)
    home.states.update({"sensor.wasser": "49", **NO_PV})
    asyncio.run(ctl.async_set_control(True))
    assert ctl.state.program == "legionella"
    asyncio.run(ctl.async_set_control(False))
    assert ctl.state.legionella.run_since is None and ctl.state.program == "off" and home.calls == []


def test_manual_start_refusals(twwp_controller):
    ctl, home, now = make_legionella(twwp_controller, {"control": False}, NO_PV, enabled=False)

    def refused(text):
        with pytest.raises(ValueError) as err:
            asyncio.run(ctl.async_start_legionella())
        assert str(err.value) == text

    refused("off")
    asyncio.run(ctl.async_set_legionella(True))
    refused("dry_run")
    asyncio.run(ctl.async_set_control(True))
    home.states["sensor.oberteil"] = "-1"  # not seen by any pass yet
    refused("too_cold")
    home.states["sensor.oberteil"] = "3"
    asyncio.run(ctl.async_start_legionella())
    assert ctl.state.program == "legionella" and home.states["switch.freigabe_pv"] == "on"
    refused("running")


def test_legionella_values_are_kept_inside_their_range(twwp_controller):
    store = DelayStore()
    ctl, home, now = make_legionella(twwp_controller, store=store, enabled=False)
    asyncio.run(ctl.async_run())
    writes = len(store.saved)
    for key, value in (("days", 1), ("temp", 99), ("hold", 30)):
        asyncio.run(ctl.async_set_legionella_value(key, value))
    assert ctl.state.legionella.settings == {"days": 7.0, "temp": 65.0, "hold": 30.0}
    assert len(store.saved) == writes and store.delayed[-1][0]["legionella"]["settings"]["temp"] == 65.0
    with pytest.raises(KeyError):
        asyncio.run(ctl.async_set_legionella_value("nope", 1))


def test_no_write_per_minute_while_heating_and_holding(twwp_controller):
    store = FakeStore()
    ctl, home, now = running(twwp_controller, store=store)
    writes = len(store.saved)
    for tenth in range(500, 590):
        home.states["sensor.wasser"] = str(tenth / 10)  # a new peak every minute
        minutes(ctl, now, 1)
    assert len(store.saved) == writes
    home.states["sensor.wasser"] = "60"
    minutes(ctl, now, 30)
    assert len(store.saved) <= writes + 2


def test_sensor_failure_during_a_run(twwp_controller):
    ctl, home, now = running(twwp_controller)
    home.states["sensor.wasser"] = "unavailable"
    minutes(ctl, now, 3)
    assert home.calls == [] and ctl.state.program == "legionella"  # grace period
    minutes(ctl, now, 1)
    assert home.calls == [("switch.freigabe_pv", "off")] and ctl.state.reason == "sensor_unavailable"
    home.states["sensor.wasser"] = "50"
    minutes(ctl, now, 1)
    assert ctl.state.program == "legionella" and home.states["switch.freigabe_pv"] == "on"  # goes on
    home.states["sensor.wasser"] = "unavailable"
    home.calls.clear()
    minutes(ctl, now, 12 * 60)
    assert ctl.state.legionella.run_since is None and ctl.state.legionella.failed
    assert ctl.state.reason == "sensor_unavailable" and home.calls == [("switch.freigabe_pv", "off")]


def test_end_during_the_sensor_grace_is_applied_when_the_sensor_is_back(twwp_controller):
    ctl, home, now = running(twwp_controller)
    home.states["sensor.wasser"] = "unavailable"
    minutes(ctl, now, 1)
    asyncio.run(ctl.async_cancel_legionella())
    assert home.calls == []
    home.states.update({"sensor.wasser": "49", **NO_PV})
    minutes(ctl, now, 1)
    assert home.calls == [("switch.freigabe_pv", "off")] and ctl.state.reason == "legionella_end"


def test_state_survives_restart(twwp_controller):
    store = FakeStore()
    ctl, home, now = running(twwp_controller, store=store)
    home.states["sensor.wasser"] = "60"
    minutes(ctl, now, 20)
    asyncio.run(ctl.async_save_now())
    before = ctl.state.legionella
    assert store.saved[-1]["legionella"]["hold_seen"] == now[0]
    for gap, hold_since in ((300, before.hold_since), (301, now[0] + 301)):
        other, _, now2 = make_legionella(twwp_controller, states=home.states, store=FakeStore(store.saved[-1]))
        asyncio.run(other.async_load())
        now2[0] = now[0] + gap
        asyncio.run(other.async_run())
        assert other.state.legionella.run_since == before.run_since and other.state.program == "legionella"
        assert other.state.legionella.hold_since == hold_since


def test_hold_survives_a_restart_with_a_late_sensor(twwp_controller):
    store = FakeStore()
    ctl, home, now = running(twwp_controller, store=store)
    home.states["sensor.wasser"] = "60"
    minutes(ctl, now, 20)
    asyncio.run(ctl.async_save_now())
    hold_since = ctl.state.legionella.hold_since
    other, home2, now2 = make_legionella(
        twwp_controller, states={**home.states, "sensor.wasser": "unavailable"}, store=FakeStore(store.saved[-1]))
    asyncio.run(other.async_load())
    now2[0] = now[0] + 120
    asyncio.run(other.async_run())
    home2.states["sensor.wasser"] = "60"
    minutes(other, now2, 1)
    assert hold_since is not None and other.state.legionella.hold_since == hold_since


def test_a_sensor_failure_does_not_restart_the_time_limit(twwp_controller):
    for restart in (False, True):
        store = FakeStore()
        ctl, home, now = running(twwp_controller, store=store)
        began = ctl.state.legionella.run_since
        home.states["sensor.wasser"] = "unavailable"
        minutes(ctl, now, 5)
        assert ctl.state.program == "off"  # the fail-safe, while the run goes on
        if restart:
            data, at = store.saved[-1], now[0]
            ctl, home, now = make_legionella(twwp_controller, states=home.states, store=FakeStore(data))
            asyncio.run(ctl.async_load())
            now[0] = at
        home.states.update({"switch.freigabe": "off", "sensor.wasser": "50"})  # switched off by somebody else
        minutes(ctl, now, 1)
        assert ctl.state.reason == "locked" and ctl.state.legionella.run_since == began
        minutes(ctl, now, 12 * 60 - 8)
        assert now[0] == began + 12 * 3600 - 60 and ctl.state.program == "legionella"
        minutes(ctl, now, 1)
        assert ctl.state.legionella.run_since is None and ctl.state.legionella.failed


def test_a_stored_run_without_the_begun_mark_counts_as_begun(twwp_controller):
    store = FakeStore()
    held_back(twwp_controller, store)
    for old, begun in ((False, False), (True, True)):
        data = {**store.saved[-1], "legionella": dict(store.saved[-1]["legionella"])}
        if old:
            del data["legionella"]["run_begun"]
        ctl, _, _ = make_legionella(twwp_controller, store=FakeStore(data))
        asyncio.run(ctl.async_load())
        assert ctl.state.legionella.run_since is not None and ctl.state.legionella.run_begun is begun


class LateHome(Home):
    """Switches whose new state only shows after `report`, like polled ones."""

    def __init__(self, states):
        super().__init__(states)
        self.real = {}

    async def call(self, entity_id, target):
        self.calls.append((entity_id, target))
        self.real[entity_id] = target

    def report(self):
        self.states.update(self.real)


def make_late(twwp_controller, states=None):
    ctl, home, now = make_legionella(twwp_controller, states=states)
    late = LateHome(home.states)
    ctl._read, ctl._call = late.read, late.call
    asyncio.run(ctl.async_run())
    assert late.calls == BOTH_ON and ctl.state.program == "legionella"
    late.calls.clear()
    return ctl, late, now


def test_cancel_before_the_switches_report_on(twwp_controller):
    ctl, home, now = make_late(twwp_controller, {"sensor.wasser": "49"})
    home.states.update(NO_PV)
    now[0] += 2
    asyncio.run(ctl.async_cancel_legionella())
    assert home.calls == [("switch.freigabe", "off"), ("switch.freigabe_pv", "off")]
    home.states.update({"switch.freigabe": "on", "switch.freigabe_pv": "on"})  # the start shows up only now
    minutes(ctl, now, 1)
    assert home.calls[2:] == [("switch.freigabe_pv", "off")]  # the marker is still there
    home.report()
    minutes(ctl, now, 60)
    assert home.real == {"switch.freigabe": "off", "switch.freigabe_pv": "off"} and len(home.calls) == 3


def test_regular_end_before_the_switches_report_on(twwp_controller):
    ctl, home, now = make_late(twwp_controller, {"sensor.wasser": "50"})
    home.states.update({**NO_PV, "sensor.wasser": "60"})
    ctl.state.legionella.hold_since, ctl.state.legionella.hold_seen = now[0] - 3590, now[0]
    now[0] += 10
    asyncio.run(ctl.async_run())
    assert ctl.state.reason == "legionella_end"
    assert home.calls == [("switch.freigabe", "off"), ("switch.freigabe_pv", "off")]
    home.report()
    minutes(ctl, now, 5)
    assert len(home.calls) == 2


def test_control_off_during_a_real_run_releases_pv_once_it_is_on_again(twwp_controller):
    store = FakeStore()
    ctl, home, now = running(twwp_controller, store=store)
    home.states.update({"sensor.wasser": "49", **NO_PV})
    asyncio.run(ctl.async_set_control(False))
    minutes(ctl, now, 30)
    assert home.calls == [] and ctl.state.planned == []
    other, home2, now2 = make_legionella(twwp_controller, states=home.states, store=FakeStore(store.saved[-1]))
    asyncio.run(other.async_load())  # kept across a restart, too
    now2[0] = now[0]
    asyncio.run(other.async_set_control(True))
    minutes(other, now2, 5)
    assert home2.calls == [("switch.freigabe_pv", "off")]


def test_a_simulated_run_leaves_no_marker(twwp_controller):
    for finish in ("cancel", "control"):
        ctl, home, now = make_legionella(twwp_controller, {"control": False}, {"sensor.wasser": "49"})
        asyncio.run(ctl.async_run())
        home.states.update({"switch.freigabe_pv": "on", **NO_PV})
        if finish == "cancel":
            asyncio.run(ctl.async_cancel_legionella())
        asyncio.run(ctl.async_set_control(True))
        minutes(ctl, now, 5)
        assert home.calls == [], finish


def test_old_store_loads(twwp_controller):
    ctl, _, _ = make_legionella(twwp_controller, store=FakeStore({"control": True, "program": "night"}))
    asyncio.run(ctl.async_load())
    assert ctl.state.program == "night" and ctl.state.legionella.enabled is False


def test_default_local_time_is_timezone_aware(twwp_controller):
    ctl, _ = make(twwp_controller)
    assert ctl._to_local(1000.0).tzinfo is not None

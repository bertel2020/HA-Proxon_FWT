"""Decision logic of the legionella protection."""
from datetime import datetime, timezone

T0 = 1_767_268_800  # 2026-01-01 12:00 UTC
DAY = 86400
MIDNIGHT = T0 + DAY // 2  # the next local (UTC) midnight after T0


def inp(legionella, now, water=50.0, **over):
    values = dict(
        water=water, now=now, local=datetime.fromtimestamp(now, timezone.utc),
        pv=False, too_cold=False, brightness=1000.0, day_above=950.0, control=True,
    )
    return legionella.LegionellaInput(**{**values, **over})


def active(legionella, **over):
    return legionella.LegionellaState(enabled=True, **over)


def test_hold_counts_once_despite_wobble(legionella):
    s = legionella.LegionellaState()
    done = [legionella.track(s, inp(legionella, T0 + m * 60, 60.0 if m % 2 == 0 else 59.0)) for m in range(61)]
    assert done.count(True) == 1 and s.last_reached == T0 + 3600


def test_hold_restarts_below_tolerance_and_after_gap(legionella):
    s = legionella.LegionellaState()
    for m in range(30):
        legionella.track(s, inp(legionella, T0 + m * 60, 60.0))
    assert s.hold_since == T0
    legionella.track(s, inp(legionella, T0 + 1800, 57.9))
    assert s.hold_since is None
    legionella.track(s, inp(legionella, T0 + 1860, 60.0))
    assert s.hold_since == T0 + 1860
    legionella.track(s, inp(legionella, T0 + 1860 + 301, 60.0))
    assert s.hold_since == T0 + 1860 + 301


def test_hold_survives_a_short_gap_in_the_readings(legionella):
    for gap, kept in ((300, True), (301, False)):
        s = legionella.LegionellaState()
        legionella.track(s, inp(legionella, T0, 60.0))
        legionella.track(s, inp(legionella, T0 + 60, None))
        assert s.hold_since == T0 and s.hold_seen == T0  # a missing reading is not a sighting
        legionella.track(s, inp(legionella, T0 + gap, 60.0))
        assert s.hold_since == (T0 if kept else T0 + gap)


def test_hold_ends_during_a_long_gap_without_waiting_for_a_reading(legionella):
    s = legionella.LegionellaState()
    legionella.track(s, inp(legionella, T0, 60.0))
    legionella.track(s, inp(legionella, T0 + 300, None))
    assert s.hold_since == T0
    legionella.track(s, inp(legionella, T0 + 301, None))
    assert s.hold_since is None and s.hold_seen is None


def test_hold_is_only_completed_by_a_reading(legionella):
    s = legionella.LegionellaState()
    for m in range(59):
        legionella.track(s, inp(legionella, T0 + m * 60, 60.0))
    for m in (59, 60, 61):
        assert not legionella.track(s, inp(legionella, T0 + m * 60, None))
    assert s.last_reached is None and s.hold_since == T0
    assert legionella.track(s, inp(legionella, T0 + 62 * 60, 60.0))
    assert s.last_reached == T0 + 62 * 60


def test_hold_survives_a_clock_step_back(legionella):
    s = legionella.LegionellaState()
    legionella.track(s, inp(legionella, T0, 60.0))
    assert not legionella.track(s, inp(legionella, T0 - 30, 60.0))
    assert s.hold_since == T0 and s.last_reached is None


def test_changed_target_applies_to_a_running_hold(legionella):
    s = legionella.LegionellaState()
    legionella.track(s, inp(legionella, T0, 60.0))
    s.settings[legionella.KEY_TEMP] = 65.0
    legionella.track(s, inp(legionella, T0 + 60, 60.0))
    assert s.hold_since is None


def test_off_never_runs_but_tracks(legionella):
    s = legionella.LegionellaState(failed=True, due_since=T0 - DAY)
    for m in range(61):
        assert legionella.step(s, inp(legionella, T0 + m * 60, 60.0, pv=True)) is None
    assert s.status == "off" and s.due_since is None and s.failed is False
    assert s.last_reached == T0 + 3600 and s.run_since is None


def test_due_starts_with_pv_at_once_and_without_after_three_days(legionella):
    s = active(legionella)
    assert legionella.step(s, inp(legionella, T0, pv=True)) == "run"
    assert s.status == "heating" and s.run_since == T0 and s.peak == 50.0

    s = active(legionella)
    assert legionella.step(s, inp(legionella, T0)) is None
    assert s.status == "due" and s.due_since == T0
    assert legionella.step(s, inp(legionella, T0 + 3 * DAY - 60)) is None
    assert legionella.step(s, inp(legionella, T0 + 3 * DAY)) == "run"

    def after_wait(hour, minute, brightness):
        s = active(legionella, due_since=T0)
        now = T0 + 4 * DAY - DAY // 2 + hour * 3600 + minute * 60
        return legionella.step(s, inp(legionella, now, brightness=brightness))

    assert after_wait(12, 0, 100.0) is None
    assert after_wait(9, 59, None) is None
    assert after_wait(10, 0, None) == "run"
    assert after_wait(16, 0, None) is None


def test_not_due_before_the_interval_ends(legionella):
    s = active(legionella, last_reached=T0)
    assert legionella.next_due(s) == T0 + 30 * DAY
    assert legionella.step(s, inp(legionella, T0 + 30 * DAY - 60, pv=True)) is None
    assert s.status == "ready" and s.due_since is None
    assert legionella.step(s, inp(legionella, T0 + 30 * DAY, pv=True)) == "run"
    assert legionella.next_due(legionella.LegionellaState()) is None


def test_no_start_when_too_cold(legionella):
    s = active(legionella)
    assert legionella.step(s, inp(legionella, T0, pv=True, too_cold=True)) is None
    assert s.status == "too_cold" and s.run_since is None


def test_run_ends_after_hold(legionella):
    s = active(legionella)
    assert legionella.step(s, inp(legionella, T0, pv=True)) == "run"
    results = [legionella.step(s, inp(legionella, T0 + m * 60, 61.0, too_cold=True)) for m in range(1, 61)]
    assert results == ["run"] * 60 and s.status == "holding"
    assert legionella.step(s, inp(legionella, T0 + 61 * 60, 61.0)) == "end"
    assert s.status == "ready" and s.run_since is None and s.peak == 61.0
    assert legionella.step(s, inp(legionella, T0 + 62 * 60, 61.0, pv=True)) is None


def test_start_runs_regardless_of_due_date_and_pv(legionella):
    s = active(legionella, last_reached=T0, failed=True, peak=55.0, not_before=MIDNIGHT)
    legionella.start(s, T0 + 60)
    assert s.run_since == T0 + 60 and s.peak is None and s.failed is False
    assert legionella.step(s, inp(legionella, T0 + 120, brightness=0.0)) == "run"
    legionella.start(s, T0 + 180)  # pressed again: the run and its limit go on
    assert s.run_since == T0 + 60 and s.peak == 50.0


def test_limit_fails_and_retries_next_day(legionella):
    s = active(legionella)
    legionella.step(s, inp(legionella, T0, 56.8, pv=True))
    end = T0 + 12 * 3600
    assert legionella.step(s, inp(legionella, end - 60, 55.0)) == "run"
    assert legionella.step(s, inp(legionella, end, 55.0, pv=True)) == "end"
    assert s.failed and s.status == "failed" and s.peak == 56.8
    assert s.not_before == MIDNIGHT + DAY  # `end` is a midnight itself
    assert legionella.step(s, inp(legionella, s.not_before - 60, pv=True)) is None
    assert s.status == "failed"
    assert legionella.step(s, inp(legionella, s.not_before, pv=True)) == "run"
    assert s.failed is True and s.status == "heating"  # only a success clears it


def test_success_of_the_retry_clears_failed(legionella):
    s = active(legionella, failed=True)
    assert legionella.step(s, inp(legionella, T0, 60.0, pv=True)) == "run"
    assert s.failed is True
    results = [legionella.step(s, inp(legionella, T0 + m * 60, 60.0)) for m in range(1, 61)]
    assert results[-1] == "end" and s.failed is False and s.status == "ready"


def test_dry_run_limit_keeps_an_earlier_failure(legionella):
    s = active(legionella, failed=True)
    assert legionella.step(s, inp(legionella, T0, pv=True)) == "run"
    assert legionella.step(s, inp(legionella, T0 + 12 * 3600, control=False)) == "end"
    assert s.failed is True and s.status == "failed"


def test_failed_peak_belongs_to_the_run_that_failed(legionella):
    def failed():
        s = active(legionella)
        legionella.step(s, inp(legionella, T0, 56.8, pv=True))
        legionella.step(s, inp(legionella, T0 + 12 * 3600, 55.0))
        assert s.failed and s.failed_peak == 56.8
        return s, s.not_before

    s, retry = failed()
    assert legionella.step(s, inp(legionella, retry, 40.0, pv=True)) == "run"
    legionella.cancel(s, inp(legionella, retry + 60, 40.0))
    assert s.status == "failed" and s.peak == 40.0 and s.failed_peak == 56.8  # a cancelled retry
    retry = s.not_before
    assert legionella.step(s, inp(legionella, retry, 41.0, pv=True, control=False)) == "run"
    assert legionella.step(s, inp(legionella, retry + 12 * 3600, 41.0, control=False)) == "end"
    assert s.status == "failed" and s.failed_peak == 56.8  # a simulated one
    assert legionella.load(legionella.dump(s)) == s
    retry = s.not_before
    legionella.step(s, inp(legionella, retry, 58.0, pv=True))
    legionella.step(s, inp(legionella, retry + 12 * 3600, 50.0))
    assert s.failed_peak == 58.0  # a real one that failed as well

    s, retry = failed()
    legionella.start(s, retry)
    assert not s.failed and s.failed_peak is None
    s, retry = failed()
    s.enabled = False
    legionella.step(s, inp(legionella, retry))
    assert not s.failed and s.failed_peak is None
    s, retry = failed()
    for m in range(61):
        legionella.step(s, inp(legionella, retry + m * 60, 60.0))
    assert not s.failed and s.failed_peak is None


def test_clock_far_back_does_not_make_the_run_endless(legionella):
    s = active(legionella)
    legionella.start(s, T0 + 30 * DAY)
    assert legionella.step(s, inp(legionella, T0)) == "run"
    assert s.run_since == T0
    assert legionella.step(s, inp(legionella, T0 + 12 * 3600)) == "end"


def test_not_before_far_ahead_is_dropped(legionella):
    s = active(legionella, not_before=T0 + 2 * DAY)
    assert legionella.step(s, inp(legionella, T0, pv=True)) is None
    assert s.not_before == T0 + 2 * DAY
    s.not_before = T0 + 2 * DAY + 1
    assert legionella.step(s, inp(legionella, T0, pv=True)) == "run"
    assert s.not_before is None


def test_limit_also_without_sensor(legionella):
    s = active(legionella)
    legionella.start(s, T0)
    assert legionella.step(s, inp(legionella, T0 + 60, None)) == "run"
    assert legionella.step(s, inp(legionella, T0 + 12 * 3600, None)) == "end"
    assert s.peak is None


def test_dry_run_limit_does_not_fail(legionella):
    s = active(legionella)
    legionella.start(s, T0)
    assert legionella.step(s, inp(legionella, T0 + 12 * 3600, control=False)) == "end"
    assert s.failed is False and s.status == "due" and s.not_before is not None


def test_cancel_does_not_restart_today(legionella):
    s = active(legionella)
    assert legionella.cancel(s, inp(legionella, T0)) is False
    legionella.step(s, inp(legionella, T0, pv=True))
    assert legionella.cancel(s, inp(legionella, T0 + 60)) is True
    assert s.run_since is None and s.status == "due" and s.not_before == MIDNIGHT
    assert legionella.step(s, inp(legionella, T0 + 120, pv=True)) is None
    assert legionella.step(s, inp(legionella, MIDNIGHT - 60, pv=True)) is None
    assert legionella.step(s, inp(legionella, MIDNIGHT, pv=True)) == "run"


def test_disable_ends_the_run(legionella):
    s = active(legionella)
    legionella.step(s, inp(legionella, T0, pv=True))
    s.enabled = False
    assert legionella.step(s, inp(legionella, T0 + 60, pv=True)) == "end"
    assert s.status == "off" and s.run_since is None and s.failed is False
    assert legionella.step(s, inp(legionella, T0 + 120, pv=True)) is None


def test_load_rejects_garbage_and_roundtrips(legionella):
    default = legionella.LegionellaState()
    for garbage in (None, [], "x", 5, {}):
        assert legionella.load(garbage) == default
    loaded = legionella.load({"settings": {"temp": "x", "days": True, "hold": 999}})
    assert loaded.settings == {"days": 30.0, "temp": 60.0, "hold": 180.0}
    loaded = legionella.load({"settings": {"days": 1, "temp": 20, "hold": -5}})
    assert loaded.settings == {"days": 7.0, "temp": 55.0, "hold": 10.0}
    loaded = legionella.load({
        "enabled": "yes", "failed": 1, "status": "boiling", "settings": [],
        "last_reached": True, "run_since": "now", "peak": float("nan"), "due_since": 10**400,
    })
    assert loaded == default

    s = active(legionella)
    legionella.step(s, inp(legionella, T0, 60.0, pv=True))
    dumped = legionella.dump(s)
    assert legionella.load(dumped) == s
    dumped["settings"]["temp"] = 65.0
    assert s.settings["temp"] == 60.0 and default.settings is not legionella.DEFAULTS


def test_status_values_are_known(legionella):
    assert legionella.LegionellaState().status in legionella.STATUSES
    assert set(legionella.SETTINGS) == set(legionella.DEFAULTS)
    for key, (low, high, _step) in legionella.SETTINGS.items():
        assert low <= legionella.DEFAULTS[key] <= high

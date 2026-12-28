"""Legionella protection of the TWWP in Home Assistant: entities, repair issue and surviving a restart."""
from __future__ import annotations

import json
import re
import time
from datetime import timedelta
from pathlib import Path
from types import MappingProxyType

import pytest
from homeassistant.config_entries import ConfigSubentry
from homeassistant.const import EVENT_HOMEASSISTANT_STOP
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers import issue_registry as ir
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_capture_events
from pytest_homeassistant_custom_component.components.diagnostics import get_diagnostics_for_config_entry

from custom_components.proxon_modbus.const import DOMAIN
from custom_components.proxon_modbus.twwp_legionella import PV_WAIT, STATUSES

DAY = 86400
PKG = Path(__file__).resolve().parents[2] / "custom_components" / "proxon_modbus"
ENTITIES = {
    "twwp_legionella": "switch",
    "twwp_legionella_days": "number",
    "twwp_legionella_temp": "number",
    "twwp_legionella_hold": "number",
    "twwp_legionella_status": "sensor",
    "twwp_legionella_last": "sensor",
    "twwp_legionella_start": "button",
    "twwp_legionella_cancel": "button",
}


class Twwp:
    """The heat pump of the test entry: its controller, entities, stored data and repair issue."""

    def __init__(self, hass, entry, hass_storage) -> None:
        self.hass, self.entry, self.storage = hass, entry, hass_storage
        self.subentry_id = next(iter(entry.subentries))
        self.store_key = f"{DOMAIN}.{entry.entry_id}.twwp_{self.subentry_id}"
        self.issue_id = f"legionella_failed_{entry.entry_id}_{self.subentry_id}"

    def stored(self, control: bool = False, **legionella) -> None:
        """What the controller finds in the storage at the next setup."""
        self.storage[self.store_key] = {
            "version": 1, "minor_version": 1, "key": self.store_key,
            "data": {"control": control, "legionella": {"enabled": True, **legionella}},
        }

    @property
    def saved(self) -> dict:
        return self.storage[self.store_key]["data"]["legionella"]

    @property
    def controller(self):
        return self.entry.runtime_data.twwp_controllers[self.subentry_id]

    @property
    def legionella(self):
        return self.controller.state.legionella

    @property
    def registered(self) -> dict:
        entries = er.async_entries_for_config_entry(er.async_get(self.hass), self.entry.entry_id)
        return {e.translation_key: e for e in entries if (e.translation_key or "").startswith("twwp_legionella")}

    def state(self, key: str):
        return self.hass.states.get(self.registered[key].entity_id)

    async def call(self, key: str, service: str, **data) -> None:
        entity = self.registered[key]
        await self.hass.services.async_call(
            entity.domain, service, {"entity_id": entity.entity_id, **data}, blocking=True
        )

    @property
    def issue(self):
        return ir.async_get(self.hass).async_get_issue(DOMAIN, self.issue_id)


@pytest.fixture
def twwp(hass, entry, hass_storage) -> Twwp:
    data = {"enable_switch": "switch.twwp_enable", "water_temp": "sensor.twwp_water", "outer_temp": "sensor.twwp_outer"}
    hass.config_entries.async_add_subentry(
        entry, ConfigSubentry(data=MappingProxyType(data), subentry_type="twwp", title="Warmwasser", unique_id=None)
    )
    hass.states.async_set("switch.twwp_enable", "off")
    hass.states.async_set("sensor.twwp_water", "50")
    hass.states.async_set("sensor.twwp_outer", "15")
    return Twwp(hass, entry, hass_storage)


async def test_all_entities_exist_and_the_function_is_off(twwp, setup_integration, caplog):
    await setup_integration()

    assert {key: e.domain for key, e in twwp.registered.items()} == ENTITIES
    assert "Error adding entity" not in caplog.text
    prefix = f"{twwp.entry.entry_id}_twwp_{twwp.subentry_id}_"
    for key, registered in twwp.registered.items():
        assert registered.unique_id == prefix + key.removeprefix("twwp_")
        assert registered.config_subentry_id == twwp.subentry_id
        assert registered.entity_category is None  # like the other TWWP settings
    assert twwp.state("twwp_legionella").state == "off"
    assert twwp.state("twwp_legionella_status").state == "off"
    assert twwp.state("twwp_legionella_status").attributes["options"] == list(STATUSES)
    assert twwp.state("twwp_legionella_last").state == "unknown"

    numbers = {
        key: (float(s.state), *(s.attributes[a] for a in ("min", "max", "step", "unit_of_measurement")))
        for key in ENTITIES
        if ENTITIES[key] == "number" and (s := twwp.state(key))
    }
    assert numbers == {
        "twwp_legionella_days": (30, 7, 90, 1, "d"),
        "twwp_legionella_temp": (60, 55, 65, 1, "°C"),
        "twwp_legionella_hold": (60, 10, 180, 10, "min"),
    }


async def test_switch_and_numbers_reach_the_controller(twwp, setup_integration):
    await setup_integration()

    await twwp.call("twwp_legionella", "turn_on")
    assert twwp.legionella.enabled is True
    assert twwp.state("twwp_legionella").state == "on"
    assert twwp.state("twwp_legionella_status").state == "due"

    for key, value in (("days", 45), ("temp", 62), ("hold", 90)):
        await twwp.call(f"twwp_legionella_{key}", "set_value", value=value)
        assert twwp.legionella.settings[key] == value
        assert float(twwp.state(f"twwp_legionella_{key}").state) == value

    await twwp.call("twwp_legionella", "turn_off")
    assert twwp.legionella.enabled is False
    assert twwp.state("twwp_legionella_status").state == "off"


async def test_start_boost_on_the_switch_is_a_clear_error(twwp, setup_integration):
    await setup_integration()
    with pytest.raises(ServiceValidationError) as err:
        await twwp.hass.services.async_call(
            DOMAIN, "start_boost", {"entity_id": twwp.registered["twwp_legionella"].entity_id}, blocking=True
        )
    assert err.value.translation_key == "boost_wrong_switch"


@pytest.mark.parametrize("reason", ["off", "dry_run", "too_cold", "running"])
async def test_start_that_is_not_possible_names_the_reason(twwp, setup_integration, reason):
    twwp.stored(control=reason != "dry_run", enabled=reason != "off", last_reached=time.time() - DAY)
    if reason == "too_cold":
        twwp.hass.states.async_set("sensor.twwp_outer", "-15")
    await setup_integration()
    if reason == "running":
        await twwp.call("twwp_legionella_start", "press")

    with pytest.raises(ServiceValidationError) as err:
        await twwp.call("twwp_legionella_start", "press")

    assert err.value.translation_domain == DOMAIN
    assert err.value.translation_key == f"twwp_legionella_{reason}"
    texts = json.loads((PKG / "strings.json").read_text())["exceptions"]
    assert texts[err.value.translation_key]["message"]


async def test_start_and_cancel_buttons(twwp, setup_integration):
    twwp.stored(control=True, last_reached=time.time() - DAY)
    await setup_integration()
    assert twwp.state("twwp_legionella_status").state == "ready"

    await twwp.call("twwp_legionella_start", "press")
    status = twwp.state("twwp_legionella_status")
    assert status.state == "heating"
    assert dt_util.parse_datetime(status.attributes["run_since"]).timestamp() == pytest.approx(
        twwp.legionella.run_since, abs=1e-3
    )
    assert status.attributes["peak"] == 50.0
    assert status.attributes["retry_at"] is None

    await twwp.call("twwp_legionella_cancel", "press")
    status = twwp.state("twwp_legionella_status")
    assert status.state == "ready"
    assert status.attributes["run_since"] is None
    # midnight in the time zone of Home Assistant, which here is not the one of the computer
    retry = dt_util.as_local(dt_util.parse_datetime(status.attributes["retry_at"]))
    assert (retry.hour, retry.minute) == (0, 0)
    assert retry.date() == dt_util.now().date() + timedelta(days=1)


async def test_status_attributes_and_last_reached(twwp, setup_integration):
    last = float(int(time.time()) - 31 * DAY)
    due = last + 30 * DAY
    hold = time.time() - 120
    twwp.hass.states.async_set("sensor.twwp_water", "61")
    twwp.stored(last_reached=last, due_since=due, hold_since=hold, hold_seen=time.time() - 30)
    await setup_integration()

    assert dt_util.parse_datetime(twwp.state("twwp_legionella_last").state).timestamp() == last
    attributes = twwp.state("twwp_legionella_status").attributes
    assert {"next_due", "latest_start", "run_since", "hold_since", "retry_at", "peak"} <= set(attributes)
    assert dt_util.parse_datetime(attributes["next_due"]).timestamp() == due
    assert dt_util.parse_datetime(attributes["latest_start"]).timestamp() == due + PV_WAIT
    assert dt_util.parse_datetime(attributes["hold_since"]).timestamp() == pytest.approx(hold, abs=1e-3)
    assert attributes["run_since"] is None and attributes["retry_at"] is None and attributes["peak"] is None


async def test_nothing_known_means_no_dates(twwp, setup_integration):
    await setup_integration()
    attributes = twwp.state("twwp_legionella_status").attributes
    for key in ("next_due", "latest_start", "run_since", "hold_since", "retry_at", "peak"):
        assert attributes[key] is None


async def _fail(twwp, peak: float | None) -> None:
    """A real run that ends at its time limit."""
    twwp.controller.state.control = True
    twwp.legionella.run_since = time.time() - 13 * 3600
    twwp.legionella.run_begun = True
    twwp.legionella.peak = peak
    await twwp.controller.async_run()
    assert twwp.legionella.failed is True


@pytest.mark.parametrize("cleared_by", ["success", "switch off", "unload", "remove"])
async def test_issue_follows_a_failed_run(twwp, setup_integration, cleared_by):
    twwp.stored(last_reached=time.time() - DAY)
    await setup_integration()
    assert twwp.issue is None

    await _fail(twwp, peak=56.84)
    issue = twwp.issue
    assert issue.translation_key == "legionella_failed"
    assert issue.translation_placeholders == {"name": "Warmwasser", "peak": "56.8"}
    assert issue.is_fixable is False

    if cleared_by == "success":
        twwp.hass.states.async_set("sensor.twwp_water", "61")
        twwp.legionella.hold_since = time.time() - 3700
        twwp.legionella.hold_seen = time.time() - 60
        await twwp.controller.async_run()
        assert twwp.legionella.failed is False
    elif cleared_by == "switch off":
        await twwp.call("twwp_legionella", "turn_off")
    elif cleared_by == "unload":
        assert await twwp.hass.config_entries.async_unload(twwp.entry.entry_id)
    else:
        assert await twwp.hass.config_entries.async_remove(twwp.entry.entry_id)
    await twwp.hass.async_block_till_done()
    assert twwp.issue is None


async def test_issue_goes_away_with_the_heat_pump(twwp, setup_integration):
    twwp.stored(failed=True, last_reached=time.time() - DAY)
    await setup_integration()
    assert twwp.issue is not None
    twwp.hass.config_entries.async_remove_subentry(twwp.entry, twwp.subentry_id)
    await twwp.hass.async_block_till_done()  # the listener reloads the entry
    assert twwp.issue is None


async def test_issue_without_a_known_peak(twwp, setup_integration):
    twwp.hass.states.async_set("sensor.twwp_water", "unavailable")
    twwp.stored(last_reached=time.time() - DAY)
    await setup_integration()
    await _fail(twwp, peak=None)
    assert twwp.issue.translation_key == "legionella_failed_no_peak"
    assert twwp.issue.translation_placeholders == {"name": "Warmwasser"}


async def test_issue_is_right_after_a_restart(twwp, setup_integration):
    twwp.stored(failed=True, failed_peak=57.0, last_reached=time.time() - DAY)
    await setup_integration()
    assert twwp.issue.translation_placeholders["peak"] == "57.0"


async def test_issue_and_status_name_the_peak_of_the_failed_run(twwp, setup_integration):
    """Not that of a retry, which here goes on over a restart and is then cancelled."""
    now = time.time()
    twwp.stored(control=True, failed=True, failed_peak=57.0, run_since=now - 600, run_begun=True, peak=51.0,
                last_reached=now - 40 * DAY)
    await setup_integration()
    assert twwp.issue.translation_placeholders["peak"] == "57.0"
    assert twwp.state("twwp_legionella_status").state == "heating"
    assert twwp.state("twwp_legionella_status").attributes["peak"] == 51.0

    await twwp.call("twwp_legionella_cancel", "press")
    assert twwp.issue.translation_placeholders["peak"] == "57.0"
    assert twwp.state("twwp_legionella_status").state == "failed"
    assert twwp.state("twwp_legionella_status").attributes["peak"] == 57.0


async def test_issue_from_an_old_store_names_no_temperature(twwp, setup_integration):
    twwp.stored(failed=True, peak=51.0, last_reached=time.time() - DAY)  # the peak may be that of a later retry
    await setup_integration()
    assert twwp.issue.translation_key == "legionella_failed_no_peak"


async def test_run_since_is_empty_until_the_run_has_begun(twwp, setup_integration):
    now = time.time()
    twwp.stored(control=True, last_reached=now - DAY, run_since=now - 60, run_begun=False)
    twwp.storage[twwp.store_key]["data"].update(switch_state="off", switch_since=now - 60)  # the minimum pause
    await setup_integration()
    assert twwp.controller.state.reason == "locked" and twwp.legionella.run_since is not None
    status = twwp.state("twwp_legionella_status")
    assert status.state == "heating" and status.attributes["run_since"] is None

    twwp.controller.state.switch_since = now - DAY
    await twwp.controller.async_run()
    status = twwp.state("twwp_legionella_status")
    assert dt_util.parse_datetime(status.attributes["run_since"]).timestamp() == pytest.approx(
        twwp.legionella.run_since, abs=1e-3
    )


async def test_left_over_issue_is_removed_at_setup(twwp, setup_integration):
    ir.async_create_issue(
        twwp.hass, DOMAIN, twwp.issue_id, is_fixable=False, severity=ir.IssueSeverity.WARNING,
        translation_key="legionella_failed",
    )
    twwp.stored(last_reached=time.time() - DAY)
    await setup_integration()
    assert twwp.issue is None


async def test_issue_is_not_written_again_on_every_pass_nor_by_the_retry(twwp, setup_integration):
    twwp.stored(last_reached=time.time() - DAY)
    await setup_integration()
    await _fail(twwp, peak=56.8)
    changes = async_capture_events(twwp.hass, ir.EVENT_REPAIRS_ISSUE_REGISTRY_UPDATED)
    await twwp.controller.async_run()

    twwp.legionella.run_since = time.time()  # the next day's retry: its own peak starts low and rises
    for water in ("40", "45", "50"):
        twwp.legionella.peak = None
        twwp.hass.states.async_set("sensor.twwp_water", water)
        await twwp.controller.async_run()
    await twwp.hass.async_block_till_done()
    assert changes == []
    assert twwp.issue.translation_placeholders["peak"] == "56.8"

    await _fail(twwp, peak=58.0)  # the retry failed as well: now its peak counts
    await twwp.hass.async_block_till_done()
    assert twwp.issue.translation_placeholders["peak"] == "58.0"
    assert len(changes) == 1


@pytest.mark.parametrize("how", ["unload", "stop"])
async def test_hold_time_is_saved_when_it_ends(twwp, setup_integration, how):
    now = time.time()
    twwp.hass.states.async_set("sensor.twwp_water", "61")
    twwp.stored(last_reached=now - DAY, hold_since=now - 600, hold_seen=now - 200)
    await setup_integration()
    await twwp.controller.async_run()  # the first pass after a start always writes, later ones do not
    seen = twwp.legionella.hold_seen
    assert seen >= now
    assert twwp.saved["hold_seen"] != seen  # not worth a write on its own

    if how == "unload":
        assert await twwp.hass.config_entries.async_unload(twwp.entry.entry_id)
    else:
        twwp.hass.bus.async_fire(EVENT_HOMEASSISTANT_STOP)
    await twwp.hass.async_block_till_done()
    assert twwp.saved["hold_seen"] == seen
    assert twwp.saved["hold_since"] == pytest.approx(now - 600)


async def test_hold_time_goes_on_after_a_reload(twwp, setup_integration):
    now = time.time()
    twwp.hass.states.async_set("sensor.twwp_water", "61")
    twwp.stored(last_reached=now - DAY, hold_since=now - 600, hold_seen=now - 200)
    await setup_integration()
    assert await twwp.hass.config_entries.async_reload(twwp.entry.entry_id)
    await twwp.hass.async_block_till_done()
    assert twwp.legionella.hold_since == pytest.approx(now - 600)


async def test_unload_removes_the_stop_listener(twwp, setup_integration):
    def listeners() -> int:
        return twwp.hass.bus.async_listeners().get(EVENT_HOMEASSISTANT_STOP, 0)

    await setup_integration()
    before = listeners()
    for _ in range(2):
        assert await twwp.hass.config_entries.async_reload(twwp.entry.entry_id)
        await twwp.hass.async_block_till_done()
    assert listeners() == before
    assert await twwp.hass.config_entries.async_unload(twwp.entry.entry_id)
    assert listeners() == before - 1


async def test_diagnostics_contain_the_state(twwp, hass_client, setup_integration):
    twwp.stored(last_reached=1_000_000.0, failed=True)
    entry = await setup_integration()
    result = await get_diagnostics_for_config_entry(twwp.hass, hass_client, entry)
    data = result["twwp"][twwp.subentry_id]["legionella"]
    assert data["enabled"] is True and data["failed"] is True
    assert data["last_reached"] == 1_000_000.0
    assert data["settings"] == {"days": 30.0, "temp": 60.0, "hold": 60.0}


@pytest.mark.parametrize("file", ["strings.json", "translations/en.json", "translations/de.json"])
def test_texts_are_complete(file):
    texts = json.loads((PKG / file).read_text())
    for key, platform in ENTITIES.items():
        assert texts["entity"][platform][key]["name"]
    assert set(texts["entity"]["sensor"]["twwp_legionella_status"]["state"]) == set(STATUSES)
    assert "{peak}" in texts["issues"]["legionella_failed"]["description"]
    assert "{peak}" not in texts["issues"]["legionella_failed_no_peak"]["description"]
    for key in ("legionella_failed", "legionella_failed_no_peak"):  # without the control nothing starts by itself
        assert re.search("With the control active, the next|Bei aktiver Regelung startet", texts["issues"][key]["description"])
    for key, text in texts["exceptions"].items():
        if key.startswith("twwp_legionella_"):
            assert text["message"].endswith("."), key

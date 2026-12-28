"""Setting the integration up and taking it down again: devices, entities, panel, served frontend files, storage."""
from __future__ import annotations

import json
import re
from types import MappingProxyType
from pathlib import Path

from homeassistant.components import frontend
from homeassistant.config_entries import ConfigEntryState, ConfigSubentry
from homeassistant.const import CONF_HOST, CONF_PORT
from homeassistant.helpers import device_registry as dr, entity_registry as er
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.proxon_modbus import const
from custom_components.proxon_modbus.const import CONF_CO2_NAMES, CONF_NUM_CO2_SENSORS, CONF_NUM_ROOMS, CONF_ROOM_NAMES, DOMAIN

VERSION = json.loads((Path(__file__).resolve().parents[2] / "custom_components" / "proxon_modbus" / "manifest.json").read_text())["version"]


async def test_setup_creates_devices_and_entities(hass, setup_integration):
    entry = await setup_integration()
    assert entry.state is ConfigEntryState.LOADED

    devices = dr.async_entries_for_config_entry(dr.async_get(hass), entry.entry_id)
    assert {d.name for d in devices} == {"Proxon FWT", "Wohnen", "Schlafen"}
    central = next(d for d in devices if d.name == "Proxon FWT")
    assert {d.via_device_id for d in devices if d is not central} == {central.id}
    assert entry.runtime_data.central_device_id == central.id
    entities = er.async_entries_for_config_entry(er.async_get(hass), entry.entry_id)
    assert len(entities) > 40
    assert hass.states.get("climate.wohnen").attributes["current_temperature"] == 21.5
    assert hass.states.get("sensor.proxon_fwt_supply_air_temperature").state == "19.4"


async def test_panel_and_card_module_are_registered(hass, setup_integration):
    await setup_integration()
    # the path carries the version and a hash of the frontend files, so changed files are never served from the browser cache
    assert re.fullmatch(rf"/{DOMAIN}/{re.escape(VERSION)}-[0-9a-f]{{8}}/proxon-fwt-card\.js", hass.data[DOMAIN]["module_url"])
    assert "proxon-fwt" in hass.data[frontend.DATA_PANELS]
    assert hass.data[frontend.DATA_EXTRA_MODULE_URL].urls  # the card module is loaded in the frontend


async def test_frontend_files_are_served_under_the_versioned_path(hass, hass_client, setup_integration):
    await setup_integration()
    client = await hass_client()
    base = hass.data[DOMAIN]["module_url"].rsplit("/", 1)[0]
    for path in (
        f"{base}/proxon-fwt-card.js",
        f"{base}/lib/base.js",
        f"{base}/lib/panel.js",
        f"{base}/lib/text.js",
        f"/{DOMAIN}/proxon-fwt-card.js",  # legacy manual resource
        f"/{DOMAIN}/lib/base.js",
    ):
        resp = await client.get(path)
        assert resp.status == 200, path
        assert "javascript" in resp.headers["Content-Type"], path
    assert (await client.get(f"{base}/lib/does-not-exist.js")).status == 404


async def test_websocket_settings(hass, hass_ws_client, setup_integration):
    entry = await setup_integration()
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": f"{DOMAIN}/settings"})
    result = (await ws.receive_json())["result"]
    assert len(result) == 1
    central = dr.async_get(hass).async_get_device_by_identifier((DOMAIN, entry.entry_id), entry.entry_id)
    assert result[0]["device_id"] == central.id
    assert result[0]["outdoor_side"] == "left"
    assert result[0]["version"] == VERSION
    assert result[0]["entry_id"] == entry.entry_id
    assert result[0]["info"] == {
        "connection": "tcp",
        "scan_interval": 30,
        "boost_minutes": 30,
        "num_rooms": 2,
        "num_co2_sensors": 1,
        "num_rf_sensors": 1,
        "cooling_available": True,
    }
    # the command is open to every user: neither the gateway's address nor its port leave the server
    # the random 32 hex device ids are left out: their digits can contain the port
    sent = re.sub(r"\b[0-9a-f]{32}\b", "", json.dumps(result))
    for secret in (entry.data[CONF_HOST], str(entry.data[CONF_PORT]), f'"{CONF_HOST}"', f'"{CONF_PORT}"'):
        assert secret not in sent, secret


async def test_reload_keeps_the_panel_and_saves_the_statistics(hass, setup_integration, hass_storage):
    entry = await setup_integration()
    assert await hass.config_entries.async_unload(entry.entry_id)
    assert entry.state is ConfigEntryState.NOT_LOADED
    assert f"{DOMAIN}.{entry.entry_id}.stats" in hass_storage
    assert "proxon-fwt" in hass.data[frontend.DATA_PANELS]  # not removed on unload


async def test_removing_the_entry_removes_panel_and_storage(hass, setup_integration, hass_storage):
    entry = await setup_integration()
    await hass.config_entries.async_unload(entry.entry_id)
    assert f"{DOMAIN}.{entry.entry_id}.stats" in hass_storage
    await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    assert f"{DOMAIN}.{entry.entry_id}.stats" not in hass_storage
    assert "proxon-fwt" not in hass.data[frontend.DATA_PANELS]


async def test_removing_the_entry_removes_its_repair_issues(hass, setup_integration):
    from homeassistant.helpers import issue_registry as ir  # noqa: PLC0415

    entry = await setup_integration()
    await hass.config_entries.async_unload(entry.entry_id)
    for key in ("connection_lost", "write_failing", "filter_due"):
        ir.async_create_issue(
            hass, DOMAIN, f"{key}_{entry.entry_id}", is_fixable=False,
            severity=ir.IssueSeverity.WARNING, translation_key=key, translation_placeholders={"name": entry.title},
        )
    registry = ir.async_get(hass)
    assert registry.async_get_issue(DOMAIN, f"filter_due_{entry.entry_id}") is not None
    await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    for key in ("connection_lost", "write_failing", "filter_due"):
        assert registry.async_get_issue(DOMAIN, f"{key}_{entry.entry_id}") is None


async def test_unload_saves_the_boost_state_right_away(hass, setup_integration, hass_storage):
    entry = await setup_integration()
    await hass.config_entries.async_unload(entry.entry_id)
    assert f"{DOMAIN}.{entry.entry_id}.boost" in hass_storage


async def test_unreachable_device_retries_the_setup(hass, entry, unit):
    unit.fail = True
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.SETUP_RETRY


async def test_dropped_sensors_are_removed_from_the_registry(hass, entry, setup_integration):
    hass.config_entries.async_update_entry(
        entry, options={**entry.options, CONF_NUM_CO2_SENSORS: 2, CONF_CO2_NAMES: ["CO2 A", "CO2 B"]}
    )
    await setup_integration()
    registry = er.async_get(hass)

    def co2_ids() -> set[str]:
        return {e.unique_id for e in er.async_entries_for_config_entry(registry, entry.entry_id) if "co2" in e.unique_id}

    assert len(co2_ids()) == 2

    hass.config_entries.async_update_entry(
        entry, options={**entry.options, CONF_NUM_CO2_SENSORS: 1, CONF_CO2_NAMES: ["CO2 A"]}
    )
    await hass.async_block_till_done()  # the options listener reloads the entry
    assert len(co2_ids()) == 1


async def test_reducing_the_rooms_removes_only_the_dropped_room_device(hass, entry, setup_integration, caplog):
    hass.config_entries.async_add_subentry(
        entry,
        ConfigSubentry(
            data=MappingProxyType(
                {"enable_switch": "switch.twwp_enable", "water_temp": "sensor.twwp_water", "outer_temp": "sensor.twwp_outer"}
            ),
            subentry_type="twwp",
            title="Warmwasser",
            unique_id=None,
        ),
    )
    await setup_integration()
    registry = dr.async_get(hass)
    other_entry = MockConfigEntry(domain="other")
    other_entry.add_to_hass(hass)
    foreign = registry.async_get_or_create(config_entry_id=other_entry.entry_id, identifiers={("other", "x")})

    def device_ids():
        return {d.name: d.id for d in dr.async_entries_for_config_entry(registry, entry.entry_id)}

    before = device_ids()
    assert set(before) == {"Proxon FWT", "Wohnen", "Schlafen", "Warmwasser"}

    hass.config_entries.async_update_entry(
        entry, options={**entry.options, CONF_NUM_ROOMS: 1, CONF_ROOM_NAMES: ["Wohnen"]}
    )
    await hass.async_block_till_done()  # the options listener reloads the entry

    dropped = before.pop("Schlafen")
    assert device_ids() == before  # the others keep their device id
    assert registry.async_get(dropped) is None
    assert registry.async_get(foreign.id) is not None
    assert "remove_config_entry_id" not in caplog.text  # the deprecated parameter


async def test_twwp_device_hangs_below_the_central_device(hass, entry, setup_integration, caplog):
    entry_data = {
        "enable_switch": "switch.twwp_enable",
        "water_temp": "sensor.twwp_water",
        "outer_temp": "sensor.twwp_outer",
    }
    hass.config_entries.async_add_subentry(
        entry, ConfigSubentry(data=MappingProxyType(entry_data), subentry_type="twwp", title="Warmwasser", unique_id=None)
    )
    await setup_integration()

    twwp_devices = [
        d for d in dr.async_entries_for_config_entry(dr.async_get(hass), entry.entry_id) if d.name == "Warmwasser"
    ]
    assert len(twwp_devices) == 1
    assert twwp_devices[0].via_device_id == entry.runtime_data.central_device_id
    assert "via_device" not in caplog.text  # the deprecated parameter

    # the water heater entity itself must come up on every supported HA version
    assert "Error adding entity" not in caplog.text
    heaters = [
        e for e in er.async_entries_for_config_entry(er.async_get(hass), entry.entry_id) if e.domain == "water_heater"
    ]
    assert len(heaters) == 1
    state = hass.states.get(heaters[0].entity_id)
    assert state is not None and state.state != "unavailable"


async def test_derived_defrost_and_preheat_sensors(hass, unit, setup_integration):
    unit.regs.update({
        const.REG_BYPASS_STATE: 1, const.REG_COMPRESSOR_SPEED: 4900,
        const.REG_TEMP_POST_PREHEAT: 190, const.REG_FAN_SPEED_SUPPLY: 1800,  # fresh air is 4.1
    })
    await setup_integration()
    assert hass.states.get("binary_sensor.proxon_fwt_defrost").state == "on"
    assert hass.states.get("binary_sensor.proxon_fwt_preheating_active").state == "on"

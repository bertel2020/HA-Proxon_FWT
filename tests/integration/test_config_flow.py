"""Config flow (TCP), reconfigure and options flow."""
from __future__ import annotations

from contextlib import asynccontextmanager
from unittest.mock import patch

from homeassistant import config_entries
from homeassistant.data_entry_flow import FlowResultType

from custom_components.proxon_modbus import const

TCP = {"name": "Proxon FWT", "host": "192.0.2.20", "port": 502, "unit_id": 10}


def patch_temporary_unit(unit):
    @asynccontextmanager
    async def fake(hass, params, unit_id):
        yield unit

    return patch("custom_components.proxon_modbus.config_flow.async_get_temporary_unit", fake)


def names_input(result, *room_names):
    """Submit the names form with these room names (an empty name would mean "room not installed")."""
    values = {f"room_{i}": name for i, name in enumerate(room_names, 1)}
    values.update({f"room_{i}_sensors": {} for i in range(1, len(room_names) + 1)})
    return result["data_schema"](values)


async def run_to_names(hass, unit):
    result = await hass.config_entries.flow.async_init(const.DOMAIN, context={"source": config_entries.SOURCE_USER})
    assert result["type"] is FlowResultType.MENU
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"next_step_id": "tcp"})
    with patch_temporary_unit(unit):
        result = await hass.config_entries.flow.async_configure(result["flow_id"], TCP)
    assert result["step_id"] == "rooms"
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"],
        {const.CONF_NUM_ROOMS: 3, const.CONF_NUM_CO2_SENSORS: 1, const.CONF_NUM_RF_SENSORS: 0,
         const.CONF_SCAN_INTERVAL: 30, const.CONF_COOLING_AVAILABLE: True, const.CONF_OUTDOOR_SIDE: "left"},
    )
    assert result["step_id"] == "names"
    return result


async def test_user_flow_creates_the_entry(hass, unit):
    result = await run_to_names(hass, unit)
    result = await hass.config_entries.flow.async_configure(result["flow_id"], names_input(result, "Wohnen", "Gast", "Schlafen"))
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["title"] == "Proxon FWT"
    assert result["data"] == {const.CONF_CONNECTION_TYPE: "tcp", "name": "Proxon FWT", "host": "192.0.2.20",
                              "port": 502, "unit_id": 10}
    assert result["options"][const.CONF_NUM_ROOMS] == 3
    assert result["options"][const.CONF_ROOM_NAMES] == ["Wohnen", "Gast", "Schlafen"]
    await hass.async_block_till_done()
    entry = hass.config_entries.async_entries(const.DOMAIN)[0]
    assert entry.state is config_entries.ConfigEntryState.LOADED
    assert len(hass.states.async_entity_ids("climate")) == 3


async def test_serial_flow_creates_the_entry(hass, unit):
    result = await hass.config_entries.flow.async_init(const.DOMAIN, context={"source": config_entries.SOURCE_USER})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"next_step_id": "serial"})
    assert result["step_id"] == "serial"
    user_input = result["data_schema"]({"serial_port": "/dev/ttyUSB7"})
    with patch_temporary_unit(unit):
        result = await hass.config_entries.flow.async_configure(result["flow_id"], user_input)
    assert result["step_id"] == "rooms"
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"],
        {const.CONF_NUM_ROOMS: 1, const.CONF_NUM_CO2_SENSORS: 0, const.CONF_NUM_RF_SENSORS: 0,
         const.CONF_SCAN_INTERVAL: 30, const.CONF_COOLING_AVAILABLE: False, const.CONF_OUTDOOR_SIDE: "left"},
    )
    result = await hass.config_entries.flow.async_configure(result["flow_id"], names_input(result, "Wohnen"))
    assert result["type"] is FlowResultType.CREATE_ENTRY
    data = result["data"]
    assert data[const.CONF_CONNECTION_TYPE] == "serial"
    assert data["serial_port"] == "/dev/ttyUSB7"
    assert (data["baudrate"], data["bytesize"], data["stopbits"], data["unit_id"]) == (9600, 8, 1, 10)
    assert data["parity"] == "E"


async def test_unreachable_gateway_shows_an_error(hass, unit):
    result = await hass.config_entries.flow.async_init(const.DOMAIN, context={"source": config_entries.SOURCE_USER})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"next_step_id": "tcp"})
    unit.fail = True
    with patch_temporary_unit(unit):
        result = await hass.config_entries.flow.async_configure(result["flow_id"], TCP)
    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"base": "cannot_connect"}


async def test_the_same_gateway_cannot_be_added_twice(hass, entry, unit, setup_integration):
    await setup_integration()
    hass.config_entries.async_update_entry(entry, unique_id="tcp_192.0.2.20_502_10")
    result = await hass.config_entries.flow.async_init(const.DOMAIN, context={"source": config_entries.SOURCE_USER})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"next_step_id": "tcp"})
    with patch_temporary_unit(unit):
        result = await hass.config_entries.flow.async_configure(result["flow_id"], TCP)
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "already_configured"


async def reconfigure_host(hass, entry, unit, host):
    """Run the reconfigure flow with a new name and host; returns the result and the number of reloads."""
    result = await entry.start_reconfigure_flow(hass)
    assert result["type"] is FlowResultType.MENU
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"next_step_id": "tcp"})
    with (
        patch_temporary_unit(unit),
        patch.object(hass.config_entries, "async_reload", wraps=hass.config_entries.async_reload) as reload,
    ):
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {**TCP, "name": "Lüftung", "host": host}
        )
        await hass.async_block_till_done()
    return result, reload.call_count


async def test_reconfigure_updates_host_and_title(hass, entry, unit, setup_integration, caplog):
    await setup_integration()
    result, reloads = await reconfigure_host(hass, entry, unit, "192.0.2.99")
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "reconfigure_successful"
    assert entry.data["host"] == "192.0.2.99"
    assert entry.title == "Lüftung"
    assert entry.state is config_entries.ConfigEntryState.LOADED
    assert reloads == 1  # by the update listener alone
    assert "has an update listener" not in caplog.text


async def test_reconfigure_with_the_same_values_still_reconnects(hass, entry, unit, setup_integration, caplog):
    await setup_integration()
    await reconfigure_host(hass, entry, unit, "192.0.2.99")
    result, reloads = await reconfigure_host(hass, entry, unit, "192.0.2.99")
    assert result["reason"] == "reconfigure_successful"
    assert reloads == 1
    assert entry.state is config_entries.ConfigEntryState.LOADED
    assert "has an update listener" not in caplog.text


async def test_reconfigure_reloads_an_entry_that_could_not_connect(hass, entry, unit):
    """No update listener yet: the new address must still be used at once, not at the next retry."""
    unit.fail = True
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is config_entries.ConfigEntryState.SETUP_RETRY

    unit.fail = False
    result, reloads = await reconfigure_host(hass, entry, unit, "192.0.2.99")
    assert result["reason"] == "reconfigure_successful"
    assert reloads == 1
    assert entry.state is config_entries.ConfigEntryState.LOADED


async def test_options_flow_changes_room_count_and_reloads(hass, entry, unit, setup_integration):
    await setup_integration()
    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert result["step_id"] == "init"
    values = result["data_schema"]({})
    values[const.CONF_NUM_ROOMS] = 1
    result = await hass.config_entries.options.async_configure(result["flow_id"], values)
    assert result["step_id"] == "names"
    result = await hass.config_entries.options.async_configure(result["flow_id"], names_input(result, "Wohnen"))
    assert result["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    assert entry.options[const.CONF_NUM_ROOMS] == 1
    assert hass.states.async_entity_ids("climate") == ["climate.wohnen"]  # the dropped room is gone, not unavailable


async def test_options_flow_stores_the_energy_meter(hass, entry, unit, setup_integration):
    await setup_integration()
    hass.states.async_set("sensor.zaehler", "12", {"device_class": "energy", "unit_of_measurement": "kWh"})
    result = await hass.config_entries.options.async_init(entry.entry_id)
    values = result["data_schema"]({})
    values[const.CONF_ENERGY_ENTITY] = "sensor.zaehler"
    result = await hass.config_entries.options.async_configure(result["flow_id"], values)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], names_input(result, *entry.options[const.CONF_ROOM_NAMES])
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert entry.options[const.CONF_ENERGY_ENTITY] == "sensor.zaehler"


TWWP = {
    "name": "Warmwasser", "enable_switch": "switch.a", "enable_pv_switch": "switch.b", "water_temp": "sensor.w",
    "outer_temp": "sensor.o", "pv_power": "sensor.p", "pv_power_avg": "sensor.pa",
    "pv_threshold": 1500, "frost_below": 2, "pv_min_outer": 5, "night_below": 500, "day_above": 950,
    "min_on_minutes": 10, "min_off_minutes": 10,
}


async def start_twwp_flow(hass, entry):
    result = await hass.config_entries.subentries.async_init((entry.entry_id, "twwp"), context={"source": "user"})
    assert result["type"] is FlowResultType.FORM
    return result


async def test_twwp_form_rejects_the_same_switch_twice(hass, entry):
    entry.add_to_hass(hass)
    result = await start_twwp_flow(hass, entry)
    result = await hass.config_entries.subentries.async_configure(
        result["flow_id"], {**TWWP, "enable_pv_switch": "switch.a"}
    )
    assert result["type"] is FlowResultType.FORM and result["errors"] == {"enable_pv_switch": "same_enable_switch"}


async def test_twwp_form_rejects_night_above_day(hass, entry):
    entry.add_to_hass(hass)
    result = await start_twwp_flow(hass, entry)
    result = await hass.config_entries.subentries.async_configure(
        result["flow_id"], {**TWWP, "night_below": 1000, "day_above": 900}
    )
    assert result["type"] is FlowResultType.FORM and result["errors"] == {"night_below": "night_above_day"}


async def test_twwp_form_accepts_a_consistent_setup(hass, entry):
    entry.add_to_hass(hass)
    result = await start_twwp_flow(hass, entry)
    result = await hass.config_entries.subentries.async_configure(result["flow_id"], TWWP)
    assert result["type"] is FlowResultType.CREATE_ENTRY and result["title"] == "Warmwasser"


async def test_tcp_host_is_stored_without_surrounding_blanks(hass, unit):
    result = await hass.config_entries.flow.async_init(const.DOMAIN, context={"source": config_entries.SOURCE_USER})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"next_step_id": "tcp"})
    with patch_temporary_unit(unit):
        result = await hass.config_entries.flow.async_configure(result["flow_id"], {**TCP, "host": " 192.0.2.20 "})
    assert result["step_id"] == "rooms"
    flow = hass.config_entries.flow._progress[result["flow_id"]]
    assert flow._data["host"] == "192.0.2.20"

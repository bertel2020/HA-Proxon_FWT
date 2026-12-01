"""Writing to the unit through the entities and services, against the fake register map."""
from __future__ import annotations

from datetime import timedelta
from types import MappingProxyType

import pytest
from homeassistant.components.climate import ClimateEntityFeature
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.config_entries import ConfigSubentry
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_fire_time_changed

from custom_components.proxon_modbus import const

PTC_WRITE = const.REG_PTC_ENABLE_WRITE


async def call(hass, domain, service, data, blocking=True):
    await hass.services.async_call(domain, service, data, blocking=blocking)
    await hass.async_block_till_done()


async def test_climate_writes_the_setpoint_of_its_room(hass, setup_integration, unit):
    await setup_integration()
    await call(hass, "climate", "set_temperature", {"entity_id": "climate.wohnen", "temperature": 23})
    await call(hass, "climate", "set_temperature", {"entity_id": "climate.schlafen", "temperature": 20})
    assert (const.REG_ROOM_SETPOINT_WRITE_BASE, 23) in unit.writes
    assert (const.REG_ROOM_SETPOINT_WRITE_BASE + 1, 20) in unit.writes


async def test_ptc_switches_keep_each_others_bits(hass, setup_integration, unit):
    await setup_integration()
    await call(hass, "switch", "turn_on", {"entity_id": "switch.wohnen_ptc_element_enabled"})
    await call(hass, "switch", "turn_on", {"entity_id": "switch.schlafen_ptc_element_enabled"})
    assert [v for a, v in unit.writes if a == PTC_WRITE] == [0b01, 0b11]
    assert hass.states.get("switch.wohnen_ptc_element_enabled").state == "on"
    await call(hass, "switch", "turn_off", {"entity_id": "switch.wohnen_ptc_element_enabled"})
    assert unit.writes[-1] == (PTC_WRITE, 0b10)


async def test_selects_write_their_registers(hass, setup_integration, unit):
    await setup_integration()
    await call(hass, "select", "select_option", {"entity_id": "select.proxon_fwt_fan_stage", "option": "stage_3"})
    assert unit.writes[-1] == (const.REG_FAN_STAGE_WRITE, 3)
    assert hass.states.get("select.proxon_fwt_fan_stage").state == "stage_3"


async def test_capability_flags_refuse_unselectable_options(hass, setup_integration, unit):
    unit.regs[const.REG_CAPABILITY_FLAGS] = 0xFFFF & ~(1 << 5)  # fan stage 4 not selectable
    await setup_integration()
    with pytest.raises(ServiceValidationError):
        await call(hass, "select", "select_option", {"entity_id": "select.proxon_fwt_fan_stage", "option": "stage_4"})
    assert not [w for w in unit.writes if w[0] == const.REG_FAN_STAGE_WRITE]


async def test_failed_write_raises_and_is_reported(hass, setup_integration, unit):
    entry = await setup_integration()
    unit.fail = True
    with pytest.raises(HomeAssistantError):
        await call(hass, "select", "select_option", {"entity_id": "select.proxon_fwt_fan_stage", "option": "stage_3"})
    assert entry.runtime_data.last_write_error is not None


async def test_boost_with_intensive_ventilation(hass, setup_integration, unit):
    await setup_integration()
    boost = "switch.proxon_fwt_boost_ventilation"
    await call(hass, "proxon_modbus", "start_boost", {"entity_id": boost, "minutes": 10})
    assert hass.states.get(boost).state == "on"
    assert unit.writes == [(const.REG_FAN_INTENSIVE_WRITE, 1)]
    await call(hass, "switch", "turn_off", {"entity_id": boost})
    assert hass.states.get(boost).state == "off"
    assert unit.writes[-1] == (const.REG_FAN_INTENSIVE_WRITE, 0)


async def test_boost_with_stage_returns_the_previous_stage_and_automatic(hass, setup_integration, unit):
    unit.regs[const.REG_CAPABILITY_FLAGS] = 0xFFFF & ~(1 << 7)  # no intensive ventilation: boost via fan stage 4
    unit.regs[const.REG_OPERATING_MODE_READ] = 1  # eco
    await setup_integration()
    boost = "switch.proxon_fwt_boost_ventilation"
    await call(hass, "proxon_modbus", "start_boost", {"entity_id": boost, "minutes": 10})
    assert unit.writes == [(const.REG_FAN_AUTO_WRITE, 0), (const.REG_FAN_STAGE_WRITE, 4)]
    await call(hass, "switch", "turn_off", {"entity_id": boost})
    assert unit.writes[-2:] == [(const.REG_FAN_STAGE_WRITE, 2), (const.REG_FAN_AUTO_WRITE, 1)]
    assert hass.states.get(boost).state == "off"


async def test_start_boost_on_another_switch_is_a_clear_error(hass, setup_integration):
    await setup_integration()
    with pytest.raises(ServiceValidationError, match="boost"):
        await call(hass, "proxon_modbus", "start_boost", {"entity_id": "switch.proxon_fwt_cooling_enabled"})


async def test_start_boost_on_the_twwp_switch_is_a_clear_error(hass, entry, setup_integration):
    data = {"enable_switch": "switch.twwp_enable", "water_temp": "sensor.twwp_water", "outer_temp": "sensor.twwp_outer"}
    hass.config_entries.async_add_subentry(
        entry, ConfigSubentry(data=MappingProxyType(data), subentry_type="twwp", title="Warmwasser", unique_id=None)
    )
    await setup_integration()
    control = next(
        e.entity_id for e in er.async_entries_for_config_entry(er.async_get(hass), entry.entry_id)
        if e.domain == "switch" and e.unique_id.endswith("_twwp_" + next(iter(entry.subentries)) + "_control")
    )
    with pytest.raises(ServiceValidationError, match="boost"):
        await call(hass, "proxon_modbus", "start_boost", {"entity_id": control})


async def test_climate_mode_is_the_ptc_enable_of_its_room(hass, setup_integration, unit):
    entry = await setup_integration()
    state = hass.states.get("climate.wohnen")
    assert state.state == "off"
    assert state.attributes["hvac_modes"] == ["off", "heat"]
    await call(hass, "climate", "set_hvac_mode", {"entity_id": "climate.wohnen", "hvac_mode": "heat"})
    assert unit.writes[-1] == (PTC_WRITE, 0b01)
    assert hass.states.get("climate.wohnen").state == "heat"
    assert hass.states.get("climate.schlafen").state == "off"  # other rooms keep their own bit
    await call(hass, "climate", "set_hvac_mode", {"entity_id": "climate.wohnen", "hvac_mode": "off"})
    assert unit.writes[-1] == (PTC_WRITE, 0)
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=const.REFRESH_COOLDOWN + 1))  # the trailing refresh
    await hass.async_block_till_done()
    assert hass.states.get("climate.wohnen").state == "off"


async def test_climate_turn_on_and_off_switch_the_ptc_enable(hass, setup_integration, unit):
    await setup_integration()
    wanted = ClimateEntityFeature.TURN_ON | ClimateEntityFeature.TURN_OFF
    assert hass.states.get("climate.wohnen").attributes["supported_features"] & wanted == wanted
    await call(hass, "climate", "turn_on", {"entity_id": "climate.wohnen"})
    assert unit.writes[-1] == (PTC_WRITE, 0b01)
    await call(hass, "climate", "turn_off", {"entity_id": "climate.wohnen"})
    assert unit.writes[-1] == (PTC_WRITE, 0)


@pytest.mark.parametrize(
    ("enabled", "running", "action"),
    [(0b01, 0b01, "heating"), (0b01, 0, "idle"), (0, 0b01, "off"), (0, 0, "off")],
)
async def test_climate_action_follows_the_ptc_element(hass, setup_integration, unit, enabled, running, action):
    unit.regs[const.REG_PTC_ENABLE_READ] = enabled
    unit.regs[const.REG_PTC_STATE] = running
    await setup_integration()
    assert hass.states.get("climate.wohnen").attributes["hvac_action"] == action


async def test_preferred_fan_stage_is_set_without_touching_the_unit(hass, setup_integration, unit):
    entry = await setup_integration()
    entity = "select.proxon_fwt_preferred_fan_stage"
    assert hass.states.get(entity).state == "unknown"  # nothing learned yet
    await call(hass, "select", "select_option", {"entity_id": entity, "option": "stage_3"})
    assert hass.states.get(entity).state == "stage_3"
    assert entry.runtime_data.fan_tracker.preferred == 3
    assert not unit.writes


async def test_preferred_fan_stage_off_is_shown_not_unknown(hass, setup_integration):
    entry = await setup_integration()
    entity = "select.proxon_fwt_preferred_fan_stage"
    assert "off" in hass.states.get(entity).attributes["options"]
    entry.runtime_data.fan_tracker.preferred = 0  # the tracker learned "fan off"
    entry.runtime_data.async_update_listeners()
    await hass.async_block_till_done()
    assert hass.states.get(entity).state == "off"

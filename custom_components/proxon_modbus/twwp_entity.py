"""Entities of the hot water heat pump (TWWP): one device per TWWP subentry.

The device hangs below the central FWT device. The entities only mirror the
state of the `TwwpController` (water heater, targets, program, PV status and
diagnostics); the decisions are made in `twwp_controller.py`.
"""
from __future__ import annotations

from collections.abc import Iterator

from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity
from homeassistant.components.number import NumberDeviceClass, NumberEntity, NumberMode
from homeassistant.components.sensor import SensorDeviceClass, SensorEntity
from homeassistant.components.switch import SwitchEntity
from homeassistant.components.water_heater import WaterHeaterEntity, WaterHeaterEntityFeature
from homeassistant.config_entries import ConfigEntry, ConfigSubentry
from homeassistant.const import ATTR_TEMPERATURE, EntityCategory, UnitOfTemperature
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity import Entity
from homeassistant.helpers.event import async_track_state_change_event
from homeassistant.util import dt as dt_util

from .const import DOMAIN, MANUFACTURER
from .entity import BoostServiceGuard
from .twwp import (
    HYST_HIGH,
    HYST_LOW,
    HYST_RANGE,
    HYST_STEP,
    CONF_POWER_ENTITY,
    RUNNING_ABOVE_W,
    parse_float,
    PROGRAMS,
    PV_STATES,
    REASON_SENSOR_UNAVAILABLE,
    REASONS,
    SUBENTRY_TYPE_TWWP,
    TARGET_MAX_C,
    TARGET_MIN,
    TARGET_MIN_C,
    TARGET_NORMAL,
    TARGET_PV,
    TARGET_STEP,
)
from .twwp_controller import TwwpController

TWWP_MODEL = "TWWP - Trinkwasser-Wärmepumpe"

# Newer Home Assistant versions (2026.11+) use the `native_*` temperature interface of the water
# heater; older ones do not know it and need the plain properties. Same switch as in climate.py.
_NATIVE_TEMPERATURE = hasattr(WaterHeaterEntity, "native_current_temperature")


def twwp_device_identifier(entry_id: str, subentry_id: str) -> tuple[str, str]:
    return (DOMAIN, f"{entry_id}_twwp_{subentry_id}")


def twwp_subentries(entry: ConfigEntry) -> Iterator[tuple[ConfigSubentry, TwwpController]]:
    """The TWWP subentries that have a running controller."""
    controllers = entry.runtime_data.twwp_controllers
    for subentry in entry.subentries.values():
        if subentry.subentry_type == SUBENTRY_TYPE_TWWP and subentry.subentry_id in controllers:
            yield subentry, controllers[subentry.subentry_id]


class TwwpEntity(Entity):
    """Base: attaches to the TWWP device and refreshes whenever the controller decided."""

    _attr_has_entity_name = True
    _attr_should_poll = False

    def __init__(
        self, entry: ConfigEntry, subentry: ConfigSubentry, controller: TwwpController, key: str
    ) -> None:
        self._controller = controller
        self._attr_unique_id = f"{entry.entry_id}_twwp_{subentry.subentry_id}_{key}"
        info = DeviceInfo(
            identifiers={twwp_device_identifier(entry.entry_id, subentry.subentry_id)},
            name=subentry.title,
            manufacturer=MANUFACTURER,
            model=TWWP_MODEL,
        )
        central_device_id = entry.runtime_data.central_device_id
        if central_device_id is not None:
            info["via_device_id"] = central_device_id
        self._attr_device_info = info

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(self._controller.add_listener(self.async_write_ha_state))


class TwwpWaterHeater(TwwpEntity, WaterHeaterEntity):
    """Tank temperature and the normal target; the program shows as the operation."""

    _attr_name = None
    _attr_translation_key = "twwp"
    if _NATIVE_TEMPERATURE:
        _attr_native_temperature_unit = UnitOfTemperature.CELSIUS
    else:
        _attr_temperature_unit = UnitOfTemperature.CELSIUS
    _attr_supported_features = WaterHeaterEntityFeature.TARGET_TEMPERATURE
    _attr_operation_list = list(PROGRAMS)
    _attr_min_temp = TARGET_MIN_C
    _attr_max_temp = TARGET_MAX_C
    _attr_target_temperature_step = TARGET_STEP

    def __init__(self, entry, subentry, controller) -> None:
        super().__init__(entry, subentry, controller, "water_heater")

    if _NATIVE_TEMPERATURE:

        @property
        def native_current_temperature(self) -> float | None:
            return self._controller.state.water

        @property
        def native_target_temperature(self) -> float:
            return self._controller.state.targets[TARGET_NORMAL]

    else:

        @property
        def current_temperature(self) -> float | None:
            return self._controller.state.water

        @property
        def target_temperature(self) -> float:
            return self._controller.state.targets[TARGET_NORMAL]

    @property
    def current_operation(self) -> str:
        return self._controller.state.program

    async def async_set_temperature(self, **kwargs) -> None:
        if (value := kwargs.get(ATTR_TEMPERATURE)) is not None:
            await _set_target(self._controller, TARGET_NORMAL, value)


async def _set_target(controller: TwwpController, key: str, value: float) -> None:
    """Change a target; an order the controller rejects (minimum above normal above PV) is shown as an error."""
    try:
        await controller.async_set_target(key, value)
    except ValueError as err:
        raise ServiceValidationError(str(err)) from err


class TwwpTargetNumber(TwwpEntity, NumberEntity):
    """One of the three target temperatures."""

    _attr_device_class = NumberDeviceClass.TEMPERATURE
    _attr_native_unit_of_measurement = UnitOfTemperature.CELSIUS
    _attr_native_min_value = TARGET_MIN_C
    _attr_native_max_value = TARGET_MAX_C
    _attr_native_step = TARGET_STEP
    _attr_mode = NumberMode.SLIDER

    def __init__(self, entry, subentry, controller, target: str) -> None:
        super().__init__(entry, subentry, controller, f"target_{target}")
        self._target = target
        self._attr_translation_key = f"twwp_target_{target}"

    @property
    def native_value(self) -> float:
        return self._controller.state.targets[self._target]

    async def async_set_native_value(self, value: float) -> None:
        await _set_target(self._controller, self._target, value)


TARGETS = (TARGET_NORMAL, TARGET_PV, TARGET_MIN)
HYSTERESES = (HYST_LOW, HYST_HIGH)


class TwwpHysteresisNumber(TwwpEntity, NumberEntity):
    """How far below the target heating starts, and how far above it stops (in K)."""

    _attr_native_unit_of_measurement = "K"  # no device class: a temperature class would convert K to °C
    _attr_native_step = HYST_STEP
    _attr_mode = NumberMode.SLIDER

    def __init__(self, entry, subentry, controller, key: str) -> None:
        super().__init__(entry, subentry, controller, f"hyst_{key}")
        self._key = key
        self._attr_translation_key = f"twwp_hyst_{key}"
        self._attr_native_min_value, self._attr_native_max_value = HYST_RANGE[key]

    @property
    def native_value(self) -> float:
        return self._controller.state.hysteresis[self._key]

    async def async_set_native_value(self, value: float) -> None:
        await self._controller.async_set_hysteresis(self._key, value)


class TwwpProgramSensor(TwwpEntity, SensorEntity):
    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = list(PROGRAMS)
    _attr_translation_key = "twwp_program"

    def __init__(self, entry, subentry, controller) -> None:
        super().__init__(entry, subentry, controller, "program")

    @property
    def native_value(self) -> str:
        return self._controller.state.program


class TwwpPvStatusSensor(TwwpEntity, SensorEntity):
    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = list(PV_STATES)
    _attr_translation_key = "twwp_pv_status"

    def __init__(self, entry, subentry, controller) -> None:
        super().__init__(entry, subentry, controller, "pv_status")

    @property
    def native_value(self) -> str:
        return self._controller.state.pv_status


class TwwpReasonSensor(TwwpEntity, SensorEntity):
    """Why the last decision was made, plus the mode and the last run."""

    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = list(REASONS)
    _attr_translation_key = "twwp_reason"
    _attr_entity_category = EntityCategory.DIAGNOSTIC

    def __init__(self, entry, subentry, controller) -> None:
        super().__init__(entry, subentry, controller, "reason")

    @property
    def native_value(self) -> str | None:
        return self._controller.state.reason

    @property
    def extra_state_attributes(self) -> dict:
        state = self._controller.state
        return {
            "control": self._controller.control,
            "last_run": dt_util.utc_from_timestamp(state.last_run).isoformat() if state.last_run else None,
            "last_error": state.last_error,
        }


class TwwpPlannedSensor(TwwpEntity, SensorEntity):
    """How many enable switches the controller wants in another state than they are in now.

    In dry-run mode this is the difference to the existing automation.
    """

    _attr_translation_key = "twwp_planned"
    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_icon = "mdi:swap-horizontal"

    def __init__(self, entry, subentry, controller) -> None:
        super().__init__(entry, subentry, controller, "planned")

    @property
    def native_value(self) -> int:
        return len(self._controller.state.planned)

    @property
    def extra_state_attributes(self) -> dict:
        return {"switches": {entity: target for entity, target in self._controller.state.planned}}


class TwwpSensorProblem(TwwpEntity, BinarySensorEntity):
    """A temperature sensor or target is unavailable: normal enable on, PV enable off (the heat pump regulates itself)."""

    _attr_device_class = BinarySensorDeviceClass.PROBLEM
    _attr_translation_key = "twwp_sensor_problem"
    _attr_entity_category = EntityCategory.DIAGNOSTIC

    def __init__(self, entry, subentry, controller) -> None:
        super().__init__(entry, subentry, controller, "sensor_problem")

    @property
    def is_on(self) -> bool:
        return self._controller.state.reason == REASON_SENSOR_UNAVAILABLE


class TwwpRunningSensor(TwwpEntity, BinarySensorEntity):
    """On while the heat pump draws power: whether it really heats, not only whether it is enabled."""

    # No device class: "running" would show "Läuft" next to the name; "Heizt: Ein/Aus" reads better.
    _attr_icon = "mdi:heat-wave"
    _attr_translation_key = "twwp_running"

    def __init__(self, entry, subentry, controller, power_entity: str) -> None:
        super().__init__(entry, subentry, controller, "running")
        self._power_entity = power_entity

    async def async_added_to_hass(self) -> None:
        await super().async_added_to_hass()
        self.async_on_remove(
            async_track_state_change_event(
                self.hass, [self._power_entity], self._handle_power_change
            )
        )

    @callback
    def _handle_power_change(self, _event: Event) -> None:
        """Runs on the event loop: write the new state right away."""
        self.async_write_ha_state()

    @property
    def available(self) -> bool:
        state = self.hass.states.get(self._power_entity)
        return state is not None and parse_float(state.state) is not None

    @property
    def is_on(self) -> bool | None:
        state = self.hass.states.get(self._power_entity)
        power = parse_float(state.state) if state is not None else None
        return None if power is None else power > RUNNING_ABOVE_W

    @property
    def extra_state_attributes(self) -> dict:
        return {"power_entity": self._power_entity}


def _active_automations(hass: HomeAssistant, entity_ids: list[str]) -> list[str]:
    """Names of active automations that mention one of the entities (they would switch them too)."""
    from homeassistant.components.automation import automations_with_entity

    found: set[str] = set()
    for entity_id in entity_ids:
        for automation_id in automations_with_entity(hass, entity_id):
            state = hass.states.get(automation_id)
            if state is not None and state.state == "on":
                found.add(state.name)
    return sorted(found)


class TwwpControlSwitch(BoostServiceGuard, TwwpEntity, SwitchEntity):
    """Off: dry run, the controller only reports. On: it switches the enable switches.

    Turning it on is refused while an active automation (or blueprint) also
    uses the enable switches, because two controllers would overwrite each other.
    """

    _attr_translation_key = "twwp_control"
    _attr_icon = "mdi:robot"

    def __init__(self, entry, subentry, controller) -> None:
        super().__init__(entry, subentry, controller, "control")

    @property
    def is_on(self) -> bool:
        return self._controller.control

    async def async_turn_on(self, **kwargs) -> None:
        automations = _active_automations(self.hass, self._controller.switches)
        if automations:
            raise ServiceValidationError(
                translation_domain=DOMAIN,
                translation_key="twwp_parallel_automation",
                translation_placeholders={"automations": ", ".join(automations)},
            )
        await self._controller.async_set_control(True)

    async def async_turn_off(self, **kwargs) -> None:
        await self._controller.async_set_control(False)


def twwp_switches(entry: ConfigEntry) -> Iterator[tuple[str, list]]:
    for subentry, controller in twwp_subentries(entry):
        yield subentry.subentry_id, [TwwpControlSwitch(entry, subentry, controller)]


def twwp_sensors(entry: ConfigEntry) -> Iterator[tuple[str, list]]:
    """(subentry id, sensor entities) per TWWP."""
    for subentry, controller in twwp_subentries(entry):
        yield subentry.subentry_id, [
            TwwpProgramSensor(entry, subentry, controller),
            TwwpPvStatusSensor(entry, subentry, controller),
            TwwpReasonSensor(entry, subentry, controller),
            TwwpPlannedSensor(entry, subentry, controller),
        ]


def twwp_binary_sensors(entry: ConfigEntry) -> Iterator[tuple[str, list]]:
    for subentry, controller in twwp_subentries(entry):
        entities = [TwwpSensorProblem(entry, subentry, controller)]
        power_entity = subentry.data.get(CONF_POWER_ENTITY)
        if power_entity:  # the optional power sensor tells whether the heat pump really runs
            entities.append(TwwpRunningSensor(entry, subentry, controller, power_entity))
        yield subentry.subentry_id, entities

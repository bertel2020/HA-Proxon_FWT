"""Sensor entities for the Proxon FWT integration."""
from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.const import (
    CONF_NAME,
    PERCENTAGE,
    REVOLUTIONS_PER_MINUTE,
    UnitOfPower,
    UnitOfRatio,
    UnitOfTime,
    UnitOfTemperature,
)
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity import EntityCategory
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from . import ProxonConfigEntry
from .const import (
    CONF_RECIRC_FILTER,
    DEFAULT_RECIRC_FILTER,
    CONF_CO2_NAMES,
    CONF_CO2_ROOMS,
    CONF_NUM_CO2_SENSORS,
    CONF_NUM_RF_SENSORS,
    CONF_RF_NAMES,
    CONF_RF_ROOMS,
    CONF_ROOM_NAMES,
    OPERATING_MODE_READ_ONLY_STATES,
    OPERATING_MODE_WRITE_OPTIONS,
    REG_ROOM_SETPOINT_WRITE_BASE,
)
from .coordinator import (
    BLOCK_CO2,
    BLOCK_DEVICE,
    BLOCK_FUNCTION,
    BLOCK_HUMIDITY,
    BLOCK_ROOMS,
    ProxonData,
    ProxonModbusCoordinator,
)
from .logic import RunStats, heat_recovery
from .twwp_entity import twwp_sensors
from .entity import ProxonCentralEntity, ProxonEntity, ProxonRoomEntity, central_device_info, room_device_info


@dataclass(frozen=True, kw_only=True)
class ProxonSensorDescription(SensorEntityDescription):
    """Sensor description with a getter into ProxonData.device."""

    value_fn: Callable[[ProxonData], float | int | str | None]
    blocks: frozenset[str] = frozenset({BLOCK_DEVICE})


DEVICE_SENSORS: tuple[ProxonSensorDescription, ...] = (
    ProxonSensorDescription(
        key="temp_supply_air",
        translation_key="temp_supply_air",
        device_class=SensorDeviceClass.TEMPERATURE,
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=UnitOfTemperature.CELSIUS,
        value_fn=lambda d: d.device.get("temp_supply_air"),
    ),
    ProxonSensorDescription(
        key="temp_extract_air",
        translation_key="temp_extract_air",
        device_class=SensorDeviceClass.TEMPERATURE,
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=UnitOfTemperature.CELSIUS,
        value_fn=lambda d: d.device.get("temp_extract_air"),
    ),
    ProxonSensorDescription(
        key="temp_exhaust_air",
        translation_key="temp_exhaust_air",
        device_class=SensorDeviceClass.TEMPERATURE,
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=UnitOfTemperature.CELSIUS,
        value_fn=lambda d: d.device.get("temp_exhaust_air"),
    ),
    ProxonSensorDescription(
        key="temp_fresh_air",
        translation_key="temp_fresh_air",
        device_class=SensorDeviceClass.TEMPERATURE,
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=UnitOfTemperature.CELSIUS,
        value_fn=lambda d: d.device.get("temp_fresh_air"),
    ),
    ProxonSensorDescription(
        key="temp_pre_evaporator",
        entity_category=EntityCategory.DIAGNOSTIC,
        translation_key="temp_pre_evaporator",
        device_class=SensorDeviceClass.TEMPERATURE,
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=UnitOfTemperature.CELSIUS,
        value_fn=lambda d: d.device.get("temp_pre_evaporator"),
    ),
    ProxonSensorDescription(
        key="temp_evaporator",
        entity_category=EntityCategory.DIAGNOSTIC,
        translation_key="temp_evaporator",
        device_class=SensorDeviceClass.TEMPERATURE,
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=UnitOfTemperature.CELSIUS,
        value_fn=lambda d: d.device.get("temp_evaporator"),
    ),
    ProxonSensorDescription(
        key="temp_post_preheat",
        entity_category=EntityCategory.DIAGNOSTIC,
        translation_key="temp_post_preheat",
        device_class=SensorDeviceClass.TEMPERATURE,
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=UnitOfTemperature.CELSIUS,
        value_fn=lambda d: d.device.get("temp_post_preheat"),
    ),
    ProxonSensorDescription(
        key="temp_pre_condenser",
        entity_category=EntityCategory.DIAGNOSTIC,
        translation_key="temp_pre_condenser",
        device_class=SensorDeviceClass.TEMPERATURE,
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=UnitOfTemperature.CELSIUS,
        value_fn=lambda d: d.device.get("temp_pre_condenser"),
    ),
    ProxonSensorDescription(
        key="temp_condenser",
        entity_category=EntityCategory.DIAGNOSTIC,
        translation_key="temp_condenser",
        device_class=SensorDeviceClass.TEMPERATURE,
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=UnitOfTemperature.CELSIUS,
        value_fn=lambda d: d.device.get("temp_condenser"),
    ),
    ProxonSensorDescription(
        key="temp_compressor",
        entity_category=EntityCategory.DIAGNOSTIC,
        translation_key="temp_compressor",
        device_class=SensorDeviceClass.TEMPERATURE,
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=UnitOfTemperature.CELSIUS,
        value_fn=lambda d: d.device.get("temp_compressor"),
    ),
    ProxonSensorDescription(
        key="temp_outside",
        translation_key="temp_outside",
        device_class=SensorDeviceClass.TEMPERATURE,
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=UnitOfTemperature.CELSIUS,
        value_fn=lambda d: d.device.get("temp_outside"),
    ),
    ProxonSensorDescription(
        key="heat_recovery",
        translation_key="heat_recovery",
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=PERCENTAGE,
        icon="mdi:percent-circle-outline",
        value_fn=lambda d: heat_recovery(
            d.device.get("temp_extract_air"),
            d.device.get("temp_fresh_air"),
            d.device.get("temp_pre_evaporator"),
            bool(d.device.get("bypass_active")),
            d.device.get("temp_post_preheat"),
        ),
    ),
    ProxonSensorDescription(
        key="compressor_speed",
        entity_category=EntityCategory.DIAGNOSTIC,
        translation_key="compressor_speed",
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=REVOLUTIONS_PER_MINUTE,
        icon="mdi:speedometer",
        value_fn=lambda d: d.device.get("compressor_speed"),
    ),
    ProxonSensorDescription(
        key="power_consumption",
        translation_key="power_consumption",
        device_class=SensorDeviceClass.POWER,
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=UnitOfPower.WATT,
        value_fn=lambda d: d.device.get("power_consumption"),
    ),
    ProxonSensorDescription(
        key="fan_speed_supply",
        translation_key="fan_speed_supply",
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=REVOLUTIONS_PER_MINUTE,
        icon="mdi:fan",
        value_fn=lambda d: d.device.get("fan_speed_supply"),
    ),
    ProxonSensorDescription(
        key="fan_speed_extract",
        translation_key="fan_speed_extract",
        state_class=SensorStateClass.MEASUREMENT,
        native_unit_of_measurement=REVOLUTIONS_PER_MINUTE,
        icon="mdi:fan",
        value_fn=lambda d: d.device.get("fan_speed_extract"),
    ),
)

_OPERATING_MODE_LABELS = {
    **OPERATING_MODE_WRITE_OPTIONS,
    **OPERATING_MODE_READ_ONLY_STATES,
    5: "not_used",
}

OPERATING_MODE_SENSOR = ProxonSensorDescription(
    key="operating_mode_state",
    translation_key="operating_mode_state",
    entity_category=EntityCategory.DIAGNOSTIC,
    device_class=SensorDeviceClass.ENUM,
    icon="mdi:heat-pump-outline",
    options=sorted(set(_OPERATING_MODE_LABELS.values())),
    blocks=frozenset({BLOCK_FUNCTION}),
    value_fn=lambda d: _OPERATING_MODE_LABELS.get(
        d.function_block.get("operating_mode_read")
    ),
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ProxonConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up Proxon FWT sensors from a config entry."""
    coordinator = entry.runtime_data
    device_name = entry.data[CONF_NAME]

    entities: list[SensorEntity] = [
        ProxonSensor(coordinator, entry.entry_id, device_name, description)
        for description in DEVICE_SENSORS
    ]
    entities.append(
        ProxonSensor(coordinator, entry.entry_id, device_name, OPERATING_MODE_SENSOR)
    )
    entities.append(ProxonLastWriteErrorSensor(coordinator, entry.entry_id, device_name))
    entities.append(ProxonWriteStatusSensor(coordinator, entry.entry_id, device_name))
    entities.extend(
        ProxonStatSensor(coordinator, entry.entry_id, device_name, d)
        for d in STAT_SENSORS
        if d.key != "recirculation_filter_hours" or entry.options.get(CONF_RECIRC_FILTER, DEFAULT_RECIRC_FILTER)
    )

    room_names = entry.options.get(CONF_ROOM_NAMES, [])
    for i, room_name in enumerate(room_names):
        if not room_name:
            continue  # empty name = room slot not installed
        entities.append(ProxonRoomTempSensor(coordinator, entry.entry_id, i, room_name))
        entities.append(ProxonRoomSetpointSensor(coordinator, entry.entry_id, i, room_name))
        if i == 0:
            continue  # no mid-room sensor for the main room (register base starts at room 2)
        entities.append(
            ProxonRoomMidTempSensor(coordinator, entry.entry_id, i, room_name)
        )

    def _assigned_room(rooms: list[int | None], i: int) -> tuple[int, str] | tuple[None, None]:
        """Resolve sensor i's configured room index to (index, name), or
        (None, None) if unassigned or the room no longer exists (e.g. the
        room count was reduced after the assignment was made)."""
        room_index = rooms[i] if i < len(rooms) else None
        if room_index is None or room_index >= len(room_names) or not room_names[room_index]:
            return None, None
        return room_index, room_names[room_index]

    co2_rooms = entry.options.get(CONF_CO2_ROOMS, [])
    co2_names = entry.options.get(CONF_CO2_NAMES, [])
    for i, name in enumerate(co2_names[: entry.options.get(CONF_NUM_CO2_SENSORS, 0)]):
        room_index, room_name = _assigned_room(co2_rooms, i)
        entities.append(
            ProxonExternalSensor(
                coordinator,
                entry.entry_id,
                device_name,
                key=f"co2_{i}",
                name=name,
                unit=UnitOfRatio.PARTS_PER_MILLION,
                device_class=SensorDeviceClass.CO2,
                value_fn=lambda d, idx=i: d.co2.get(idx),
                block=BLOCK_CO2,
                room_index=room_index,
                room_name=room_name,
            )
        )

    rf_rooms = entry.options.get(CONF_RF_ROOMS, [])
    rf_names = entry.options.get(CONF_RF_NAMES, [])
    for i, name in enumerate(rf_names[: entry.options.get(CONF_NUM_RF_SENSORS, 0)]):
        room_index, room_name = _assigned_room(rf_rooms, i)
        entities.append(
            ProxonExternalSensor(
                coordinator,
                entry.entry_id,
                device_name,
                key=f"rf_{i}",
                name=name,
                unit=PERCENTAGE,
                device_class=SensorDeviceClass.HUMIDITY,
                value_fn=lambda d, idx=i: d.humidity.get(idx),
                block=BLOCK_HUMIDITY,
                room_index=room_index,
                room_name=room_name,
            )
        )

    async_add_entities(entities)
    for subentry_id, twwp_entities in twwp_sensors(entry):
        async_add_entities(twwp_entities, config_subentry_id=subentry_id)


@dataclass(frozen=True, kw_only=True)
class ProxonStatDescription(SensorEntityDescription):
    value_fn: Callable[[RunStats], float | int | None]
    attr_fn: Callable[[RunStats], dict[str, object]] | None = None


_HOURS = dict(
    device_class=SensorDeviceClass.DURATION,
    native_unit_of_measurement=UnitOfTime.HOURS,
    suggested_display_precision=1,
)

_DAYS = dict(
    device_class=SensorDeviceClass.DURATION,
    native_unit_of_measurement=UnitOfTime.DAYS,
    suggested_display_precision=0,
)


def _iso(ts: float | None) -> str | None:
    return datetime.fromtimestamp(ts, timezone.utc).isoformat() if ts else None


# Statistics kept by the integration itself (persisted, see logic.RunStats).
STAT_SENSORS: tuple[ProxonStatDescription, ...] = (
    ProxonStatDescription(
        key="hp_runtime_today", translation_key="hp_runtime_today", icon="mdi:heat-pump",
        state_class=SensorStateClass.TOTAL_INCREASING, **_HOURS,
        value_fn=lambda s: round(s.hp_seconds_today / 3600, 2),
    ),
    ProxonStatDescription(
        key="hp_starts_today", translation_key="hp_starts_today", icon="mdi:counter",
        state_class=SensorStateClass.TOTAL_INCREASING,
        value_fn=lambda s: s.hp_starts_today,
    ),
    ProxonStatDescription(
        key="hp_runtime_total", translation_key="hp_runtime_total", icon="mdi:heat-pump-outline",
        state_class=SensorStateClass.TOTAL_INCREASING, entity_category=EntityCategory.DIAGNOSTIC,
        **_HOURS, value_fn=lambda s: round(s.hp_seconds / 3600, 2),
    ),
    ProxonStatDescription(
        key="hp_starts_total", translation_key="hp_starts_total", icon="mdi:counter",
        state_class=SensorStateClass.TOTAL_INCREASING, entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=lambda s: s.hp_starts,
    ),
    ProxonStatDescription(
        key="filter_hours", translation_key="filter_hours", icon="mdi:air-filter",
        state_class=SensorStateClass.MEASUREMENT, entity_category=EntityCategory.DIAGNOSTIC,
        **_HOURS, value_fn=lambda s: round(s.filter_seconds / 3600, 1),
    ),
    ProxonStatDescription(
        key="filter_age_days", translation_key="filter_age_days", icon="mdi:calendar-clock",
        state_class=SensorStateClass.MEASUREMENT, entity_category=EntityCategory.DIAGNOSTIC,
        **_DAYS,
        value_fn=lambda s: None if s.filter_age_days() is None else round(s.filter_age_days()),
        attr_fn=lambda s: {"changed": _iso(s.filter_changed), "due_since": _iso(s.filter_due_since)},
    ),
    ProxonStatDescription(
        key="filter_shutdown_days", translation_key="filter_shutdown_days", icon="mdi:timer-alert-outline",
        state_class=SensorStateClass.MEASUREMENT, entity_category=EntityCategory.DIAGNOSTIC,
        **_DAYS, value_fn=lambda s: s.filter_shutdown_days(),
    ),
    ProxonStatDescription(
        key="recirculation_filter_hours", translation_key="recirculation_filter_hours", icon="mdi:air-filter",
        state_class=SensorStateClass.MEASUREMENT, entity_category=EntityCategory.DIAGNOSTIC,
        **_HOURS, value_fn=lambda s: round(s.recirc_seconds / 3600, 1),
    ),
)


class ProxonStatSensor(ProxonCentralEntity, SensorEntity):
    """Heat pump runtime / starts and filter operating hours."""

    entity_description: ProxonStatDescription

    def __init__(self, coordinator, entry_id, device_name, description) -> None:
        super().__init__(coordinator, entry_id, device_name, description.key)
        self.entity_description = description

    @property
    def available(self) -> bool:
        return True  # counted and stored here, not read from the unit: a lost connection does not make them unknown

    @property
    def native_value(self):
        return self.entity_description.value_fn(self.coordinator.stats)

    @property
    def extra_state_attributes(self):
        fn = self.entity_description.attr_fn
        return fn(self.coordinator.stats) if fn else None


class ProxonSensor(ProxonCentralEntity, SensorEntity):
    """A device-level Proxon FWT sensor."""

    entity_description: ProxonSensorDescription

    def __init__(
        self,
        coordinator: ProxonModbusCoordinator,
        entry_id: str,
        device_name: str,
        description: ProxonSensorDescription,
    ) -> None:
        super().__init__(coordinator, entry_id, device_name, description.key)
        self.entity_description = description
        self._blocks = description.blocks

    @property
    def native_value(self):
        return self.entity_description.value_fn(self.coordinator.data)


class ProxonLastWriteErrorSensor(ProxonCentralEntity, SensorEntity):
    """Diagnostic sensor showing the most recent failed write (register and
    reason), so a command the device rejected is visible without the log."""

    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_translation_key = "last_write_error"
    _attr_icon = "mdi:alert-circle-outline"

    def __init__(
        self,
        coordinator: ProxonModbusCoordinator,
        entry_id: str,
        device_name: str,
    ) -> None:
        super().__init__(coordinator, entry_id, device_name, "last_write_error")

    @property
    def available(self) -> bool:
        return True  # a write that failed because the line is down is exactly what this sensor has to show

    @property
    def native_value(self) -> str | None:
        return self.coordinator.last_write_error

    @property
    def extra_state_attributes(self) -> dict[str, object]:
        return {
            "occurred_at": self.coordinator.last_write_error_at,
            "error_count": self.coordinator.write_error_count,
            "last_not_applied": self.coordinator.last_not_applied,
            "last_not_applied_at": self.coordinator.last_not_applied_at,
            "not_applied_count": self.coordinator.write_tracker.not_applied_count,
        }


class ProxonWriteStatusSensor(ProxonCentralEntity, SensorEntity):
    """Diagnostic sensor: did the unit apply what was written to it?

    "ok", "pending" (a written value waits for the unit's confirmation) or
    "not_applied" (the unit did not confirm a write, until a later write is
    confirmed). The attributes list the last write of every register.
    """

    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = ["ok", "pending", "not_applied"]
    _attr_translation_key = "write_status"
    _attr_icon = "mdi:check-network-outline"

    def __init__(
        self,
        coordinator: ProxonModbusCoordinator,
        entry_id: str,
        device_name: str,
    ) -> None:
        super().__init__(coordinator, entry_id, device_name, "write_status")

    @property
    def available(self) -> bool:
        return True

    @property
    def native_value(self) -> str:
        return self.coordinator.write_tracker.overall()

    @property
    def extra_state_attributes(self) -> dict[str, object]:
        return {
            "writes": {
                str(register): {
                    "sent": last["sent"],
                    "confirmed": last["confirmed"],
                    "status": last["status"],
                    "sent_at": last["stamp"],
                }
                for register, last in self.coordinator.write_tracker.states().items()
            }
        }


class ProxonRoomTempSensor(ProxonRoomEntity, SensorEntity):
    """Actual temperature of a room (register 150+n), same value as the
    climate entity's current temperature, but usable as a plain sensor
    (long-term statistics, history graphs, automations)."""

    _blocks = frozenset({BLOCK_ROOMS})

    _attr_device_class = SensorDeviceClass.TEMPERATURE
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_native_unit_of_measurement = UnitOfTemperature.CELSIUS
    _attr_translation_key = "room_temperature"

    def __init__(
        self,
        coordinator: ProxonModbusCoordinator,
        entry_id: str,
        room_index: int,
        room_name: str,
    ) -> None:
        super().__init__(coordinator, entry_id, room_index, room_name, f"room_{room_index}_temp")

    @property
    def native_value(self) -> float | None:
        room = self.coordinator.data.rooms.get(self._room_index)
        return room.temperature if room else None


class ProxonRoomSetpointSensor(ProxonRoomEntity, SensorEntity):
    """Setpoint as confirmed by the device (register 180+n), same value as
    the climate entity's target temperature. Diagnostic, to compare against
    the actual temperature in history graphs."""

    _blocks = frozenset({BLOCK_ROOMS})

    _attr_device_class = SensorDeviceClass.TEMPERATURE
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_native_unit_of_measurement = UnitOfTemperature.CELSIUS
    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_translation_key = "room_setpoint"

    def __init__(
        self,
        coordinator: ProxonModbusCoordinator,
        entry_id: str,
        room_index: int,
        room_name: str,
    ) -> None:
        super().__init__(coordinator, entry_id, room_index, room_name, f"room_{room_index}_setpoint")

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        """The last setpoint written from Home Assistant and whether the unit applied it."""
        last = self.coordinator.write_tracker.state(REG_ROOM_SETPOINT_WRITE_BASE + self._room_index)
        if last is None:
            return None
        return {"last_sent": last["sent"], "last_sent_at": last["stamp"], "write_status": last["status"]}

    @property
    def native_value(self) -> float | None:
        room = self.coordinator.data.rooms.get(self._room_index)
        return room.setpoint if room else None


class ProxonRoomMidTempSensor(ProxonRoomEntity, SensorEntity):
    """Mid-room temperature reported by a room's control panel (rooms 2..N)."""

    _blocks = frozenset({BLOCK_ROOMS})

    _attr_device_class = SensorDeviceClass.TEMPERATURE
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_native_unit_of_measurement = UnitOfTemperature.CELSIUS
    _attr_translation_key = "mid_temperature"

    def __init__(
        self,
        coordinator: ProxonModbusCoordinator,
        entry_id: str,
        room_index: int,
        room_name: str,
    ) -> None:
        super().__init__(coordinator, entry_id, room_index, room_name, f"room_{room_index}_mid_temp")

    @property
    def native_value(self) -> float | None:
        room = self.coordinator.data.rooms.get(self._room_index)
        return room.mid_temperature if room else None


class ProxonExternalSensor(ProxonEntity, SensorEntity):
    """CO2 / humidity sensor connected to an external Proxon input.

    Lives on the central device by default, but can be assigned to a room's
    own device instead (see CONF_CO2_ROOMS / CONF_RF_ROOMS in the options
    flow) for a sensor that's physically installed in that room.
    """

    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(
        self,
        coordinator: ProxonModbusCoordinator,
        entry_id: str,
        device_name: str,
        key: str,
        name: str,
        unit: str,
        device_class: SensorDeviceClass,
        value_fn: Callable[[ProxonData], int | None],
        block: str,
        room_index: int | None = None,
        room_name: str | None = None,
    ) -> None:
        device_info = (
            room_device_info(entry_id, room_index, room_name, coordinator.central_device_id)
            if room_index is not None
            else central_device_info(entry_id, device_name)
        )
        super().__init__(coordinator, entry_id, key, device_info)
        self._attr_name = name
        self._attr_native_unit_of_measurement = unit
        self._attr_device_class = device_class
        self._value_fn = value_fn
        self._blocks = frozenset({block})

    @property
    def native_value(self) -> int | None:
        return self._value_fn(self.coordinator.data)

"""Config flow for the Proxon FWT Modbus integration."""
from __future__ import annotations

import logging
from collections.abc import Mapping
from typing import Any

import voluptuous as vol
from homeassistant.config_entries import (
    SOURCE_RECONFIGURE,
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    ConfigSubentryFlow,
    OptionsFlow,
    SubentryFlowResult,
)
from homeassistant.const import CONF_HOST, CONF_NAME, CONF_PORT
from homeassistant.components.modbus import async_get_temporary_unit
from homeassistant.core import HomeAssistant, callback
from homeassistant.data_entry_flow import AbortFlow, section
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers import selector
from modbus_connection import ModbusSerialParams, ModbusTcpParams

from .const import (
    CONF_BAUDRATE,
    CONF_BYTESIZE,
    CONF_CO2_NAMES,
    CONF_CO2_ROOMS,
    CONF_ROOM_CO2_ENTITIES,
    CONF_ROOM_RF_ENTITIES,
    CONF_CONNECTION_TYPE,
    CONF_COOLING_AVAILABLE,
    CONF_NUM_CO2_SENSORS,
    CONF_BOOST_MINUTES,
    CONF_FILTER_INTERVAL,
    CONF_RECIRC_FILTER,
    DEFAULT_RECIRC_FILTER,
    CONF_ENERGY_ENTITY,
    CONF_OUTDOOR_ENTITY,
    DEFAULT_BOOST_MINUTES,
    DEFAULT_FILTER_INTERVAL,
    CONF_OUTDOOR_SIDE,
    CONF_POWER_ENTITY,
    CONF_PTC_ENERGY_ENTITY,
    CONF_PTC_POWER_ENTITY,
    CONF_NUM_ROOMS,
    CONF_NUM_RF_SENSORS,
    CONF_PARITY,
    CONF_RF_NAMES,
    CONF_RF_ROOMS,
    CONF_ROOM_AREAS,
    CONF_ROOM_NAMES,
    CONF_SCAN_INTERVAL,
    CONF_SERIAL_PORT,
    CONF_STOPBITS,
    CONF_UNIT_ID,
    CONNECTION_TYPE_SERIAL,
    CONNECTION_TYPE_TCP,
    DEFAULT_BAUDRATE,
    DEFAULT_BYTESIZE,
    DEFAULT_COOLING_AVAILABLE,
    DEFAULT_NAME,
    DEFAULT_NUM_CO2_SENSORS,
    DEFAULT_NUM_ROOMS,
    DEFAULT_NUM_RF_SENSORS,
    DEFAULT_PARITY,
    DEFAULT_ROOM_NAMES,
    DEFAULT_SCAN_INTERVAL,
    DEFAULT_STOPBITS,
    DEFAULT_TCP_PORT,
    DEFAULT_UNIT_ID,
    DOMAIN,
    MAX_EXTERNAL_SENSORS,
    MAX_ROOMS,
    REG_DEVICE_DATA_BASE,
)
from .twwp import (
    CONF_BRIGHTNESS,
    CONF_DAY_ABOVE,
    CONF_ENERGY_ENTITY as CONF_TWWP_ENERGY,
    CONF_MIN_OFF as CONF_TWWP_MIN_OFF,
    CONF_MIN_ON as CONF_TWWP_MIN_ON,
    DEFAULT_LOCK_MINUTES,
    MAX_LOCK_MINUTES,
    CONF_POWER_ENTITY as CONF_TWWP_POWER,
    CONF_ENABLE_PV_SWITCH,
    CONF_ENABLE_SWITCH,
    CONF_FROST_BELOW,
    CONF_NIGHT_BELOW,
    CONF_OUTER,
    CONF_PV_MIN_OUTER,
    CONF_PV_POWER,
    CONF_PV_POWER_AVG,
    CONF_PV_THRESHOLD,
    CONF_WATER,
    DEFAULT_DAY_ABOVE,
    DEFAULT_FROST_BELOW,
    DEFAULT_NIGHT_BELOW,
    DEFAULT_PV_MIN_OUTER,
    DEFAULT_PV_THRESHOLD,
    SUBENTRY_TYPE_TWWP,
    number_config,
)
from .hub import ProxonModbusError, ProxonModbusHub

_LOGGER = logging.getLogger(__name__)

BAUDRATES = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200]
PARITIES = ["N", "E", "O"]
STOPBITS = [1, 2]

# Sentinel select value meaning "keep this external sensor on the central
# device" rather than assigning it to one of the rooms.
_NO_ROOM = "none"


def _default_room_name(index: int) -> str:
    """1-based room number -> default name."""
    if index - 1 < len(DEFAULT_ROOM_NAMES):
        return DEFAULT_ROOM_NAMES[index - 1]
    return f"Raum {index}"


def _suggest_area(hass: HomeAssistant, room_name: str) -> str | None:
    """Pick an existing Home Assistant area whose name matches the room name."""
    wanted = room_name.strip().casefold()
    if len(wanted) < 3:
        return None
    areas = ar.async_get(hass).async_list_areas()
    for area in areas:
        if area.name.casefold() == wanted:
            return area.id
    for area in areas:
        name = area.name.casefold()
        if len(name) >= 3 and (name in wanted or wanted in name):
            return area.id
    return None


def _names_schema(
    hass: HomeAssistant,
    num_rooms: int,
    num_co2: int,
    num_rf: int,
    options: Mapping[str, Any],
    *,
    suggest_areas: bool = False,
) -> vol.Schema:
    """Form for room and external sensor names, room areas and sensor-to-room
    assignment. Names already stored in `options` are the suggestions; rooms
    without a stored name get the defaults."""
    existing_rooms = options.get(CONF_ROOM_NAMES, [])
    existing_room_areas = options.get(CONF_ROOM_AREAS, [])
    existing_co2 = options.get(CONF_CO2_NAMES, [])
    existing_rf = options.get(CONF_RF_NAMES, [])
    existing_co2_rooms = options.get(CONF_CO2_ROOMS, [])
    existing_rf_rooms = options.get(CONF_RF_ROOMS, [])
    existing_co2_ents = options.get(CONF_ROOM_CO2_ENTITIES, [])
    existing_rf_ents = options.get(CONF_ROOM_RF_ENTITIES, [])

    # Empty stored name = this room slot is not installed (skipped).
    room_labels = [
        existing_rooms[i] if i < len(existing_rooms) else _default_room_name(i + 1)
        for i in range(num_rooms)
    ]
    no_room_label = (
        "Zentral (kein Raum)"
        if (hass.config.language or "").startswith("de")
        else "Central (no room)"
    )
    room_select_options = [
        selector.SelectOptionDict(value=_NO_ROOM, label=no_room_label)
    ] + [
        selector.SelectOptionDict(value=str(i), label=room_labels[i])
        for i in range(num_rooms)
        if room_labels[i]
    ]

    def room_default(assignment: list[int | None], i: int) -> str:
        if i >= len(assignment) or assignment[i] is None:
            return _NO_ROOM
        room_index = assignment[i]
        if room_index >= num_rooms or not room_labels[room_index]:
            return _NO_ROOM
        return str(room_index)

    fields: dict[Any, Any] = {}
    for i in range(num_rooms):
        fields[
            vol.Optional(f"room_{i + 1}", description={"suggested_value": room_labels[i]})
        ] = str
        if i < len(existing_room_areas):
            area_default = existing_room_areas[i]
        elif suggest_areas:
            area_default = _suggest_area(hass, room_labels[i])
        else:
            area_default = None
        fields[
            vol.Optional(f"room_{i + 1}_area", description={"suggested_value": area_default})
        ] = selector.AreaSelector()
        # Own sensors per room live in a collapsed section so the form stays short.
        fields[vol.Required(f"room_{i + 1}_sensors")] = section(
            vol.Schema(
                {
                    vol.Optional(
                        "co2_entity",
                        description={"suggested_value": existing_co2_ents[i] if i < len(existing_co2_ents) else None},
                    ): selector.EntitySelector(
                        selector.EntitySelectorConfig(domain="sensor", device_class="carbon_dioxide")
                    ),
                    vol.Optional(
                        "rf_entity",
                        description={"suggested_value": existing_rf_ents[i] if i < len(existing_rf_ents) else None},
                    ): selector.EntitySelector(
                        selector.EntitySelectorConfig(domain="sensor", device_class="humidity")
                    ),
                }
            ),
            {"collapsed": True},
        )
    for i in range(num_co2):
        default = existing_co2[i] if i < len(existing_co2) else f"CO2-Sensor {i + 1}"
        fields[vol.Required(f"co2_{i + 1}", default=default)] = str
        fields[
            vol.Required(f"co2_{i + 1}_room", default=room_default(existing_co2_rooms, i))
        ] = selector.SelectSelector(
            selector.SelectSelectorConfig(
                options=room_select_options, mode=selector.SelectSelectorMode.DROPDOWN
            )
        )
    for i in range(num_rf):
        default = existing_rf[i] if i < len(existing_rf) else f"Luftfeuchte-Sensor {i + 1}"
        fields[vol.Required(f"rf_{i + 1}", default=default)] = str
        fields[
            vol.Required(f"rf_{i + 1}_room", default=room_default(existing_rf_rooms, i))
        ] = selector.SelectSelector(
            selector.SelectSelectorConfig(
                options=room_select_options, mode=selector.SelectSelectorMode.DROPDOWN
            )
        )
    return vol.Schema(fields)


def _names_from_input(
    user_input: dict[str, Any], num_rooms: int, num_co2: int, num_rf: int
) -> dict[str, Any]:
    """Options derived from a submitted names form."""

    def parse_room(raw: str) -> int | None:
        return None if raw == _NO_ROOM else int(raw)

    return {
        CONF_ROOM_NAMES: [(user_input.get(f"room_{i + 1}") or "").strip() for i in range(num_rooms)],
        CONF_ROOM_AREAS: [user_input.get(f"room_{i + 1}_area") or None for i in range(num_rooms)],
        CONF_ROOM_CO2_ENTITIES: [(user_input.get(f"room_{i + 1}_sensors") or {}).get("co2_entity") or None for i in range(num_rooms)],
        CONF_ROOM_RF_ENTITIES: [(user_input.get(f"room_{i + 1}_sensors") or {}).get("rf_entity") or None for i in range(num_rooms)],
        CONF_CO2_NAMES: [user_input[f"co2_{i + 1}"] for i in range(num_co2)],
        CONF_RF_NAMES: [user_input[f"rf_{i + 1}"] for i in range(num_rf)],
        CONF_CO2_ROOMS: [parse_room(user_input[f"co2_{i + 1}_room"]) for i in range(num_co2)],
        CONF_RF_ROOMS: [parse_room(user_input[f"rf_{i + 1}_room"]) for i in range(num_rf)],
    }


async def _async_test_connection(
    hass: HomeAssistant,
    params: ModbusTcpParams | ModbusSerialParams,
    unit_id: int,
) -> None:
    """Read one known register to confirm a Proxon FWT is actually answering -
    not just that a TCP port/serial device exists. Raises ProxonModbusError on
    failure."""
    try:
        async with async_get_temporary_unit(hass, params, unit_id) as unit:
            await ProxonModbusHub(unit).async_read_holding_registers(
                REG_DEVICE_DATA_BASE, 1
            )
    except HomeAssistantError as err:
        # e.g. the same serial port is already in use with other line settings
        raise ProxonModbusError(str(err)) from err


class ProxonModbusConfigFlow(ConfigFlow, domain=DOMAIN):
    """Handle a config flow for Proxon FWT."""

    VERSION = 1

    def __init__(self) -> None:
        self._data: dict[str, Any] = {}
        self._options: dict[str, Any] = {}

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """First step: choose how the FWT Modbus gateway is reached."""
        return self.async_show_menu(step_id="user", menu_options=["tcp", "serial"])

    async def async_step_reconfigure(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Change how the FWT Modbus gateway is reached (host, port, serial
        settings, unit ID) without removing and re-adding the integration."""
        return self.async_show_menu(step_id="reconfigure", menu_options=["tcp", "serial"])

    def _current_data(self) -> dict[str, Any]:
        """Existing entry data when reconfiguring (to prefill the form), else {}."""
        if self.source == SOURCE_RECONFIGURE:
            return dict(self._get_reconfigure_entry().data)
        return {}

    async def _async_claim_unique_id(self, unique_id: str) -> None:
        """Abort if another entry already uses this connection. When
        reconfiguring, the entry's own unique id is allowed (and is replaced
        by the new one on success)."""
        if self.source == SOURCE_RECONFIGURE:
            own_id = self._get_reconfigure_entry().entry_id
            if any(
                entry.unique_id == unique_id and entry.entry_id != own_id
                for entry in self._async_current_entries(include_ignore=False)
            ):
                raise AbortFlow("already_configured")
            return
        await self.async_set_unique_id(unique_id)
        self._abort_if_unique_id_configured()

    def _async_finish_reconfigure(self, unique_id: str) -> ConfigFlowResult:
        entry = self._get_reconfigure_entry()
        # A running entry is reloaded by its update listener. One that could not connect has no listener yet
        # and is reloaded here, so the new address is used at once instead of at the next retry.
        title = self._data[CONF_NAME]
        if not entry.update_listeners:
            return self.async_update_reload_and_abort(entry, unique_id=unique_id, data=self._data, title=title)
        # Without a change the listener is not called: confirming the same values still reconnects.
        if (entry.unique_id, entry.title, dict(entry.data)) == (unique_id, title, self._data):
            self.hass.config_entries.async_schedule_reload(entry.entry_id)
        return self.async_update_and_abort(entry, unique_id=unique_id, data=self._data, title=title)

    async def async_step_tcp(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Configure a TCP (Modbus TCP / gateway) connection."""
        errors: dict[str, str] = {}
        if user_input is not None:
            # NumberSelector-sourced values come back as float (e.g. 10.0,
            # 502.0) - pymodbus/socket code downstream needs real ints.
            port = int(user_input[CONF_PORT])
            unit_id = int(user_input[CONF_UNIT_ID])

            host = user_input[CONF_HOST].strip()  # the stored host matches the one in the unique id
            unique_id = f"tcp_{host.lower()}_{port}_{unit_id}"
            await self._async_claim_unique_id(unique_id)

            try:
                await _async_test_connection(
                    self.hass,
                    ModbusTcpParams(host=host, port=port),
                    unit_id,
                )
            except ProxonModbusError as err:
                _LOGGER.warning("Proxon FWT connection test failed: %s", err)
                errors["base"] = "cannot_connect"
            except Exception:
                _LOGGER.exception("Unexpected error testing Proxon FWT connection")
                errors["base"] = "unknown"
            else:
                self._data = {
                    CONF_CONNECTION_TYPE: CONNECTION_TYPE_TCP,
                    CONF_NAME: user_input[CONF_NAME],
                    CONF_HOST: host,
                    CONF_PORT: port,
                    CONF_UNIT_ID: unit_id,
                }
                if self.source == SOURCE_RECONFIGURE:
                    return self._async_finish_reconfigure(unique_id)
                return await self.async_step_rooms()

        d = self._current_data()
        schema = vol.Schema(
            {
                vol.Required(CONF_NAME, default=d.get(CONF_NAME, DEFAULT_NAME)): str,
                vol.Required(CONF_HOST, default=d.get(CONF_HOST, vol.UNDEFINED)): str,
                vol.Required(
                    CONF_PORT, default=d.get(CONF_PORT, DEFAULT_TCP_PORT)
                ): selector.NumberSelector(
                    selector.NumberSelectorConfig(min=1, max=65535, mode="box")
                ),
                vol.Required(
                    CONF_UNIT_ID, default=d.get(CONF_UNIT_ID, DEFAULT_UNIT_ID)
                ): selector.NumberSelector(
                    selector.NumberSelectorConfig(min=1, max=247, mode="box")
                ),
            }
        )
        return self.async_show_form(step_id="tcp", data_schema=schema, errors=errors)

    async def async_step_serial(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Configure a serial (RTU, USB-to-serial) connection."""
        errors: dict[str, str] = {}
        if user_input is not None:
            # NumberSelector/SelectSelector-sourced values come back as
            # float or str (e.g. 10.0, "9600") - pymodbus/pyserial need
            # real ints.
            baudrate = int(user_input[CONF_BAUDRATE])
            bytesize = int(user_input[CONF_BYTESIZE])
            stopbits = int(user_input[CONF_STOPBITS])
            unit_id = int(user_input[CONF_UNIT_ID])

            unique_id = f"serial_{user_input[CONF_SERIAL_PORT]}_{unit_id}"
            await self._async_claim_unique_id(unique_id)

            try:
                await _async_test_connection(
                    self.hass,
                    ModbusSerialParams(
                        device=user_input[CONF_SERIAL_PORT],
                        baudrate=baudrate,
                        bytesize=bytesize,
                        parity=user_input[CONF_PARITY],
                        stopbits=stopbits,
                    ),
                    unit_id,
                )
            except ProxonModbusError as err:
                _LOGGER.warning("Proxon FWT connection test failed: %s", err)
                errors["base"] = "cannot_connect"
            except Exception:
                _LOGGER.exception("Unexpected error testing Proxon FWT connection")
                errors["base"] = "unknown"
            else:
                self._data = {
                    CONF_CONNECTION_TYPE: CONNECTION_TYPE_SERIAL,
                    CONF_NAME: user_input[CONF_NAME],
                    CONF_SERIAL_PORT: user_input[CONF_SERIAL_PORT],
                    CONF_BAUDRATE: baudrate,
                    CONF_BYTESIZE: bytesize,
                    CONF_PARITY: user_input[CONF_PARITY],
                    CONF_STOPBITS: stopbits,
                    CONF_UNIT_ID: unit_id,
                }
                if self.source == SOURCE_RECONFIGURE:
                    return self._async_finish_reconfigure(unique_id)
                return await self.async_step_rooms()

        d = self._current_data()
        schema = vol.Schema(
            {
                vol.Required(CONF_NAME, default=d.get(CONF_NAME, DEFAULT_NAME)): str,
                vol.Required(
                    CONF_SERIAL_PORT, default=d.get(CONF_SERIAL_PORT, "/dev/ttyUSB0")
                ): str,
                vol.Required(
                    CONF_BAUDRATE, default=str(d.get(CONF_BAUDRATE, DEFAULT_BAUDRATE))
                ): selector.SelectSelector(
                    selector.SelectSelectorConfig(
                        options=[str(b) for b in BAUDRATES],
                        mode=selector.SelectSelectorMode.DROPDOWN,
                    )
                ),
                vol.Required(
                    CONF_BYTESIZE, default=str(d.get(CONF_BYTESIZE, DEFAULT_BYTESIZE))
                ): selector.SelectSelector(
                    selector.SelectSelectorConfig(
                        options=["5", "6", "7", "8"],
                        mode=selector.SelectSelectorMode.DROPDOWN,
                    )
                ),
                vol.Required(
                    CONF_PARITY, default=d.get(CONF_PARITY, DEFAULT_PARITY)
                ): selector.SelectSelector(
                    selector.SelectSelectorConfig(
                        options=PARITIES, mode=selector.SelectSelectorMode.DROPDOWN
                    )
                ),
                vol.Required(
                    CONF_STOPBITS, default=str(d.get(CONF_STOPBITS, DEFAULT_STOPBITS))
                ): selector.SelectSelector(
                    selector.SelectSelectorConfig(
                        options=["1", "2"], mode=selector.SelectSelectorMode.DROPDOWN
                    )
                ),
                vol.Required(
                    CONF_UNIT_ID, default=d.get(CONF_UNIT_ID, DEFAULT_UNIT_ID)
                ): selector.NumberSelector(
                    selector.NumberSelectorConfig(min=1, max=247, mode="box")
                ),
            }
        )
        return self.async_show_form(step_id="serial", data_schema=schema, errors=errors)

    async def async_step_rooms(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Configure how many rooms and external sensors to create entities for."""
        if user_input is not None:
            num_rooms = int(user_input[CONF_NUM_ROOMS])
            options = {
                CONF_NUM_ROOMS: num_rooms,
                CONF_ROOM_NAMES: [_default_room_name(i) for i in range(1, num_rooms + 1)],
                CONF_NUM_CO2_SENSORS: int(user_input[CONF_NUM_CO2_SENSORS]),
                CONF_CO2_NAMES: [
                    f"CO2-Sensor {i}" for i in range(1, int(user_input[CONF_NUM_CO2_SENSORS]) + 1)
                ],
                CONF_NUM_RF_SENSORS: int(user_input[CONF_NUM_RF_SENSORS]),
                CONF_RF_NAMES: [
                    f"Luftfeuchte-Sensor {i}"
                    for i in range(1, int(user_input[CONF_NUM_RF_SENSORS]) + 1)
                ],
                CONF_SCAN_INTERVAL: int(user_input[CONF_SCAN_INTERVAL]),
                CONF_COOLING_AVAILABLE: bool(user_input[CONF_COOLING_AVAILABLE]),
                CONF_OUTDOOR_SIDE: user_input.get(CONF_OUTDOOR_SIDE, "left"),
            }
            self._options = options
            return await self.async_step_names()

        schema = vol.Schema(
            {
                vol.Required(
                    CONF_NUM_ROOMS, default=DEFAULT_NUM_ROOMS
                ): selector.NumberSelector(
                    selector.NumberSelectorConfig(min=1, max=MAX_ROOMS, mode="box")
                ),
                vol.Required(
                    CONF_NUM_CO2_SENSORS, default=DEFAULT_NUM_CO2_SENSORS
                ): selector.NumberSelector(
                    selector.NumberSelectorConfig(
                        min=0, max=MAX_EXTERNAL_SENSORS, mode="box"
                    )
                ),
                vol.Required(
                    CONF_NUM_RF_SENSORS, default=DEFAULT_NUM_RF_SENSORS
                ): selector.NumberSelector(
                    selector.NumberSelectorConfig(
                        min=0, max=MAX_EXTERNAL_SENSORS, mode="box"
                    )
                ),
                vol.Required(
                    CONF_SCAN_INTERVAL, default=DEFAULT_SCAN_INTERVAL
                ): selector.NumberSelector(
                    selector.NumberSelectorConfig(
                        min=5, max=3600, unit_of_measurement="s", mode="box"
                    )
                ),
                vol.Required(
                    CONF_COOLING_AVAILABLE, default=DEFAULT_COOLING_AVAILABLE
                ): selector.BooleanSelector(),
                vol.Required(CONF_OUTDOOR_SIDE, default="left"): selector.SelectSelector(
                    selector.SelectSelectorConfig(
                        options=["left", "right"],
                        translation_key="outdoor_side",
                        mode=selector.SelectSelectorMode.DROPDOWN,
                    )
                ),
            }
        )
        return self.async_show_form(step_id="rooms", data_schema=schema)

    async def async_step_names(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Last setup step: names and areas of the rooms (the usual names are
        prefilled) and names/rooms of the external sensors."""
        o = self._options
        counts = (o[CONF_NUM_ROOMS], o[CONF_NUM_CO2_SENSORS], o[CONF_NUM_RF_SENSORS])
        if user_input is not None:
            return self.async_create_entry(
                title=self._data[CONF_NAME],
                data=self._data,
                options={**o, **_names_from_input(user_input, *counts)},
            )
        return self.async_show_form(
            step_id="names",
            data_schema=_names_schema(self.hass, *counts, o, suggest_areas=True),
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> ProxonModbusOptionsFlow:
        return ProxonModbusOptionsFlow()

    @classmethod
    @callback
    def async_get_supported_subentry_types(
        cls, config_entry: ConfigEntry
    ) -> dict[str, type[ConfigSubentryFlow]]:
        return {SUBENTRY_TYPE_TWWP: TwwpSubentryFlow}


class ProxonModbusOptionsFlow(OptionsFlow):
    """Options flow: room count/names, external sensors, scan interval."""

    def __init__(self) -> None:
        self._pending: dict[str, Any] = {}

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        options = self.config_entry.options

        if user_input is not None:
            self._pending = {
                CONF_NUM_ROOMS: int(user_input[CONF_NUM_ROOMS]),
                CONF_NUM_CO2_SENSORS: int(user_input[CONF_NUM_CO2_SENSORS]),
                CONF_NUM_RF_SENSORS: int(user_input[CONF_NUM_RF_SENSORS]),
                CONF_SCAN_INTERVAL: int(user_input[CONF_SCAN_INTERVAL]),
                CONF_COOLING_AVAILABLE: bool(user_input[CONF_COOLING_AVAILABLE]),
                CONF_OUTDOOR_SIDE: user_input.get(CONF_OUTDOOR_SIDE, "left"),
                CONF_POWER_ENTITY: user_input.get(CONF_POWER_ENTITY) or None,
                CONF_OUTDOOR_ENTITY: user_input.get(CONF_OUTDOOR_ENTITY) or None,
                CONF_ENERGY_ENTITY: user_input.get(CONF_ENERGY_ENTITY) or None,
                CONF_PTC_POWER_ENTITY: user_input.get(CONF_PTC_POWER_ENTITY) or None,
                CONF_PTC_ENERGY_ENTITY: user_input.get(CONF_PTC_ENERGY_ENTITY) or None,
                CONF_FILTER_INTERVAL: int(user_input.get(CONF_FILTER_INTERVAL, DEFAULT_FILTER_INTERVAL)),
                CONF_RECIRC_FILTER: bool(user_input.get(CONF_RECIRC_FILTER, DEFAULT_RECIRC_FILTER)),
                CONF_BOOST_MINUTES: int(user_input.get(CONF_BOOST_MINUTES, DEFAULT_BOOST_MINUTES)),
            }
            return await self.async_step_names()

        schema = vol.Schema(
            {
                vol.Required(
                    CONF_NUM_ROOMS,
                    default=options.get(CONF_NUM_ROOMS, DEFAULT_NUM_ROOMS),
                ): selector.NumberSelector(
                    selector.NumberSelectorConfig(min=1, max=MAX_ROOMS, mode="box")
                ),
                vol.Required(
                    CONF_NUM_CO2_SENSORS,
                    default=options.get(CONF_NUM_CO2_SENSORS, DEFAULT_NUM_CO2_SENSORS),
                ): selector.NumberSelector(
                    selector.NumberSelectorConfig(
                        min=0, max=MAX_EXTERNAL_SENSORS, mode="box"
                    )
                ),
                vol.Required(
                    CONF_NUM_RF_SENSORS,
                    default=options.get(CONF_NUM_RF_SENSORS, DEFAULT_NUM_RF_SENSORS),
                ): selector.NumberSelector(
                    selector.NumberSelectorConfig(
                        min=0, max=MAX_EXTERNAL_SENSORS, mode="box"
                    )
                ),
                vol.Required(
                    CONF_SCAN_INTERVAL,
                    default=options.get(CONF_SCAN_INTERVAL, DEFAULT_SCAN_INTERVAL),
                ): selector.NumberSelector(
                    selector.NumberSelectorConfig(
                        min=5, max=3600, unit_of_measurement="s", mode="box"
                    )
                ),
                vol.Required(
                    CONF_COOLING_AVAILABLE,
                    default=options.get(CONF_COOLING_AVAILABLE, DEFAULT_COOLING_AVAILABLE),
                ): selector.BooleanSelector(),
                vol.Required(
                    CONF_OUTDOOR_SIDE,
                    default=options.get(CONF_OUTDOOR_SIDE, "left"),
                ): selector.SelectSelector(
                    selector.SelectSelectorConfig(
                        options=["left", "right"],
                        translation_key="outdoor_side",
                        mode=selector.SelectSelectorMode.DROPDOWN,
                    )
                ),
                vol.Required(
                    CONF_FILTER_INTERVAL,
                    default=options.get(CONF_FILTER_INTERVAL, DEFAULT_FILTER_INTERVAL),
                ): selector.NumberSelector(
                    selector.NumberSelectorConfig(
                        min=30, max=730, unit_of_measurement="d", mode="box"
                    )
                ),
                vol.Required(
                    CONF_RECIRC_FILTER,
                    default=options.get(CONF_RECIRC_FILTER, DEFAULT_RECIRC_FILTER),
                ): selector.BooleanSelector(),
                vol.Required(
                    CONF_BOOST_MINUTES,
                    default=options.get(CONF_BOOST_MINUTES, DEFAULT_BOOST_MINUTES),
                ): selector.NumberSelector(
                    selector.NumberSelectorConfig(
                        min=5, max=120, unit_of_measurement="min", mode="box"
                    )
                ),
                vol.Optional(
                    CONF_POWER_ENTITY,
                    description={"suggested_value": options.get(CONF_POWER_ENTITY)},
                ): selector.EntitySelector(
                    selector.EntitySelectorConfig(domain="sensor", device_class="power")
                ),
                vol.Optional(
                    CONF_ENERGY_ENTITY,
                    description={"suggested_value": options.get(CONF_ENERGY_ENTITY)},
                ): selector.EntitySelector(
                    selector.EntitySelectorConfig(domain="sensor", device_class="energy")
                ),
                vol.Optional(
                    CONF_PTC_POWER_ENTITY,
                    description={"suggested_value": options.get(CONF_PTC_POWER_ENTITY)},
                ): selector.EntitySelector(
                    selector.EntitySelectorConfig(domain="sensor", device_class="power")
                ),
                vol.Optional(
                    CONF_PTC_ENERGY_ENTITY,
                    description={"suggested_value": options.get(CONF_PTC_ENERGY_ENTITY)},
                ): selector.EntitySelector(
                    selector.EntitySelectorConfig(domain="sensor", device_class="energy")
                ),
                vol.Optional(
                    CONF_OUTDOOR_ENTITY,
                    description={"suggested_value": options.get(CONF_OUTDOOR_ENTITY)},
                ): selector.EntitySelector(
                    selector.EntitySelectorConfig(domain="sensor", device_class="temperature")
                ),
            }
        )
        return self.async_show_form(step_id="init", data_schema=schema)
    async def async_step_names(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Let the user (re)name every room and external sensor, assign rooms to
        areas and external sensors to rooms."""
        p = self._pending
        counts = (p[CONF_NUM_ROOMS], p[CONF_NUM_CO2_SENSORS], p[CONF_NUM_RF_SENSORS])
        if user_input is not None:
            return self.async_create_entry(
                title="", data={**p, **_names_from_input(user_input, *counts)}
            )
        return self.async_show_form(
            step_id="names",
            data_schema=_names_schema(self.hass, *counts, self.config_entry.options),
        )


CONF_TWWP_NAME = "name"
DEFAULT_TWWP_NAME = "Trinkwasser-Wärmepumpe"


def _twwp_schema() -> vol.Schema:
    """Form of the hot water heat pump (TWWP): entities and thresholds."""
    switch = selector.EntitySelector(selector.EntitySelectorConfig(domain="switch"))
    temperature = selector.EntitySelector(
        selector.EntitySelectorConfig(domain="sensor", device_class="temperature")
    )
    power = selector.EntitySelector(
        selector.EntitySelectorConfig(domain="sensor", device_class="power")
    )

    def number(minimum: float, maximum: float, step: float, unit: str | None = None):
        return selector.NumberSelector(
            selector.NumberSelectorConfig(
                **number_config(minimum, maximum, step, unit), mode=selector.NumberSelectorMode.BOX
            )
        )

    return vol.Schema(
        {
            vol.Required(CONF_TWWP_NAME, default=DEFAULT_TWWP_NAME): str,
            vol.Required(CONF_ENABLE_SWITCH): switch,
            vol.Required(CONF_ENABLE_PV_SWITCH): switch,
            vol.Required(CONF_WATER): temperature,
            vol.Required(CONF_OUTER): temperature,
            vol.Required(CONF_PV_POWER): power,
            vol.Required(CONF_PV_POWER_AVG): power,
            vol.Optional(CONF_BRIGHTNESS): selector.EntitySelector(
                selector.EntitySelectorConfig(domain="sensor")
            ),
            vol.Optional(CONF_TWWP_POWER): power,
            vol.Optional(CONF_TWWP_ENERGY): selector.EntitySelector(
                selector.EntitySelectorConfig(domain="sensor", device_class="energy")
            ),
            vol.Required(CONF_PV_THRESHOLD, default=DEFAULT_PV_THRESHOLD): number(0, 20000, 100, "W"),
            vol.Required(CONF_FROST_BELOW, default=DEFAULT_FROST_BELOW): number(-20, 20, 0.5, "°C"),
            vol.Required(CONF_PV_MIN_OUTER, default=DEFAULT_PV_MIN_OUTER): number(-20, 30, 0.5, "°C"),
            vol.Required(CONF_NIGHT_BELOW, default=DEFAULT_NIGHT_BELOW): number(0, 100000, 1),
            vol.Required(CONF_DAY_ABOVE, default=DEFAULT_DAY_ABOVE): number(0, 100000, 1),
            vol.Required(CONF_TWWP_MIN_ON, default=DEFAULT_LOCK_MINUTES): number(0, MAX_LOCK_MINUTES, 1, "min"),
            vol.Required(CONF_TWWP_MIN_OFF, default=DEFAULT_LOCK_MINUTES): number(0, MAX_LOCK_MINUTES, 1, "min"),
        }
    )


def twwp_errors(data: dict[str, Any]) -> dict[str, str]:
    """Contradictions in the TWWP form that would make the controller misbehave."""
    errors: dict[str, str] = {}
    if data.get(CONF_ENABLE_SWITCH) and data.get(CONF_ENABLE_SWITCH) == data.get(CONF_ENABLE_PV_SWITCH):
        errors[CONF_ENABLE_PV_SWITCH] = "same_enable_switch"  # two decisions would fight over one switch
    if float(data.get(CONF_NIGHT_BELOW, DEFAULT_NIGHT_BELOW)) > float(data.get(CONF_DAY_ABOVE, DEFAULT_DAY_ABOVE)):
        errors[CONF_NIGHT_BELOW] = "night_above_day"  # night and day would apply at the same brightness
    return errors


class TwwpSubentryFlow(ConfigSubentryFlow):
    """Add or change a hot water heat pump (TWWP).

    The heat pump is not a Modbus device: its enable switches and sensors belong
    to other integrations and are chosen here. The controller starts in dry
    run mode; the "Control active" switch of the device lets it take over.
    """

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        return await self._async_step_form("user", user_input)

    async def async_step_reconfigure(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        return await self._async_step_form("reconfigure", user_input)

    async def _async_step_form(
        self, step_id: str, user_input: dict[str, Any] | None
    ) -> SubentryFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            data = dict(user_input)
            errors = twwp_errors(data)
        if user_input is not None and not errors:
            title = data.get(CONF_TWWP_NAME) or DEFAULT_TWWP_NAME
            if self.source == SOURCE_RECONFIGURE:
                return self.async_update_and_abort(
                    self._get_entry(),
                    self._get_reconfigure_subentry(),
                    title=title,
                    data=data,
                )
            return self.async_create_entry(title=title, data=data)

        schema = _twwp_schema()
        suggested = user_input
        if suggested is None and self.source == SOURCE_RECONFIGURE:
            suggested = dict(self._get_reconfigure_subentry().data)
        return self.async_show_form(
            step_id=step_id,
            data_schema=self.add_suggested_values_to_schema(schema, suggested),
            errors=errors,
        )

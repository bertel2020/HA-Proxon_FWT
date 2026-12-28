[← README](../../README.en.md) · [Deutsch](../de/entities.md)

# Entities

Two kinds of devices are created: a **central device** ("Proxon FWT" by default) for whole-unit functions, and **one device per configured room** (named after the room), linked to the central device.

**Central device (central functions):**

- **`sensor.*`** — supply/extract/exhaust/fresh air temperatures, refrigerant-circuit temperatures, outside temperature, compressor speed, power consumption, heat recovery rate, fan speeds, plus a diagnostic "operating mode (full state)" sensor and any configured CO₂/humidity sensors not assigned to a room (see below).
- **`binary_sensor.*`** — bypass state, defrost and preheating (derived), **cooling available** (see below), system/filter messages, heat-pump heating/cooling/continuous-operation flags, and (diagnostic) the remaining "is X currently selectable" capability flags from register 315.
- **`switch.*`** — global cooling enable, fan auto mode, intensive ventilation, **boost ventilation** (with timer) and the optional fan stage restore.
- **`select.*`** — fan stage (Off/1–4), operating mode (Off/Eco summer/Eco winter/Comfort/Furnace) and **preferred stage** (1–4, the stage restored after the heat pump has run; a software-only setting).
- **`button.*`** — **Filter changed**: restarts the age and deadline of the device filter (see [Filter and maintenance](operation.md#filter-and-maintenance)).

**Per room:**

- **`climate.<room>`** — current temperature (register `150+n`), target temperature (read from `180+n`, written to the separate write-only register `200+n`). The settable range follows the device: room 1 (Wohnen) directly 18–30 °C, every other room its mid temperature ±3 °C (whole degrees, within 18–30 °C; without a mid temperature 18–30 °C applies). The mode only reflects the room's PTC element: "Heat" while it is enabled (register 302), otherwise "Off"; changing it sets the PTC enable (register 301). The action shows "Heating" while the PTC element is running (register 300), otherwise "Idle" or "Off".
- **`binary_sensor.*`** — PTC element active (current **state**, register 300).
- **`switch.*`** — PTC element enabled (**enable**, registers 301/302).
- **`sensor.*`** — room temperature (actual temperature, same as the thermostat's `current_temperature` but as a sensor with long-term statistics) setpoint (confirmed, diagnostic; with the attributes `last_sent`, `last_sent_at` and `write_status` = `pending`/`confirmed`/`not_applied`) and mid-room temperature (rooms 2–N, control-panel readback).
- Optionally, one or more **CO₂/humidity sensors**, if assigned to this room from the options flow's names step.

A full table of every entity with a description is further down under [All entities in detail](#all-entities-in-detail).

## Cooling available — a manual setting as the master switch

Register 315 bit 8 is documented as reporting whether the unit supports cooling at all - in practice, that bit has proven unreliable on some units. So there's also a **manual setting** for this ("Cooling available on this unit", initial setup and options flow, default: Yes), acting as a coarse master switch:

- **Yes (default):** the cooling entities are created as normal, and their availability still follows the **live bit** - just like any other mode-dependent control. If the unit's bit reports "no cooling possible" right now, `switch.proxon_fwt_cooling_enabled` and `binary_sensor.proxon_fwt_heat_pump_cooling` go unavailable accordingly - even though the setting itself is Yes.
- **No:** you've decided, independent of the bit, that this unit has no cooling support at all. In that case `switch.proxon_fwt_cooling_enabled`, `binary_sensor.proxon_fwt_heat_pump_cooling`, and `binary_sensor.proxon_fwt_cooling_available` aren't created in the first place (not just "unavailable" - they don't exist).

`binary_sensor.proxon_fwt_cooling_available` (when created) shows the **raw bit value** from register 315 - handy for observing just how reliable that bit actually is on your unit.

Three further controls only make sense in specific operating modes and go **unavailable** outside them too:

| Entity (default name "Proxon FWT") | Available only in |
|---|---|
| `select.proxon_fwt_fan_stage` | Eco summer / Eco winter |
| `switch.proxon_fwt_fan_auto_mode` | Eco summer / Eco winter |
| `switch.proxon_fwt_intensive_ventilation` | Comfort |

An "unavailable" entity still exists (so automations referencing it don't break when you switch modes) but won't accept commands and typically renders greyed-out on a dashboard.

## All entities in detail

The entity ID is derived from the device name plus the entity name (Home Assistant's standard scheme for `has_entity_name` entities). Home Assistant assigns it **once, the first time** each device (central or per room) is set up, and keeps it afterwards - even if you later rename the device or switch the UI language.

The names (and therefore the entity IDs) also depend on **whichever language your Home Assistant interface was running in at setup time**: with HA set to German, you get German-based entity IDs like those in the [German README](../de/entities.md#alle-entities-im-detail) (e.g. `sensor.proxon_fwt_temperatur_zuluft`); with HA set to English, or any other language without its own translation (falls back to English), you get English-based ones like those below (e.g. `sensor.proxon_fwt_supply_air_temperature`). Within one installation this is always consistent, never mixed.

The tables below assume the default device name **"Proxon FWT"** (→ `proxon_fwt`) and an example room **"Wohnen"**. If you picked a different name during setup, your actual entity IDs will look different accordingly - renaming a device in Home Assistant afterwards only changes its display name, not the entity ID it was already assigned.

**Central device — `sensor`**

| Friendly Name | Entity ID | Description |
|---|---|---|
| Supply air temperature | `sensor.proxon_fwt_supply_air_temperature` | Register 100 |
| Extract air temperature | `sensor.proxon_fwt_extract_air_temperature` | Register 101 |
| Exhaust air temperature | `sensor.proxon_fwt_exhaust_air_temperature` | Register 102 |
| Fresh air temperature | `sensor.proxon_fwt_fresh_air_temperature` | Register 103 |
| Temperature before evaporator | `sensor.proxon_fwt_temperature_before_evaporator` | Refrigerant temperature before the evaporator (register 104) |
| Evaporator temperature | `sensor.proxon_fwt_evaporator_temperature` | Refrigerant temperature at the evaporator (register 105) |
| Temperature after preheater | `sensor.proxon_fwt_temperature_after_preheater` | Register 106 |
| Temperature before condenser | `sensor.proxon_fwt_temperature_before_condenser` | Refrigerant temperature before the condenser (register 107) |
| Condenser temperature | `sensor.proxon_fwt_condenser_temperature` | Refrigerant temperature at the condenser (register 108) |
| Compressor temperature | `sensor.proxon_fwt_compressor_temperature` | Register 109 |
| Outside temperature | `sensor.proxon_fwt_outside_temperature` | Register 110 |
| Compressor speed | `sensor.proxon_fwt_compressor_speed` | RPM (register 111) |
| Heat recovery rate | `sensor.proxon_fwt_heat_recovery_rate` | Efficiency of the heat exchanger in % ((extract − before evaporator) / (extract − inlet)), with a corrected inlet while the preheater is on; empty while the summer bypass is open or the temperature difference is too small; with long-term statistics |
| Power consumption | `sensor.proxon_fwt_power_consumption` | Current power draw of the unit in watts (register 113) |
| Supply fan speed | `sensor.proxon_fwt_supply_fan_speed` | RPM (register 114) |
| Extract fan speed | `sensor.proxon_fwt_extract_fan_speed` | RPM (register 115) |
| Operating mode (full state) | `sensor.proxon_fwt_operating_mode_full_state` | Diagnostic enum sensor covering every state register 314 can report, including the three that can't be selected directly (emergency operation, frost protection, commissioning) |
| Device filter age | `sensor.proxon_fwt_device_filter_age` | Days since the last filter change (counted by the integration, kept across restarts). Attributes: time of the change and of the filter message |
| Days until forced shutdown | `sensor.proxon_fwt_days_until_forced_shutdown` | Days left after the unit reported the filter change (21-day deadline); otherwise "unknown" |
| Device filter operating hours | `sensor.proxon_fwt_device_filter_operating_hours` | Operating hours since the last change |
| Recirculation filter operating hours | `sensor.proxon_fwt_recirculation_filter_operating_hours` | Only present if a recirculation filter is set in the options |
| Heat pump runtime today / total | `sensor.proxon_fwt_heat_pump_runtime_today`, `…_total` | Heat pump runtime in hours, counted by the integration (the total with long-term statistics) |
| Heat pump starts today / total | `sensor.proxon_fwt_heat_pump_starts_today`, `…_total` | Number of compressor starts |
| Write status | `sensor.proxon_fwt_write_status` | Diagnostic: "OK", "Pending" (a written value waits for the unit's confirmation) or "Not applied" (until a later write is confirmed). The `writes` attribute lists the last write per register |
| Last write error | `sensor.proxon_fwt_last_write_error` | Diagnostic: most recent failed write (register, value, reason). Attributes `last_not_applied`, `last_not_applied_at`, `not_applied_count`: writes the unit accepted but did not confirm within 30 s |
| *(custom name)* | `sensor.proxon_fwt_<name>` | CO₂ sensor(s), in ppm, if configured and not assigned to a room (register 350+n) |
| *(custom name)* | `sensor.proxon_fwt_<name>` | Humidity sensor(s), in % RH, if configured and not assigned to a room (register 360+n) |

**Central device — `binary_sensor`**

| Friendly Name | Entity ID | Description |
|---|---|---|
| Bypass active | `binary_sensor.proxon_fwt_bypass_active` | Whether the bypass damper is currently open (register 112) |
| Defrost | `binary_sensor.proxon_fwt_defrost` | Derived, as it cannot be read: bypass open, compressor running, fresh air below 10 °C, not cooling |
| Preheating active | `binary_sensor.proxon_fwt_preheating_active` | Derived: supply fan running and the air after the preheater is at least 5 K warmer than the fresh air |
| Cooling available | `binary_sensor.proxon_fwt_cooling_available` | Raw diagnostic bit from register 315 (bit 8) - see [Cooling available](#cooling-available--a-manual-setting-as-the-master-switch) above; only present when "Cooling available on this unit" = Yes |
| System error | `binary_sensor.proxon_fwt_system_error` | Aggregate error flag (register 380, bit 0) |
| Device filter | `binary_sensor.proxon_fwt_device_filter` | Device filter change due (register 380, bit 2) |
| Recirculation filter | `binary_sensor.proxon_fwt_recirculation_filter` | Recirculation filter change due (register 380, bit 3) |
| Heat pump heating | `binary_sensor.proxon_fwt_heat_pump_heating` | Heat pump is currently in heating mode (register 380, bit 4) |
| Heat pump cooling | `binary_sensor.proxon_fwt_heat_pump_cooling` | Heat pump is currently in cooling mode (register 380, bit 5); only present when "Cooling available on this unit" = Yes, and even then unavailable whenever the unit itself (register 315, bit 8) currently reports no cooling |
| Heat pump continuous operation | `binary_sensor.proxon_fwt_heat_pump_continuous_operation` | Heat pump running continuously (register 380, bit 6) |
| Mode change possible | `binary_sensor.proxon_fwt_mode_change_possible` | Diagnostic "is X currently selectable" flag, live from register 315, bit 0 |
| Fan stage off selectable | `binary_sensor.proxon_fwt_fan_stage_off_selectable` | Register 315, bit 1 |
| Fan stage 1 selectable | `binary_sensor.proxon_fwt_fan_stage_1_selectable` | Register 315, bit 2 |
| Fan stage 2 selectable | `binary_sensor.proxon_fwt_fan_stage_2_selectable` | Register 315, bit 3 |
| Fan stage 3 selectable | `binary_sensor.proxon_fwt_fan_stage_3_selectable` | Register 315, bit 4 |
| Fan stage 4 selectable | `binary_sensor.proxon_fwt_fan_stage_4_selectable` | Register 315, bit 5 |
| Fan auto mode selectable | `binary_sensor.proxon_fwt_fan_auto_mode_selectable` | Register 315, bit 6 |
| Intensive ventilation selectable | `binary_sensor.proxon_fwt_intensive_ventilation_selectable` | Register 315, bit 7 |

**Central device — `switch`**

| Friendly Name | Entity ID | Description |
|---|---|---|
| Cooling enabled | `switch.proxon_fwt_cooling_enabled` | Toggles the global cooling enable (register 305 write / 306 read); only present when "Cooling available on this unit" = Yes, and even then unavailable whenever the unit itself (register 315, bit 8) currently reports no cooling |
| Fan auto mode | `switch.proxon_fwt_fan_auto_mode` | Toggles automatic fan-stage control (registers 309/310); available only in Eco summer/winter |
| Intensive ventilation | `switch.proxon_fwt_intensive_ventilation` | Toggles intensive ventilation (registers 311/312); available only in Comfort mode |
| Boost ventilation | `switch.proxon_fwt_boost_ventilation` | Highest fan level for the duration set in the options, then the integration restores the previous state itself (see [Boost ventilation](operation.md#boost-ventilation)) |
| Restore fan stage after heat pump | `switch.proxon_fwt_restore_fan_stage_after_heat_pump` | Software only, off by default: remembers the stage chosen while the heat pump idles and sets it back after each run |

**Central device — `select`**

| Friendly Name | Entity ID | Description |
|---|---|---|
| Fan stage | `select.proxon_fwt_fan_stage` | Selects fan stage Off/1-4 (register 307 write / 308 read); available only in Eco summer/winter |
| Operating mode | `select.proxon_fwt_operating_mode` | Selects operating mode Off/Eco summer/Eco winter/Comfort/Furnace (register 313 write / 314 read) |
| Preferred fan stage | `select.proxon_fwt_preferred_fan_stage` | The fan stage 1–4 restored after the heat pump has run (software only, writes nothing to the unit); otherwise learned from the stage chosen last |

**Central device — `button`**

| Friendly name | Entity ID | Description |
|---|---|---|
| Filter changed | `button.proxon_fwt_filter_changed` | Tells the integration the filter was replaced: age and deadline start over |

**Per room device** (example room "Wohnen")

| Friendly Name | Entity ID | Description |
|---|---|---|
| Wohnen (room name, `climate`) | `climate.wohnen` | Actual temperature (register 150+n) and target temperature (read from 180+n, written to 200+n), 18–30 °C slider (room 1) or mid temperature ±3 °C. Mode "Heat"/"Off" = PTC enabled or not (settable), action "Heating" while the PTC element is running |
| PTC element active | `binary_sensor.wohnen_ptc_element_active` | Current **state** of this room's electric reheater element (register 300, bit n) |
| PTC element enabled | `switch.wohnen_ptc_element_enabled` | **Enable** for this room's electric reheater element (register 301 write / 302 read, bit n) |
| Room temperature | `sensor.wohnen_room_temperature` | Actual temperature of the room (register 150+n), same as on the thermostat |
| Setpoint (confirmed) | `sensor.wohnen_setpoint_confirmed` | Diagnostic: setpoint confirmed by the device (register 180+n), same as on the thermostat |
| Mid-room temperature | `sensor.wohnen_mid_room_temperature` | Readback from the room's control panel (register 220+n, rooms 2-N only) |
| *(custom name)* | `sensor.wohnen_<name>` | CO₂ or humidity sensor, if assigned to this room from the options flow |

**Hot water heat pump: legionella protection** (example name "Hot water"; see [Operation](operation.md#legionella-protection-hot-water-heat-pump))

| Friendly name | Entity ID | Description |
|---|---|---|
| Legionella protection | `switch.hot_water_legionella_protection` | Switches the function on or off (off by default) |
| Legionella protection interval | `number.hot_water_legionella_protection_interval` | 7–90 days, default 30 |
| Legionella protection temperature | `number.hot_water_legionella_protection_temperature` | 55–65 °C, default 60 |
| Legionella protection hold time | `number.hot_water_legionella_protection_hold_time` | 10–180 min, default 60 |
| Start legionella protection | `button.hot_water_start_legionella_protection` | Starts a run now; only with the function on and the control active, not below the frost limit |
| Cancel legionella protection | `button.hot_water_cancel_legionella_protection` | Ends the current run |
| Legionella protection status | `sensor.hot_water_legionella_protection_status` | Off, Ready, Due, Too cold, Heating up, Holding the temperature or Not reached |
| Legionella protection last reached | `sensor.hot_water_legionella_protection_last_reached` | When the temperature was last held long enough, in whatever program; also with the function off |

Once a run is heating, the water heater and the program of the heat pump show "Legionella protection" too, not yet while it waits for the minimum pause.

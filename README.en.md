<p align="center">
  <img src="https://raw.githubusercontent.com/bertel2020/HA-Proxon_FWT/main/brands/logo.png" alt="Proxon FWT" width="160">
</p>

<h1 align="center">Proxon FWT (Modbus)</h1>

<p align="center">
  Home Assistant integration for the Proxon FWT heat-recovery ventilation unit – via Modbus TCP or RTU, fully configurable from the UI.
</p>

<p align="center">
  <a href="https://github.com/hacs/integration"><img src="https://img.shields.io/badge/HACS-Custom-41BDF5.svg" alt="HACS Custom"></a>
  <a href="https://www.home-assistant.io/"><img src="https://img.shields.io/badge/Home%20Assistant-Custom%20Integration-18BCF2.svg?logo=home-assistant&logoColor=white" alt="Home Assistant"></a>
  <a href="https://github.com/bertel2020/HA-Proxon_FWT/releases"><img src="https://img.shields.io/github/v/release/bertel2020/HA-Proxon_FWT?sort=semver&include_prereleases" alt="Release"></a>
  <a href="https://github.com/bertel2020/HA-Proxon_FWT/actions/workflows/hassfest.yaml"><img src="https://github.com/bertel2020/HA-Proxon_FWT/actions/workflows/hassfest.yaml/badge.svg" alt="hassfest"></a>
  <a href="https://github.com/bertel2020/HA-Proxon_FWT/actions/workflows/hacs.yaml"><img src="https://github.com/bertel2020/HA-Proxon_FWT/actions/workflows/hacs.yaml/badge.svg" alt="HACS"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/bertel2020/HA-Proxon_FWT" alt="License"></a>
</p>

<p align="center">
  <a href="https://buymeacoffee.com/bertel2020"><img src="https://img.shields.io/badge/Buy%20Me%20a%20Coffee-support-FFDD00?logo=buy-me-a-coffee&logoColor=black" alt="Buy Me a Coffee"></a>
  <a href="https://ko-fi.com/bertel2020"><img src="https://img.shields.io/badge/Ko--fi-support-FF5E5B?logo=ko-fi&logoColor=white" alt="Ko-fi"></a>
  <a href="https://paypal.me/RobertoMartins"><img src="https://img.shields.io/badge/PayPal-donate-00457C?logo=paypal&logoColor=white" alt="PayPal"></a>
</p>

<p align="center"><em><a href="README.md">🇩🇪 Deutsche Version</a></em></p>

A UI-configurable Home Assistant custom integration for the **Proxon FWT - Frischluftwärmetechnik** ventilation unit (**FWT 1.0** with the **Modbus module**), talking Modbus to its **FWT Modbus gateway**. It uses a proper config-entry integration: a config flow, a shared `DataUpdateCoordinator`, and typed entities (`climate`, `sensor`, `binary_sensor`, `switch`, `select`) — built on Home Assistant's [modernized Modbus architecture](https://developers.home-assistant.io/blog/2026/07/05/modernizing-modbus/) (config-entry setup instead of hand-written YAML register maps, the connection is a shared unit provided by the `modbus` integration, entity-description-driven platforms).

Both transports are supported:
- **Modbus TCP** — the gateway reachable over the network (e.g. `192.168.x.x:502`).
- **Modbus RTU** — a direct USB-to-serial (RS-485) connection, e.g. `/dev/ttyUSB0`.

## Requirements

- A **Proxon FWT 1.0** with the **Modbus module** (the FWT Modbus gateway). The integration is built for this unit and its register map; other devices or generations are not supported.
- Home Assistant **2026.9.0** or newer (the integration uses Home Assistant's `modbus` integration for the connection).

**Different Proxon generation?** This integration is for the FWT 1.0 with the Modbus Bridge. For the FWT 2.0 (FWT 3.0 untested) there is [Proxon Control](https://github.com/Olf1337/ha-proxon-control) by Olf1337, which connects the way the Proxon app does (device ID and password, locally on your network).

## Installation

### Via HACS (recommended)

[![Open the HACS repository in My Home Assistant](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=bertel2020&repository=HA-Proxon_FWT&category=integration)
[![Add Proxon FWT (Modbus) via My Home Assistant](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=proxon_modbus)

1. Use the first button to open the Proxon FWT repository in HACS.
2. Download **Proxon FWT (Modbus)** and restart Home Assistant.
3. Use the second button to add the integration. Alternatively, in Home
   Assistant open **Settings → Devices & Services → Add Integration →
   Proxon FWT (Modbus)**.

If the first button doesn't work, add `https://github.com/bertel2020/HA-Proxon_FWT`
under HACS → **Integrations → Custom repositories** with category
**Integration**.

### Manual

Copy the `custom_components/proxon_modbus` directory to
`/config/custom_components/proxon_modbus` and restart Home Assistant.

## Setup

Settings → Devices & Services → Add Integration → **Proxon FWT (Modbus)**.

1. Choose **Network (Modbus TCP)** or **USB / RS-485 (Modbus RTU)**.
   - TCP: host/IP, port (default `502`), Modbus unit ID (default `10`).
   - RTU: serial device path, baud rate (default `9600`), data bits (`8`), parity (default `E`/Even), stop bits (`1`), Modbus unit ID.
2. Choose how many rooms (1–16) and external CO₂/humidity sensors (0–5) to create entities for, whether the unit supports **cooling at all** (see below), and which **side the outdoor air** is on (fresh and exhaust air; this turns the diagram in the card and panel).
3. **Name the rooms:** the next step shows a name field and an optional Home Assistant **area** for every room. The names that already exist are suggested (for an existing setup the current ones), along with an area of the same name. An empty room name skips a room that is not installed. CO₂/humidity sensors can be assigned to a room here, too.
4. Later, open the same form again with the integration's **Configure** button (Options) to change the counts, polling interval, cooling availability, outdoor side, filter interval (in days, default 180), an optional recirculation filter, the default duration of the boost ventilation (30 minutes) and own power and outdoor temperature sensors (and, in the names step, own CO₂/humidity sensors per room), without re-adding the integration. Host, port, serial parameters and unit ID can be changed via ⋮ → **Reconfigure**.

## Entities

Two kinds of devices are created: a **central device** ("Proxon FWT" by default) for whole-unit functions, and **one device per configured room** (named after the room), linked to the central device.

**Central device (central functions):**

- **`sensor.*`** — supply/extract/exhaust/fresh air temperatures, refrigerant-circuit temperatures, outside temperature, compressor speed, power consumption, heat recovery rate, fan speeds, plus a diagnostic "operating mode (full state)" sensor and any configured CO₂/humidity sensors not assigned to a room (see below).
- **`binary_sensor.*`** — bypass state, defrost and preheating (derived), **cooling available** (see below), system/filter messages, heat-pump heating/cooling/continuous-operation flags, and (diagnostic) the remaining "is X currently selectable" capability flags from register 315.
- **`switch.*`** — global cooling enable, fan auto mode, intensive ventilation, **boost ventilation** (with timer) and the optional fan stage restore.
- **`select.*`** — fan stage (Off/1–4), operating mode (Off/Eco summer/Eco winter/Comfort/Furnace) and **preferred stage** (1–4, the stage restored after the heat pump has run; a software-only setting).
- **`button.*`** — **Filter changed**: restarts the age and deadline of the device filter (see [Filter and maintenance](#filter-and-maintenance)).

**Per room:**

- **`climate.<room>`** — current temperature (register `150+n`), target temperature (read from `180+n`, written to the separate write-only register `200+n`). The settable range follows the device: room 1 (Wohnen) directly 18–30 °C, every other room its mid temperature ±3 °C (whole degrees, within 18–30 °C; without a mid temperature 18–30 °C applies). The mode only reflects the room's PTC element: "Heat" while it is enabled (register 302), otherwise "Off"; changing it sets the PTC enable (register 301). The action shows "Heating" while the PTC element is running (register 300), otherwise "Idle" or "Off".
- **`binary_sensor.*`** — PTC element active (current **state**, register 300).
- **`switch.*`** — PTC element enabled (**enable**, registers 301/302).
- **`sensor.*`** — room temperature (actual temperature, same as the thermostat's `current_temperature` but as a sensor with long-term statistics) setpoint (confirmed, diagnostic; with the attributes `last_sent`, `last_sent_at` and `write_status` = `pending`/`confirmed`/`not_applied`) and mid-room temperature (rooms 2–N, control-panel readback).
- Optionally, one or more **CO₂/humidity sensors**, if assigned to this room from the options flow's names step.

A full table of every entity with a description is further down under [All entities in detail](#all-entities-in-detail).

### Cooling available — a manual setting as the master switch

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

### All entities in detail

The entity ID is derived from the device name plus the entity name (Home Assistant's standard scheme for `has_entity_name` entities). Home Assistant assigns it **once, the first time** each device (central or per room) is set up, and keeps it afterwards - even if you later rename the device or switch the UI language.

The names (and therefore the entity IDs) also depend on **whichever language your Home Assistant interface was running in at setup time**: with HA set to German, you get German-based entity IDs like those in the [German README](README.md#alle-entities-im-detail) (e.g. `sensor.proxon_fwt_temperatur_zuluft`); with HA set to English, or any other language without its own translation (falls back to English), you get English-based ones like those below (e.g. `sensor.proxon_fwt_supply_air_temperature`). Within one installation this is always consistent, never mixed.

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
| Boost ventilation | `switch.proxon_fwt_boost_ventilation` | Highest fan level for the duration set in the options, then the integration restores the previous state itself (see [Boost ventilation](#boost-ventilation)) |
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

## Filter and maintenance

The device filter is replaced after **180 days** (adjustable in the options). The unit reports the change itself; if it is not done **21 days after that message**, the unit **shuts down by force**. The integration keeps count of both:

- **Device filter age** shows the days since the last change, **Days until forced shutdown** counts down from the message.
- When the unit reports the change, an entry "Replace device filter" appears in Home Assistant under Settings → System → **Repairs**. In the last seven days it is an error, before that a warning.
- After the replacement press **Filter changed** (button or panel). The integration also notices the change by itself when the unit clears the message.
- The unit has **two filter drawers** (fresh air and extract). The "device filter" means both, replace both.
- A **recirculation filter** is purely optional and only shown if it is set in the options.

The counters run inside the integration and survive restarts. On the first start the age is unknown until you press **Filter changed** once or the unit reports a change.

## Boost ventilation

The **Boost ventilation** switch goes to the highest level (intensive ventilation in Comfort mode, otherwise fan stage 4) and **automatically** restores the previous state after the chosen duration, including fan auto mode. The timer runs inside the integration, so it needs neither the panel nor an automation and survives a Home Assistant restart. The switch itself uses the default duration from the options (30 minutes). The service `proxon_modbus.start_boost` with the field `minutes` (5–120) lets you choose the duration per call; the panel offers 15, 30 and 60 minute buttons for it. Switching it on again extends the time. The `until` attribute gives the end. The switch is unavailable when the unit does not allow a highest level in its current operating mode. In the panel it sits in the Operation card.

## Dashboard card

The integration ships its own dashboard card: **`custom:proxon-fwt-card`**. It is loaded automatically when Home Assistant starts, no Lovelace resource is needed. After an update, clear the browser cache or hard-reload the page once.

```yaml
type: custom:proxon-fwt-card
```

<table>
  <tr>
    <td width="33%" valign="top"><img src="docs/card-compact.png" alt="Card, compact preset"></td>
    <td width="33%" valign="top"><img src="docs/card-tabs.png" alt="Card, tabs layout"></td>
    <td width="33%" valign="top"><img src="docs/card-standard.png" alt="Card, standard preset"></td>
  </tr>
</table>

From left: `preset: compact`, `layout: tabs`, `preset: standard` (sample data, German interface).

The card discovers all entities of the integration by itself (via platform and entity key, not fixed entity IDs) and shows:

- **Overview** (`overview`): state of the unit (heating, cooling, idle, off or locked), operating mode and fan stage, and the figures that matter: supply, extract and fresh air, power and (with a PTC sensor) PTC power. Every value opens the dialog of its entity
- **Controls** (`operation`): operating mode (Off, Eco summer, Eco winter, Comfort, Furnace), fan stage (0–4, Auto), intensive ventilation, boost ventilation and the cooling enable. Stages that can't be chosen are greyed out; emergency mode, frost protection and balancing show as a locked state. The controls share one card with the overview
- **System diagram** (`schema`): heat exchanger, fans and refrigerant circuit with all probes; in narrow cards (below 420 px) the simple view with the four air temperatures
- **Rooms** (`rooms`) as tiles or list with a detail view: target/actual, CO₂, humidity, PTC state and enable per room, plus a PTC line (running, enabled, power). A room shows "heating" only while its PTC element is active, otherwise below/above target
- **Hot water** (`hotwater`): only with a hot water heat pump set up. Water temperature with state and program, a scale with the three targets, steppers for minimum, normal and PV, the programs of the last 24 hours and the control switch (automatic or dry run). A tab of its own in the `tabs` layout
- **Maintenance** (`status`): errors, filter with age in days, deadline to the forced shutdown and a "Filter changed" button
- **Refrigerant circuit and drives** (`refrigerant`): circuit temperatures and compressor and fan speeds
- **History**, **runtime** and **energy** (`history`, `runtime`, `energy`)

**Alerts** (emergency mode, frost protection, system error, filter due, write errors) always show on top as soon as something is wrong.

**Presets** (`preset`): `compact` (overview and controls in one card), `standard` (plus diagram, rooms, hot water and maintenance; the default for new cards) and `all` (plus refrigerant circuit, history, runtime, energy). **Tabs:** `layout: tabs` shows the card as one card with a head (state, mode, fan stage) and the tabs Overview, Rooms, Hot water, Maintenance and History; which tabs appear follows from the chosen sections. In narrow cards the tab bar shows icons only. An own `sections` list replaces the preset. The sections appear in the order of the list (sortable by dragging under "Order" in the card editor); overview and controls stay one card at the place of the overview. In the `tabs` layout the tabs are grouped as before; within a tab the order of the list applies (e.g. `operation` before `overview` puts the controls above the figures). The older names `heatpump`, `kpi` (now overview), `mode`, `fan`, `quick` (now controls) and `air` (now schema) keep working and are mapped; `alerts` is gone (the alerts are switched with `show_alerts`).

Anything the unit does not provide (e.g. power consumption or outdoor temperature) is hidden. The card can be configured graphically in the card editor.

`outdoor_side`, `power_entity`, `energy_entity` and `outdoor_entity` can also be set once centrally in the integration's **options** (Configure), as can the filter interval and an optional recirculation filter, and then apply in every browser, to the card and the side panel. A value in the card takes precedence.

| Option | Default | Meaning |
|---|---|---|
| `outdoor_side` | integration (`left`) | `left` or `right`: which side of the heat exchanger fresh and exhaust air are on |
| `power_entity` | integration | own entity for the power consumption (e.g. a Shelly) instead of the device sensor |
| `energy_entity` | integration | own energy meter (Wh/kWh/MWh): the energy card then shows the measured consumption instead of an estimate from the power |
| `ptc_power_entity`, `ptc_energy_entity` | integration | own power sensor and energy meter (Wh/kWh/MWh) for **all PTC elements together**: the panel shows them in diagnostics, history and rooms, the card in its overview and rooms (the unit does not measure this itself) |
| `outdoor_entity` | integration | own entity for the outdoor temperature instead of the device sensor |
| `preset` | `standard` | `compact`, `standard` or `all` (see above) |
| `layout` | `stacked` | `stacked` (sections one below the other) or `tabs` (see above) |
| `sections` | – | own list of sections in its own order (`overview`, `operation`, `schema`, `rooms`, `hotwater`, `status`, `refrigerant`, `history`, `runtime`, `energy`); replaces the preset |
| `title` | `Proxon FWT` | title in the card header |
| `show_state` | `true` | `false` hides state, mode/fan stage and the hint chips in the header (only the title stays) |
| `show_alerts` | `true` | `false` hides the alerts at the top |
| `overview_tiles` | all | figures in the overview and their order: `supply`, `extract`, `fresh`, `power`, `ptc` |
| `default_tab` | first tab | tab on load in the `tabs` layout: `overview`, `rooms`, `hotwater`, `maintenance`, `history` |
| `history_range` | `24h` | history range on load: `24h`, `7d`, `30d`, `1y` |
| `rooms` | all | the rooms section shows only these rooms, in this order (room name as in HA or `climate` entity); PTC, hints and history still count all rooms |
| `rooms_view` | `tiles` | rooms view on load: `tiles` or `list` |
| `merge_operation` | `true` | `false` shows the controls as a card of their own at their place in the list instead of below the overview (`stacked` layout) |
| `operation_items` | all | parts of the controls: `mode` (operating mode), `fan` (fan stage), `rpm` (speed), `intensive`, `restore` (restore stage with the wish stage), `ptc_fan`, `boost`, `cooling` |
| `schema_view` | `auto` | system diagram: `auto` (simple below 420 px), `simple` (four temperatures) or `full` |
| `history_metric` | first | curve when the history loads: `all`, `temp`, `circuit`, `drives`, `power`, `ptc`, `eff`, `co2`, `rf` |
| `history_metrics` | all | which of these curves the history offers (also for the `all` view) |
| `hotwater` | all | only these hot water heat pumps, in this order (device name or `water_heater` entity) |
| `hotwater_items` | all | parts of the hot water section: `scale`, `targets`, `day` (day strip), `control` (control switch) |
| `max_fan_rpm` | `3000` | speed at which the fan bars are full |
| `max_compressor_rpm` | `6000` | speed at which the compressor ring is full |
| `device_id` | – | only with several units: device ID of the central device |

### Side panel

The integration also adds a **Proxon FWT** entry to the sidebar, a full-page view. The header shows the heat pump state with the operating mode, the tabs, the search and the settings. The panel has colour schemes of its own (see **Settings**) instead of the colours of the Home Assistant theme.

- **Overview:** tiles for heat pump, supply air (with 24-hour curve and heat recovery), rooms, hot water and device filter, each leading to its view. Below them the **unit diagram** following the layout of the unit (supply and extract fans ahead of the cross-counterflow heat exchanger, preheating, evaporator in the extract air, condenser in the supply air, compressor circuit, all temperature probes, the device filter in the fresh and extract air with the days left), the **Operation** card (operating mode, fan stages, intensive ventilation and boost ventilation for 15/30/60 minutes with automatic return) and **Needs attention**. Phones show two air paths with four temperatures instead of the diagram; the full diagram opens in a dialog.
- **Rooms:** one card per room with actual temperature, target stepper and target slider, a summary (average temperature, PTC active and enabled, highest CO₂ value, humidity), filters (all, PTC active, PTC enabled, deviation, high CO₂), three views (cards, compare, list) and a dialog with a ring gauge, details and a 24-hour history. In the dialog the target can also be dragged by the dot on the ring (or changed with the arrow keys).
- **Hot water** (only with a hot water heat pump set up): state with reason, releases, PV status and day strip, the tank with its values, targets and hysteresis, the control switch and the history.
- **History:** the **All** view stacks air, heat recovery, refrigerant circuit, drives and power on one time axis; there are also single views for temperatures, refrigerant circuit, drives (compressor, supply and extract fan), power, heat recovery, CO₂ and humidity over 1 day, 1 week, 1 month and 1 year. Below each chart a collapsible table with now/min/max/average; a click on a row hides the curve. Also a **Previous period** switch (dashed curve of the period before), marked phases with the bypass open and instant tooltips on all charts, heat pump runtime (with starts and outdoor temperature) and energy. A **shared range switch** at the top applies to all cards: bars per hour (1 day), per day (1 week, 1 month) or per month (1 year, with a marker for the last filter change), from long-term statistics that fill up over time.
- **Diagnostics:** status tiles (heat pump with compressor load and cooling release, device filter with age in days, time left before the forced shutdown and a "Filter changed" button, system error), readings across the full width, runtime and starts (today/total).

The **hints** (filter, CO₂, frequent cycling, heat recovery) are listed on the overview under "Needs attention"; warnings and infos can be hidden for 24 hours with ✕, errors cannot. Hiding is stored in the Home Assistant user profile and applies on all devices. The overview shows at most three hints. Only warnings and errors count as a number on the tab they lead to.

**Search:** Ctrl/⌘ K or the magnifier finds rooms, readings, pages and actions (boost ventilation, intensive ventilation, operating mode, "Filter changed"). Use ↑↓, Enter, Tab (next group) and Esc.

**Settings** (gear): pages for Connection, Rooms and sensors, Ventilation and filters, Own measurements, Hot water (only with a hot water heat pump set up) and Appearance. "Restore stage after heat pump" with the preferred stage and "Stage 4 while PTC heats" are switched here and apply at once. The integration's options are only shown; administrators can go from there to the integration to change them. **Appearance** chooses the colour scheme (Ocean, Forest, Graphite), “Like Home Assistant”, light or dark and the text size (Small, Normal, Large), stored per Home Assistant user; the dashboard card still follows the theme. **Help and info** gives the version, links to the user guide, what's new, bug reports and support, and lets administrators download the diagnostics file.

The **heat recovery rate** (also available as a "Heat recovery rate" sensor with long-term statistics) is calculated from fresh air, extract air and the extract air after the heat exchanger ("temperature before evaporator"), because that side is not influenced by the heat pump. The fresh air is preheated by the heat pump (solenoid valve, not readable). The preheater counts as on when "temperature after preheater" is at least 5 K above the fresh air; the diagram then lights the heating coil with the rise. While it is on, the rate uses the fresh air plus 80 % of that rise as the exchanger inlet (empirical), otherwise it would jump with the valve between about 80 and 45 %. It is not shown while the bypass is active. "Bypass active" stands for two things: the summer bypass and the defrost valve (not readable, it opens the bypass too). The diagram tells them apart from bypass, heat pump and fresh air: bypass open, heat pump heating and fresh air below 10 °C counts as "Defrost" (the air keeps running through the exchanger), anything else as the summer bypass with the path around the exchanger; without a heat pump or fresh air value it just says "Bypass active". The bypass is a pure status display, the unit switches it itself. The outdoor side comes from the integration's options. In cooling mode the diagram reverses the refrigerant circuit.

![Side panel (light)](docs/panel-light.png)
![Side panel (dark)](docs/panel-dark.png)

![Rooms](docs/panel-rooms.png)
![Hot water](docs/panel-hotwater.png)
![Settings: Appearance](docs/panel-settings.png)

*The images show the panel with sample data (German interface): overview (light and dark), rooms, hot water and settings.*

## Blueprints

Four automation blueprints are in [`blueprints/automation/proxon_modbus`](blueprints/automation/proxon_modbus):

| Blueprint | Import | Purpose |
|---|---|---|
| CO₂-controlled intensive ventilation | [![Import blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/co2_intensive_ventilation.yaml) | Switch to Comfort mode and turn on intensive ventilation when CO₂ is high; afterwards turn it off and restore the previous operating mode. The unit only offers intensive ventilation in Comfort mode. |
| Report maintenance and faults | [![Import blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/maintenance_alert.yaml) | Notification (your choice) on filter replacement or system error. |
| Night fan stage setback | [![Import blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/night_setback.yaml) | Lower fan stage at night, the normal one in the morning (Eco summer/winter only, fan auto off). |
| Hot water heat pump with PV surplus | [![Import blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/twwp_pv.yaml) | Controls the enable of a hot water heat pump (TWWP) by tank temperature, PV surplus and time of day (PV, normal, minimum mode, night shutdown); if a sensor fails the normal enable stays on and the PV enable goes off, so the heat pump regulates itself. Independent of Modbus: the heat pump is only driven through two enable switches. Hysteresis adjustable. The same control is part of the integration as a sub-integration; do not use both for the same switches. |

## Register map

See [`custom_components/proxon_modbus/const.py`](custom_components/proxon_modbus/const.py) for the full, commented address list. Worth knowing:

- **PTC element state, per-room enable, and enable-readback (registers 300/301/302) are single 16-bit bitfields**, one bit per room (bit *N* = room *N+1*), not per-room registers. Because register 301 is write-only (no independent readback), toggling one room's PTC switch reads the current state from register 302, flips just that room's bit, and writes the whole mask back. This reconstructed mask is a snapshot from the last poll: two rooms toggled faster than one poll cycle apart could theoretically race and clobber each other's bit — not a concern for manual dashboard use, but worth knowing if you automate several rooms' PTC at once.
- **Mid-room temperature (register `220+n`, rooms 2–16 only)** has no documented scale and is treated the same as every other temperature register (signed, ×0.1 °C) by analogy.
- **Room setpoints (`200+n`) take a plain absolute integer degree value for every room**, not an offset relative to a room's physical control-panel dial.
- **Four controls are gated by operating mode or the cooling-capability bit** — see the availability table above. Register 315 ("Freischaltungen") reports the same information live from the device; bit 8 (cooling possible) is available as `binary_sensor.proxon_fwt_cooling_available` (when "Cooling available on this unit" = Yes), and the remaining bits as diagnostic capability `binary_sensor`s, if you want to build on the live signal instead of the mode number.

## How target (Soll) vs. actual (Ist) works

Almost every controllable value on the device has **two separate registers**: a write-only "Soll" one and a read-only "Ist" one that reports what the device actually applied (room setpoint 200+n / 180+n, fan stage 307/308, fan auto 309/310, intensive 311/312, cooling 305/306, mode 313/314; the PTC element is the bitfield exception described above). This integration always follows the same pattern for all of them:

1. **Every entity displays the "Ist" register**, never the value you just requested. The climate entity's target temperature (`target_temperature`) reads register `180+n`, the currently selected fan stage (`current_option`) reads `308`, the cooling-enable switch state (`is_on`) reads `306`, and so on — `target_temperature`, `current_option`, and `is_on` are internal properties of Home Assistant's own entity base classes (`ClimateEntity`/`SelectEntity`/`SwitchEntity`), not entity IDs.
2. **A command (`set_temperature`, `select_option`, `turn_on`/`turn_off`) writes only the "Soll" register**, then immediately calls the coordinator's `async_request_refresh()` — an out-of-cycle poll of every register, including the "Ist" one, rather than waiting for the next scheduled interval.
3. **There is no optimistic local state.** The entity keeps showing the previous value until that refresh confirms the device actually applied the change (typically well under a second, but real). If the write fails (lost connection, device rejects the value) the entity simply keeps showing the true, unconfirmed state instead of a value the device never reached.

Worked example — dragging a room's thermostat to 21 °C: `climate.set_temperature(21)` → round to `21` → write register `200+room_index` → request refresh → the coordinator re-reads all registers including `180+room_index` → once the device confirms, `target_temperature` shows `21`. `current_temperature` is unrelated — it comes from the room's own sensor register (`150+room_index`) and only changes as the room physically warms or cools.

## Migrating from the old YAML setup

The previous `configuration.yaml` `modbus:` platform block is no longer needed once this integration is running — remove it to avoid duplicate polling of the same unit. Entity IDs will differ (per-room setpoints are now `climate` entities, and other entities are scoped to a single device), so dashboards and automations referencing old entity IDs will need updating.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Changelog

See [CHANGELOG.en.md](CHANGELOG.en.md).

## Disclaimer

This is an independent, community-built integration. It is not affiliated with, endorsed by, or supported by Proxon or any other manufacturer of the hardware it talks to. The register map it relies on was arrived at independently and may be incomplete or imprecise for your specific unit or firmware version.

This integration can write values to real heating and ventilation hardware. It is provided **"as is", without warranty of any kind** (see [LICENSE](LICENSE)) — use it at your own risk, verify its behavior against your own installation before relying on it, and do not use it in any safety-critical capacity.

## Trademark Notice

"Proxon" and any other product or company names mentioned in this repository are trademarks or registered trademarks of their respective owners. Their use here is solely to describe what hardware this integration is compatible with, and does not imply any affiliation, endorsement, or sponsorship by the respective trademark holders. "Home Assistant" is a trademark of the Open Home Foundation.

## Copyright & License

Copyright © 2026 bertel2020. Licensed under the [MIT License](LICENSE).

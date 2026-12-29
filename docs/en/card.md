[← README](../../README.en.md) · [Deutsch](../de/karte.md)

# Dashboard card

The integration ships its own dashboard card: **`custom:proxon-fwt-card`**. It is loaded automatically when Home Assistant starts, no Lovelace resource is needed. After an update, clear the browser cache or hard-reload the page once.

```yaml
type: custom:proxon-fwt-card
```

<table>
  <tr>
    <td width="33%" valign="top"><img src="../images/card-compact.png" alt="Card, compact preset"></td>
    <td width="33%" valign="top"><img src="../images/card-tabs.png" alt="Card, tabs layout"></td>
    <td width="33%" valign="top"><img src="../images/card-standard.png" alt="Card, standard preset"></td>
  </tr>
</table>

From left: `preset: compact`, `layout: tabs`, `preset: standard` (sample data, German interface).

The card discovers all entities of the integration by itself (via platform and entity key, not fixed entity IDs) and shows:

- **Overview** (`overview`): state of the unit (heating, cooling, idle, off or locked), operating mode and fan stage, and the figures that matter: supply, extract and fresh air, power and (with a PTC sensor) PTC power. Every value opens the dialog of its entity
- **Controls** (`operation`): operating mode (Off, Eco summer, Eco winter, Comfort, Furnace), fan stage (0–4, Auto), intensive ventilation, boost ventilation and the cooling enable. Stages that can't be chosen are greyed out; emergency mode, frost protection and balancing show as a locked state. The controls share one card with the overview
- **System diagram** (`schema`): heat exchanger, fans and refrigerant circuit with all probes; in narrow cards (below 620 px) the simple view: both air paths with heat recovery and bypass, below them heat pump, compressor, fans, preheater, evaporator, condenser and device filter
- **Rooms** (`rooms`) as tiles or list with a detail view: target/actual, CO₂, humidity, PTC state and enable per room, plus a PTC line (running, enabled, power). A room shows "PTC heating" only while its PTC element is active, otherwise on, below or above target, and "No data" without a reading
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
| `schema_view` | `auto` | system diagram: `auto` (simple below 620 px), `simple` (air paths and values as tiles) or `full` |
| `history_metric` | first | curve when the history loads: `all`, `temp`, `circuit`, `drives`, `power`, `ptc`, `eff`, `co2`, `rf` |
| `history_metrics` | all | which of these curves the history offers (also for the `all` view) |
| `hotwater` | all | only these hot water heat pumps, in this order (device name or `water_heater` entity) |
| `hotwater_items` | all | parts of the hot water section: `scale`, `targets`, `day` (day strip), `control` (control switch) |
| `max_compressor_rpm` | `6000` | speed at which the compressor ring is full |
| `device_id` | – | only with several units: device ID of the central device |

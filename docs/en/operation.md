[← README](../../README.en.md) · [Deutsch](../de/betrieb.md)

# Operation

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

## Blueprints

Four automation blueprints are in [`blueprints/automation/proxon_modbus`](../../blueprints/automation/proxon_modbus):

| Blueprint | Import | Purpose |
|---|---|---|
| CO₂-controlled intensive ventilation | [![Import blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/co2_intensive_ventilation.yaml) | Switch to Comfort mode and turn on intensive ventilation when CO₂ is high; afterwards turn it off and restore the previous operating mode. The unit only offers intensive ventilation in Comfort mode. |
| Report maintenance and faults | [![Import blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/maintenance_alert.yaml) | Notification (your choice) on filter replacement or system error. |
| Night fan stage setback | [![Import blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/night_setback.yaml) | Lower fan stage at night, the normal one in the morning (Eco summer/winter only, fan auto off). |
| Hot water heat pump with PV surplus | [![Import blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/twwp_pv.yaml) | Controls the enable of a hot water heat pump (TWWP) by tank temperature, PV surplus and time of day (PV, normal, minimum mode, night shutdown); if a sensor fails the normal enable stays on and the PV enable goes off, so the heat pump regulates itself. Independent of Modbus: the heat pump is only driven through two enable switches. Hysteresis adjustable. The same control is part of the integration as a sub-integration; do not use both for the same switches. |

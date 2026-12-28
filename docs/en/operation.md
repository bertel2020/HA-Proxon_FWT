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

## Legionella protection (hot water heat pump)

The legionella protection heats the tank up when the water has not been hot enough for longer than an adjustable interval. It only applies to a hot water heat pump set up in the integration (not to the blueprint) and is **off at first**.

**Limits**

- The **pipes are not disinfected**; this is only about the water in the tank.
- There is **only one measuring point**. The water can be colder elsewhere in the tank.
- **Risk of scalding:** the water at the tap can be hotter than 60 °C.
- The heat pump **has to reach the set temperature itself** (by its own setpoint). The integration only switches the two enables (normal and PV); it changes nothing on the unit.

**Switch on and set up:** in the [side panel](panel.md) under **Settings → Hot water**, card "Legionella protection", switch **Function active**.

| Value | Default | Range |
|---|---|---|
| Interval | 30 days | 7–90 days |
| Temperature | 60 °C | 55–65 °C |
| Hold time | 60 min | 10–180 min |

**What counts as done:** the hold time starts as soon as the temperature is reached and goes on while the water is at most 2 K below it. If it drops lower, or readings are missing for more than 5 minutes, it starts again. This applies in every program: if the water got hot enough through PV operation or by hand, that counts too, and the next run moves on without a separate run being needed. While no such time is known yet (usually right after switching the function on), **a run is due at once**.

**When a run starts**

- A due run waits up to **3 days for PV surplus**. After that it also starts without, but only by day (according to the brightness sensor, without one between 10:00 and 16:00). The "at the latest" date shown in the panel can therefore turn into the day after.
- As for PV mode, PV surplus only counts above the **Minimum temperature for PV mode** (default 5 °C). If it is colder, a due run only starts after the 3 days, without PV.
- Below the **frost limit** no run starts. A run that has started goes on even if it gets colder.
- The **minimum run time** and **minimum pause** still apply. While a run waits for the minimum pause to end, the panel shows "Waiting". The program and the water heater show "Legionella protection" only once it is heating.
- **Start now** starts it by hand, also at night and without PV surplus.

**During the run** the legionella protection has priority over all other programs, also at night. After the hold time it ends and the normal control takes over.

**If it does not work:** if the temperature has not been held long enough after 12 hours, the run ends. A hint appears behind the bell in the panel and under Settings → System → **Repairs**. The next attempt starts on the next day at the earliest.

**Ending a run**

- **Cancel:** the run ends; no run starts automatically before the next day.
- Turning **Function active** off ends the run and the normal control takes over.
- Turning **Control active** off ends the run too. Nothing is switched at that moment, so the enables stay as they are. The PV enable only goes off once the control is active again; switch it off yourself if needed. If a run is still due, it can start at once when the control is switched on again.

**Dry run:** without "Control active" nothing is switched. The panel only shows what would happen, and **Start now** is not available.

## Blueprints

Four automation blueprints are in [`blueprints/automation/proxon_modbus`](../../blueprints/automation/proxon_modbus):

| Blueprint | Import | Purpose |
|---|---|---|
| CO₂-controlled intensive ventilation | [![Import blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/co2_intensive_ventilation.yaml) | Switch to Comfort mode and turn on intensive ventilation when CO₂ is high; afterwards turn it off and restore the previous operating mode. The unit only offers intensive ventilation in Comfort mode. |
| Report maintenance and faults | [![Import blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/maintenance_alert.yaml) | Notification (your choice) on filter replacement or system error. |
| Night fan stage setback | [![Import blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/night_setback.yaml) | Lower fan stage at night, the normal one in the morning (Eco summer/winter only, fan auto off). |
| Hot water heat pump with PV surplus | [![Import blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/twwp_pv.yaml) | Controls the enable of a hot water heat pump (TWWP) by tank temperature, PV surplus and time of day (PV, normal, minimum mode, night shutdown); if a sensor fails the normal enable stays on and the PV enable goes off, so the heat pump regulates itself. Independent of Modbus: the heat pump is only driven through two enable switches. Hysteresis adjustable. The same control is part of the integration as a sub-integration; do not use both for the same switches. |

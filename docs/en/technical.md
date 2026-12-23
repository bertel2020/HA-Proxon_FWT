[← README](../../README.en.md) · [Deutsch](../de/technik.md)

# Technical details

## Register map

See [`custom_components/proxon_modbus/const.py`](../../custom_components/proxon_modbus/const.py) for the full, commented address list. Worth knowing:

- **PTC element state, per-room enable, and enable-readback (registers 300/301/302) are single 16-bit bitfields**, one bit per room (bit *N* = room *N+1*), not per-room registers. Because register 301 is write-only (no independent readback), toggling one room's PTC switch reads the current state from register 302, flips just that room's bit, and writes the whole mask back. This reconstructed mask is a snapshot from the last poll: two rooms toggled faster than one poll cycle apart could theoretically race and clobber each other's bit — not a concern for manual dashboard use, but worth knowing if you automate several rooms' PTC at once.
- **Mid-room temperature (register `220+n`, rooms 2–16 only)** has no documented scale and is treated the same as every other temperature register (signed, ×0.1 °C) by analogy.
- **Room setpoints (`200+n`) take a plain absolute integer degree value for every room**, not an offset relative to a room's physical control-panel dial.
- **Four controls are gated by operating mode or the cooling-capability bit** — see [Cooling available](entities.md#cooling-available--a-manual-setting-as-the-master-switch). Register 315 ("Freischaltungen") reports the same information live from the device; bit 8 (cooling possible) is available as `binary_sensor.proxon_fwt_cooling_available` (when "Cooling available on this unit" = Yes), and the remaining bits as diagnostic capability `binary_sensor`s, if you want to build on the live signal instead of the mode number.

## How target (Soll) vs. actual (Ist) works

Almost every controllable value on the device has **two separate registers**: a write-only "Soll" one and a read-only "Ist" one that reports what the device actually applied (room setpoint 200+n / 180+n, fan stage 307/308, fan auto 309/310, intensive 311/312, cooling 305/306, mode 313/314; the PTC element is the bitfield exception described above). This integration always follows the same pattern for all of them:

1. **Every entity displays the "Ist" register**, never the value you just requested. The climate entity's target temperature (`target_temperature`) reads register `180+n`, the currently selected fan stage (`current_option`) reads `308`, the cooling-enable switch state (`is_on`) reads `306`, and so on — `target_temperature`, `current_option`, and `is_on` are internal properties of Home Assistant's own entity base classes (`ClimateEntity`/`SelectEntity`/`SwitchEntity`), not entity IDs.
2. **A command (`set_temperature`, `select_option`, `turn_on`/`turn_off`) writes only the "Soll" register**, then immediately calls the coordinator's `async_request_refresh()` — an out-of-cycle poll of every register, including the "Ist" one, rather than waiting for the next scheduled interval.
3. **There is no optimistic local state.** The entity keeps showing the previous value until that refresh confirms the device actually applied the change (typically well under a second, but real). If the write fails (lost connection, device rejects the value) the entity simply keeps showing the true, unconfirmed state instead of a value the device never reached.

Worked example — dragging a room's thermostat to 21 °C: `climate.set_temperature(21)` → round to `21` → write register `200+room_index` → request refresh → the coordinator re-reads all registers including `180+room_index` → once the device confirms, `target_temperature` shows `21`. `current_temperature` is unrelated — it comes from the room's own sensor register (`150+room_index`) and only changes as the room physically warms or cools.

## Migrating from the old YAML setup

The previous `configuration.yaml` `modbus:` platform block is no longer needed once this integration is running — remove it to avoid duplicate polling of the same unit. Entity IDs will differ (per-room setpoints are now `climate` entities, and other entities are scoped to a single device), so dashboards and automations referencing old entity IDs will need updating.

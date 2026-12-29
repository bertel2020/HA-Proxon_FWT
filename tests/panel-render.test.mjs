// Renders every tab/section of card and panel against a synthetic hass: no exception, no "undefined"/"NaN" in the output.
// Run with: node --test tests/panel-render.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const WWW = new URL("../custom_components/proxon_modbus/www/", import.meta.url);
const { paletteMove } = await import(new URL("lib/palette.js", WWW).href);
const { CSS: css } = await import(new URL("lib/styles.js", WWW).href);
const { UI_ACTS } = await import(new URL("lib/constants.js", WWW).href);

class El {
  constructor() { this.attrs = new Set(); this.style = {}; this.clientWidth = 1000; }
  attachShadow() {
    const on = (this.on = {}); // the listeners of the page, for tests that go through them (see fire)
    this.shadowRoot = { innerHTML: "", querySelector: () => null, querySelectorAll: () => [], addEventListener(type, fn) { (on[type] = on[type] || []).push(fn); } };
    return this.shadowRoot;
  }
  addEventListener() {} removeEventListener() {}
  toggleAttribute(n, on) { on ? this.attrs.add(n) : this.attrs.delete(n); }
  dispatchEvent() { return true; }
  appendChild() {}
}
const registry = {};
Object.assign(globalThis, {
  HTMLElement: El, CustomEvent: class {}, Event: class {},
  customElements: { get: (n) => registry[n], define: (n, c) => { registry[n] = c; } },
  window: { customCards: [] }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  document: { createElement: (tag) => ({ tag, textContent: "", addEventListener() {} }), addEventListener() {}, removeEventListener() {} },
  ResizeObserver: class { observe() {} disconnect() {} },
});
globalThis.window.window = globalThis.window;
const X = await import(new URL("proxon-fwt-card.js", WWW).href);

// ---- synthetic data ---------------------------------------------------------
const entities = {}, states = {}, devices = {};
const ent = (id, device, extra = {}, state = "1", attrs = {}) => {
  entities[id] = { entity_id: id, platform: "proxon_modbus", device_id: device, ...extra };
  states[id] = { state, attributes: attrs, last_updated: "2026-11-07T11:00:00Z" };
};
devices.central = { id: "central", name: "Proxon FWT" };
const num = { temp_supply_air: "19.4", temp_fresh_air: "4.1", temp_exhaust_air: "6.2", temp_extract_air: "21.3", temp_pre_evaporator: "3", temp_evaporator: "1", temp_post_preheat: "10", temp_pre_condenser: "40", temp_condenser: "45", temp_compressor: "70", compressor_speed: "2400", fan_speed_supply: "1500", fan_speed_extract: "1480", heat_recovery: "82", filter_age_days: "45", filter_shutdown_days: "30", hp_runtime_total: "1200", hp_starts_total: "300", hp_runtime_today: "3.5", hp_starts_today: "4", power_consumption: "450" };
for (const [k, v] of Object.entries(num)) ent(`sensor.${k}`, "central", { translation_key: k }, v, { unit_of_measurement: k === "power_consumption" ? "W" : "" });
ent("select.operating_mode", "central", { translation_key: "operating_mode" }, "eco_winter", { options: ["off", "eco_winter", "eco_summer", "comfort"] });
ent("select.fan_stage", "central", { translation_key: "fan_stage" }, "stage_2", { options: ["off", "stage_1", "stage_2", "stage_3", "stage_4"] });
for (const k of ["fan_auto", "fan_intensive", "fan_stage_restore", "ptc_fan_boost", "cooling_enable", "boost"]) ent(`switch.${k}`, "central", { translation_key: k }, k === "fan_auto" ? "on" : "off");
for (const k of ["heat_pump_heating", "heat_pump_cooling", "heat_pump_continuous", "bypass_active", "filter_device", "filter_recirculation", "error_system", "mode_change_possible", "fan_stage_4_selectable", "intensive_ventilation_selectable", "cooling_available"]) ent(`binary_sensor.${k}`, "central", { translation_key: k }, k === "heat_pump_heating" || k === "mode_change_possible" || k === "fan_stage_4_selectable" ? "on" : "off");
ent("sensor.last_write_error", "central", { translation_key: "last_write_error" }, "none", {});
ent("button.filter_changed", "central", { translation_key: "filter_changed" }, "unknown");
["Wohnen", "Schlafen", "Bad & <WC>"].forEach((name, i) => {
  const id = `room${i}`;
  devices[id] = { id, name, via_device_id: "central", identifiers: [["proxon_modbus", `e1_room_${i}`]] };
  ent(`climate.${id}`, id, {}, "heat", { current_temperature: 20.5 + i, temperature: 21, min_temp: 18, max_temp: 26, target_temp_step: 0.5 });
  ent(`binary_sensor.${id}_ptc_active`, id, { translation_key: "ptc_active" }, i === 1 ? "on" : "off");
  ent(`switch.${id}_ptc_enable`, id, { translation_key: "ptc_enable" }, i === 1 ? "on" : "off");
  ent(`sensor.${id}_co2`, id, {}, String(600 + i * 400), { device_class: "carbon_dioxide" });
  ent(`sensor.${id}_rf`, id, {}, String(40 + i * 5), { device_class: "humidity" });
});

const hass = {
  language: "de", entities, states, devices,
  callWS: async (m) => (m.type === "proxon_modbus/settings" ? [] : m.type === "frontend/get_user_data" ? { value: null } : {}),
  callService: async () => {},
};


const tick = () => new Promise((r) => setTimeout(r, 5));

test("every chart on a page keeps its own crosshair data", () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const now = Date.now() / 1000;
  const lane = (label, v) => [{ h: 100, axis: true, series: [{ label, color: "#378ADD", pts: [[now - 7200, v], [now - 3600, v + 1], [now, v + 2]], kind: "line", fmt: (n) => `${n}°` }] }];
  panel._cms = [];
  const html = panel._laneChart(lane("Erstes", 40), { range: "24h" }) + panel._laneChart(lane("Zweites", 50), { range: "24h" });
  assert.deepEqual([...html.matchAll(/<svg class="ch" data-ci="(\d+)"/g)].map((m) => m[1]), ["0", "1"], "each svg names its chart");
  assert.equal(panel._cms.length, 2);

  // bind both fake svgs and move over the second: the tooltip shows the second chart's curve
  const fake = (ci) => {
    const el = (extra) => ({ style: {}, setAttribute() {}, innerHTML: "", ...extra });
    const tip = el({ offsetWidth: 80 }), handlers = {};
    return {
      tip, handlers, getAttribute: () => String(ci), addEventListener: (n, f) => { handlers[n] = f; }, removeEventListener() {},
      parentElement: { querySelector: () => tip },
      querySelector: (q) => (q === ".xl" || q === ".xd" ? el() : null),
      getBoundingClientRect: () => ({ left: 0, width: panel._cms[ci].W }),
    };
  };
  const [a, b] = [fake(0), fake(1)];
  panel.shadowRoot.querySelectorAll = (q) => (q === "svg.ch" ? [a, b] : []);
  panel._bindChart();
  assert.ok(a.handlers.pointermove && b.handlers.pointermove, "both charts are bound");
  const m = panel._cms[1];
  b.handlers.pointermove({ clientX: m.W - m.pr - 1 });
  assert.ok(b.tip.innerHTML.includes("Zweites") && !b.tip.innerHTML.includes("Erstes"));
  a.handlers.pointermove({ clientX: m.W - m.pr - 1 });
  assert.ok(a.tip.innerHTML.includes("Erstes") && !a.tip.innerHTML.includes("Zweites"));
});

async function render(el, prep) {
  for (let pass = 0; pass < 3; pass++) { prep(); el._sig = ""; el._update(); await tick(); }
  prep(); el._sig = ""; el._update();
  return el.shadowRoot.innerHTML;
}

const check = (html) => {
  assert.ok(html.length > 500);
  assert.ok(!html.includes("undefined"), "undefined in output");
  assert.ok(!html.includes("NaN"), "NaN in output");
};

test("every panel tab and room view renders", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  for (const tab of ["overview", "rooms", "history", "diag"]) check(await render(panel, () => { panel._tab = tab; }));
  for (const view of ["cmp", "list", "cards"]) check(await render(panel, () => { panel._tab = "rooms"; panel._rview = view; }));
  for (const range of ["24h", "7d", "30d", "1y"]) check(await render(panel, () => { panel._tab = "history"; panel._histRange = range; }));
});

test("room names are masked and the details dialog opens", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const html = await render(panel, () => { panel._tab = "rooms"; panel._rview = "cards"; panel._ropen = new Set(["climate.room1"]); });
  assert.ok(html.includes("Bad &amp; &lt;WC&gt;"));
  assert.ok(!html.includes("<WC>"));
  assert.ok(html.includes('class="rsheet'));
});

test("the dashboard card renders all sections, in German and English", async () => {
  const card = new X.ProxonFwtCard();
  card.setConfig({ sections: X.ALL_SECTIONS });
  card.hass = hass;
  check(await render(card, () => {}));
  const en = new X.ProxonFwtCard();
  en.setConfig({ type: "custom:proxon-fwt-card" });
  en.hass = { ...hass, language: "en" };
  check(await render(en, () => {}));
});

test("a dot marks the tab a hint points to; the bell counts and lists the hints on every tab", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass; // room 3 has 1400 ppm CO2: a warning hint
  const html = await render(panel, () => { panel._tab = "overview"; });
  const badged = html.split('<button class="tabbtn').slice(1).filter((b) => b.includes('class="tdot"')).map((b) => /data-v="(\w+)"/.exec(b)[1]);
  assert.deepEqual(badged, ["rooms"]);
  assert.equal(panel._badgeTab({ tab: "history" }), "history");
  assert.equal(panel._badgeTab({}), "overview", "a hint without a tab counts on the overview");
  assert.ok(html.includes('class="nbadge w" aria-hidden="true">1<') && !html.includes('class="ins '), "closed: only the count");
  const act = (a, v) => panel._click({ composedPath: () => [{ dataset: { act: a, v } }] });
  for (const tab of ["overview", "diag"]) {
    const open = await render(panel, () => { panel._tab = tab; panel._hintsOpen = true; });
    assert.ok(open.includes('class="ins w"') && open.includes("Kein Systemfehler") && open.includes("Gerätefilter in Ordnung"), tab);
    check(open);
  }
  act("dismiss", "co2");
  let now = panel.shadowRoot.innerHTML;
  assert.ok(now.includes("Keine Hinweise") && now.includes("1 ausgeblendet") && !now.includes('class="nbadge') && !now.includes('class="tdot"'));
  act("undismiss");
  assert.ok(panel.shadowRoot.innerHTML.includes('class="ins w"'));
  act("tab", "rooms");
  now = panel.shadowRoot.innerHTML;
  assert.ok(panel._tab === "rooms" && !now.includes('class="rsheet nbox"'), "the way to the view closes the window");
  act("hints"); act("hintsclose");
  assert.ok(!panel.shadowRoot.innerHTML.includes('class="rsheet nbox"'));
});

test("the bell follows the states while the page stays open", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  assert.ok((await render(panel, () => { panel._tab = "overview"; })).includes('class="nbadge w" aria-hidden="true">1<'));
  panel.hass = { ...hass, states: { ...states, "binary_sensor.error_system": { state: "on", attributes: {} } } };
  assert.ok(panel.shadowRoot.innerHTML.includes('class="nbadge r" aria-hidden="true">2<'), "a new error shows up");
  panel.hass = { ...hass, states: { ...states, "sensor.room2_co2": { ...states["sensor.room2_co2"], state: "600" } } };
  assert.ok(!panel.shadowRoot.innerHTML.includes('class="nbadge'), "a hint whose cause is gone disappears");
});

test("diagnostics: runtime and starts are one table with today and total, the readings plain sections", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const html = await render(panel, () => { panel._tab = "diag"; });
  const table = html.split('class="sttab"')[1].split("</table>")[0];
  assert.equal((table.match(/<th scope="col">/g) || []).length, 2);
  assert.equal((table.match(/<th scope="row">/g) || []).length, 2, "runtime and starts, no row for a PTC meter that is not set up");
  for (const id of ["hp_runtime_today", "hp_runtime_total", "hp_starts_today", "hp_starts_total"]) assert.ok(table.includes(`data-v="sensor.${id}"`), id);
  assert.equal((html.match(/class="mgc"/g) || []).length, 3);
  check(html);
});

test("opening the hints closes the dialogs that would cover them", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  await render(panel, () => { panel._tab = "overview"; });
  const act = (a, v) => panel._click({ composedPath: () => [{ dataset: { act: a, v } }] });
  act("schema"); act("hints");
  assert.ok(panel.shadowRoot.innerHTML.includes('class="rsheet nbox"') && !panel.shadowRoot.innerHTML.includes('class="rdlg'));
  act("hintsclose"); act("tab", "rooms"); act("rtoggle", "0");
  assert.ok(panel.shadowRoot.innerHTML.includes('class="rdlg'));
  act("hints");
  assert.ok(panel.shadowRoot.innerHTML.includes('class="rsheet nbox"') && !panel.shadowRoot.innerHTML.includes('class="rdlg'));
});

test("a redraw keeps the focus on the same one of several controls that lead to one place", () => {
  const panel = new X.ProxonFwtPanel();
  const got = [], mk = (name) => ({ dataset: { act: "more", v: "x.y" }, closest: () => null, focus: () => got.push(name) });
  let all = [mk("hint"), mk("status")];
  panel.shadowRoot.querySelectorAll = () => all;
  panel.shadowRoot.activeElement = all[1];
  const keep = panel._keepUi();
  panel._restoreUi(keep);
  all = [mk("only")];
  panel._restoreUi(keep); // the other one is gone
  assert.deepEqual(got, ["status", "only"]);
});

test("Escape from a dialog of Home Assistant leaves the panel's own window open", () => {
  const panel = new X.ProxonFwtPanel();
  const heard = {}, was = document.addEventListener;
  document.addEventListener = (type, fn) => (heard[type] = heard[type] || []).push(fn);
  try { panel.connectedCallback(); } finally { document.addEventListener = was; }
  panel.hass = hass;
  panel._hintsOpen = true;
  const esc = (path) => heard.keydown.forEach((fn) => fn({ key: "Escape", composedPath: () => path, preventDefault() {}, stopImmediatePropagation() {} }));
  esc([{ localName: "ha-more-info-dialog" }]);
  assert.equal(panel._hintsOpen, true);
  esc([{ localName: "body" }]);
  assert.equal(panel._hintsOpen, false);
  panel.disconnectedCallback();
});

test("a system error counts at the bell and cannot be dismissed", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = { ...hass, states: { ...states, "binary_sensor.error_system": { state: "on", attributes: {} } } };
  const html = await render(panel, () => { panel._tab = "rooms"; panel._hintsOpen = true; });
  assert.ok(html.includes('class="nbadge r" aria-hidden="true">2<') && html.includes('class="ins r"') && !html.includes('data-act="dismiss" data-v="error"'));
  check(html);
});

test("the air paths of phones follow the outdoor side and say when the heat pump works", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const air = (h) => h.split('class="ov-air"')[1].split('class="apfull"')[0];
  let html = air(await render(panel, () => { panel._tab = "overview"; }));
  assert.ok(/class="apv l lk"[^>]*temp_fresh_air/.test(html) && /class="apv r lk"[^>]*temp_supply_air/.test(html));
  assert.ok(html.includes("Wärmepumpe heizt nach"));
  panel._config = { outdoor_side: "right" };
  panel.hass = { ...hass, states: { ...states, "binary_sensor.heat_pump_heating": { state: "off", attributes: {} } } };
  html = air(await render(panel, () => {}));
  assert.ok(/class="apv r lk"[^>]*temp_fresh_air/.test(html) && /class="apv l lk"[^>]*temp_supply_air/.test(html));
  assert.ok(!html.includes("Wärmepumpe heizt nach"));
});

test("boost ventilation sits in the Operation card; there is no quick-actions card or all-rooms action", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const html = await render(panel, () => { panel._tab = "overview"; });
  const op = html.slice(html.indexOf('class="opw"'));
  assert.ok(op.includes('data-act="boostmin"'), "duration chips in the Operation card");
  assert.ok(!html.includes("Schnellaktionen"));
  const rooms = await render(panel, () => { panel._tab = "rooms"; });
  assert.ok(!rooms.includes('data-act="allroom"'));
});

test("the stage boost is remembered only after the unit took the change", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  await render(panel, () => { panel._tab = "overview"; });
  panel._boostMode = () => "stage";
  const calls = [];
  const ok = async (...a) => { calls.push(a); }, bad = async () => { throw new Error("offline"); };
  panel._hass.callService = bad;
  panel._toggleBoost(); await tick(); await tick();
  assert.equal(panel._boost, null, "a failed start leaves no boost behind");
  panel._hass.callService = ok;
  panel._toggleBoost(); await tick(); await tick();
  assert.equal(panel._boost && panel._boost.stage, "stage_2", "after a successful start the return stage is kept");
  states["select.fan_stage"].state = "stage_4"; // the unit reports the boost
  panel._hass.callService = bad;
  panel._toggleBoost(); await tick(); await tick();
  assert.equal(panel._boost && panel._boost.stage, "stage_2", "a failed stop keeps the return stage");
  panel._hass.callService = ok; calls.length = 0;
  panel._toggleBoost(); await tick(); await tick();
  assert.equal(panel._boost, null, "stopped");
  assert.deepEqual(calls[0], ["select", "select_option", { entity_id: "select.fan_stage", option: "stage_2" }], "back to the saved stage");
  states["select.fan_stage"].state = "unavailable";
  panel._toggleBoost(); await tick();
  assert.equal(panel._boost, null, "no start without a readable stage");
  states["select.fan_stage"].state = "stage_2";
});

test("the bypass chip and the history cache follow the new bypass reading and keep data on a failed refresh", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const keep = ["binary_sensor.bypass_active", "sensor.compressor_speed", "sensor.temp_fresh_air"].map((i) => [i, states[i].state]);
  try {
    states["binary_sensor.bypass_active"].state = "on"; states["sensor.compressor_speed"].state = "4900"; states["sensor.temp_fresh_air"].state = "-3";
    const html = await render(panel, () => { panel._tab = "overview"; });
    assert.ok(html.includes("Abtauung") && !html.includes("Bypass offen"), "no 'bypass open' next to a defrost chip");
  } finally { for (const [i, v] of keep) states[i].state = v; }
  const card = new X.ProxonFwtCard();
  card.setConfig({}); card.hass = hass; await tick(); card._settings = {}; // the options are loaded: nothing to wait for
  const load = (v) => () => (v === null ? Promise.reject(new Error("x")) : Promise.resolve(v));
  card._hget("k", load(5)); await tick(); await tick();
  assert.equal(card._hget("k", load(6)), 5);
  card._hc.k.t = 0; // the cached value is due for a refresh
  card._hget("k", load(null)); await tick(); await tick();
  assert.equal(card._hget("k", load(null)), 5, "a failed refresh keeps the data already shown");
});

test("the Operation card of the panel sums up fan stage 4 while the PTC heats, the switch stays in the dashboard card", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const html = await render(panel, () => { panel._tab = "overview"; });
  const op = html.slice(html.indexOf('class="opw"'));
  assert.ok(op.includes("Stufe 4 bei aktivem PTC: aus") && op.includes('data-act="settings" data-v="ventilation"'), "summary row in the Operation card");
  const card = new X.ProxonFwtCard();
  card.setConfig({ sections: ["operation"] });
  card.hass = hass;
  assert.ok((await render(card, () => {})).includes('data-act="ptcfansw"'), "switch in the card");
  const calls = [];
  panel._hass.callService = async (...a) => { calls.push(a); };
  panel._click({ composedPath: () => [{ dataset: { act: "ptcfansw" } }] });
  await tick();
  assert.deepEqual(calls[0], ["switch", "toggle", { entity_id: "switch.ptc_fan_boost" }]);
  const en = new X.ProxonFwtPanel();
  en.hass = { ...hass, language: "en" };
  assert.ok((await render(en, () => { en._tab = "overview"; })).includes("Stage 4 while PTC heats: off"), "English text");
});

// ---- hot water heat pump (TWWP) ---------------------------------------------
const twEntities = { ...entities }, twStates = { ...states }, twDevices = { ...devices };
const twEnt = (id, extra = {}, state = "1", attrs = {}) => {
  twEntities[id] = { entity_id: id, platform: "proxon_modbus", device_id: "tw1", ...extra };
  twStates[id] = { state, attributes: attrs, last_updated: "2026-11-07T11:00:00Z" };
};
twDevices.tw1 = { id: "tw1", name: "Warmwasser <TWWP>", via_device_id: "central", identifiers: [["proxon_modbus", "e1_twwp_SUB1"]] };
twEnt("water_heater.tw", {}, "pv", { current_temperature: 54.2, temperature: 53 });
twEnt("number.tw_normal", { translation_key: "twwp_target_normal" }, "53", { min: 30, max: 60, step: 1 });
twEnt("number.tw_pv", { translation_key: "twwp_target_pv" }, "60", { min: 30, max: 60, step: 1 });
twEnt("number.tw_min", { translation_key: "twwp_target_min" }, "42", { min: 30, max: 60, step: 1 });
twEnt("number.tw_hlow", { translation_key: "twwp_hyst_low" }, "3", { min: 1, max: 10, step: 0.5 });
twEnt("number.tw_hhigh", { translation_key: "twwp_hyst_high" }, "1", { min: 0, max: 5, step: 0.5 });
twEnt("sensor.tw_program", { translation_key: "twwp_program" }, "pv");
twEnt("sensor.tw_pv_status", { translation_key: "twwp_pv_status" }, "pv");
twEnt("sensor.tw_reason", { translation_key: "twwp_reason" }, "pv", { control: false, last_run: new Date(Date.now() - 23000).toISOString(), last_error: "a <b>" });
twEnt("sensor.tw_planned", { translation_key: "twwp_planned" }, "1", { switches: { "switch.freigabe": "on" } });
twEnt("binary_sensor.tw_problem", { translation_key: "twwp_sensor_problem" }, "off");
twEnt("switch.tw_control", { translation_key: "twwp_control" }, "off");
for (const [id, state, a] of [["sensor.tw_water", "54.2", { unit_of_measurement: "°C" }], ["sensor.tw_outer", "5.2", { unit_of_measurement: "°C" }], ["sensor.tw_pv", "2.5", { unit_of_measurement: "kW" }],
  ["sensor.tw_power", "389", { unit_of_measurement: "W" }], ["sensor.tw_energy", "5604.6", { unit_of_measurement: "kWh" }], ["switch.freigabe", "on", {}], ["switch.freigabe_pv", "off", {}]]) {
  twStates[id] = { state, attributes: a, last_updated: "2026-11-07T11:00:00Z" };
}
const twSettings = [{ device_id: "central", twwp: [{ device_id: "tw1", water_temp: "sensor.tw_water", outer_temp: "sensor.tw_outer", pv_power: "sensor.tw_pv",
  power_entity: "sensor.tw_power", energy_entity: "sensor.tw_energy", enable_switch: "switch.freigabe", enable_pv_switch: "switch.freigabe_pv" }] }];
const calls = [];
const twHass = { ...hass, entities: twEntities, states: twStates, devices: twDevices,
  callWS: async (m) => (m.type === "proxon_modbus/settings" ? twSettings : m.type === "frontend/get_user_data" ? { value: null } : {}),
  callService: async (...a) => { calls.push(a); } };

test("the hot water tab appears only with a heat pump, and renders without undefined or NaN", async () => {
  const none = new X.ProxonFwtPanel();
  none.hass = hass;
  assert.ok(!(await render(none, () => { none._tab = "warm"; })).includes('data-v="warm"'), "no TWWP: no tab, falls back to the overview");
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHass;
  const html = await render(panel, () => { panel._tab = "warm"; });
  check(html);
  assert.ok(html.includes('data-v="warm"') && html.includes("Warmwasser"));
  assert.ok(html.includes("54,2°") && html.includes("389 W") && html.includes("2,5 kW"), "main picture: water, power, PV");
  assert.ok(html.includes('data-act="twstep"') && html.includes('data-act="twctl"'));
  assert.ok(html.includes("Heizt mit PV-Überschuss") && html.includes("Geprüft vor 2"), "the decision in plain words, and when it was made");
  assert.ok(html.includes("switch.freigabe → an"), "planned switching is listed");
});

test("markup in the device name and in the last error is masked", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = { ...twHass, devices: { ...twDevices, tw1: { ...twDevices.tw1 } } };
  const many = { ...twDevices, tw2: { id: "tw2", name: "Zweite", via_device_id: "central", identifiers: [["proxon_modbus", "e1_twwp_SUB2"]] } };
  twEntities["water_heater.tw2"] = { entity_id: "water_heater.tw2", platform: "proxon_modbus", device_id: "tw2" };
  twStates["water_heater.tw2"] = { state: "off", attributes: {}, last_updated: "2026-11-07T11:00:00Z" };
  panel.hass = { ...twHass, devices: many };
  const html = await render(panel, () => { panel._tab = "warm"; });
  assert.ok(html.includes("Warmwasser &lt;TWWP&gt;") && !html.includes("<TWWP>"));
  assert.ok(html.includes("a &lt;b&gt;") && !html.includes("a <b>"));
  check(html);
  delete twEntities["water_heater.tw2"]; delete twStates["water_heater.tw2"];
});

test("the header state leaves hot water out, and the controls call the right services", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHass;
  const html = await render(panel, () => { panel._tab = "overview"; });
  const head = panel._headState(panel._d);
  assert.ok(html.includes(head) && head.includes("Heizt · Eco Winter") && !head.includes("PV"), "heat pump state and operating mode, no hot water program");
  calls.length = 0;
  const el = (act, v) => ({ dataset: { act, v } });
  panel._click({ composedPath: () => [el("twctl", "switch.tw_control")] });
  await tick();
  assert.deepEqual(calls[0], ["switch", "toggle", { entity_id: "switch.tw_control" }]);
  panel._click({ composedPath: () => [el("twstep", "number.tw_normal|1")] });
  panel._click({ composedPath: () => [el("twstep", "number.tw_normal|1")] });
  assert.equal(panel._twTarget("number.tw_normal"), 55, "steps add up on the pending target (step 1)");
  await new Promise((r) => setTimeout(r, 700));
  const set = calls.filter((c) => c[1] === "set_value");
  assert.equal(set.length, 1, "written once");
  assert.deepEqual(set[0], ["number", "set_value", { entity_id: "number.tw_normal", value: 55 }]);
});

test("the overview shows a hot water tile in the panel, not in the dashboard card, and flags a sensor problem", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHass;
  const html = await render(panel, () => { panel._tab = "overview"; });
  const tile = html.slice(html.indexOf('data-v="warm" role="button"'));
  assert.ok(html.includes('data-act="tab" data-v="warm" role="button"'), "tile opens the Hot water tab");
  assert.ok(tile.includes("54,2°") && !tile.includes(">PV<"), "temperature, no program");
  check(html);
  const plain = new X.ProxonFwtPanel();
  plain.hass = hass;
  assert.ok(!(await render(plain, () => { plain._tab = "overview"; })).includes('data-v="warm"'), "no heat pump: no tile");
  const card = new X.ProxonFwtCard();
  card.setConfig({ sections: X.ALL_SECTIONS });
  card.hass = twHass;
  assert.ok(!(await render(card, () => {})).includes('data-v="warm"'), "the card has no tabs");
  const bad = { ...twHass, states: { ...twStates, "binary_sensor.tw_problem": { ...twStates["binary_sensor.tw_problem"], state: "on" } } };
  const p2 = new X.ProxonFwtPanel();
  p2.hass = bad;
  const down = await render(p2, () => { p2._tab = "overview"; });
  assert.ok(down.includes("Sensor oder Sollwert nicht verfügbar") && down.includes("mdi:alert-outline"));
});

test("the overview flags a failed sensor, and a controller that only observes and would act differently", async () => {
  const withState = (over) => ({ ...twHass, states: { ...twStates, ...Object.fromEntries(Object.entries(over).map(([k, v]) => [k, { ...twStates[k], state: v }])) } });
  const banners = async (h, el = new X.ProxonFwtPanel()) => { el.hass = h; return (await render(el, () => { el._tab = "overview"; })); };
  const obs = await banners(withState({})); // control off, 1 planned switching
  assert.ok(obs.includes("Probelauf: Der Regler würde 1 Schalter anders stellen") && obs.includes('class="banner i go"') && obs.includes('data-act="tab" data-v="warm"'));
  check(obs);
  assert.ok(!(await banners(withState({ "switch.tw_control": "on" }))).includes("Probelauf"), "controlling: no dry-run banner");
  assert.ok(!(await banners(withState({ "sensor.tw_planned": "0" }))).includes("Probelauf"), "nothing planned: no banner");
  assert.ok((await banners(withState({ "sensor.tw_planned": "3" }))).includes("Regler würde 3 Schalter"));
  const bad = await banners(withState({ "binary_sensor.tw_problem": "on" }));
  assert.ok(bad.includes('class="banner r go"') && bad.includes("Sensor oder Sollwert nicht verfügbar") && !bad.includes("Probelauf"));
  const card = new X.ProxonFwtCard();
  card.setConfig({ sections: X.ALL_SECTIONS });
  assert.ok(!(await banners(withState({ "binary_sensor.tw_problem": "on" }), card)).includes("Freigaben abgeschaltet"), "the dashboard card has no tabs, so no banner");
});

test("the hysteresis is shown and editable, the note follows it, and a narrow band is flagged", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHass;
  const html = await render(panel, () => { panel._tab = "warm"; });
  check(html);
  assert.ok(!html.includes('data-v="number.tw_hlow|1"'), "folded away by default");
  assert.ok(html.includes('data-act="twhyst"') && html.includes("Heizt 3 K unter Soll, stoppt 1 K darüber") && html.includes("Schaltabstand ändern") && html.includes('aria-expanded="false"'), "a line says what it is");
  panel._click({ composedPath: () => [{ dataset: { act: "twhyst" } }] });
  const open = await render(panel, () => { panel._tab = "warm"; });
  assert.ok(open.includes("Fertig") && open.includes('aria-expanded="true"') && open.includes('data-v="number.tw_hlow|1"') && open.includes('data-v="number.tw_hhigh|-1"'), "steppers for both values once opened");
  panel._click({ composedPath: () => [{ dataset: { act: "twhyst" } }] });
  assert.ok(!(await render(panel, () => { panel._tab = "warm"; })).includes('data-v="number.tw_hlow|1"'), "and folded again");
  assert.ok(html.includes("Bis das Wasser 61° erreicht"), "the decision text follows the values");
  assert.ok(!html.includes("kleiner als 2 K"), "the default band of 4 K is fine");
  const narrow = { ...twHass, states: { ...twStates, "number.tw_hlow": { ...twStates["number.tw_hlow"], state: "1" }, "number.tw_hhigh": { ...twStates["number.tw_hhigh"], state: "0.5" } } };
  const p2 = new X.ProxonFwtPanel();
  p2.hass = narrow;
  const warn = await render(p2, () => { p2._tab = "warm"; });
  assert.ok(warn.includes("kleiner als 2 K") && warn.includes("Bis das Wasser 60,5° erreicht"));
  calls.length = 0;
  panel._click({ composedPath: () => [{ dataset: { act: "twstep", v: "number.tw_hlow|1" } }] });
  await new Promise((r) => setTimeout(r, 700));
  assert.deepEqual(calls.find((c) => c[1] === "set_value"), ["number", "set_value", { entity_id: "number.tw_hlow", value: 3.5 }], "steps by the entity's own step (0.5)");
});

test("the history chart draws phase bands, reference lines and a legend for them, and keeps them in its scale", () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const now = Date.now() / 1000, h = 3600;
  const series = [{ label: "Wasser", color: "#378ADD", pts: [[now - 20 * h, 41], [now - 10 * h, 47], [now - 1 * h, 52]] }];
  const phases = [{ iv: [[now - 12 * h, now - 8 * h]], color: "#3fa660", label: "PV-Betrieb" }, { iv: [], color: "#D85A30", label: "Minimum" }];
  const html = panel._chart(series, { range: "24h", unit: "°", phases, refs: [{ v: 60, label: "Soll PV 60°" }] });
  assert.ok(html.includes('fill="#3fa660" opacity=".2"'), "band for the phase");
  assert.ok(html.includes("Soll PV 60°") && html.includes('stroke-dasharray="4 4"'), "reference line with its label");
  assert.ok(html.includes("PV-Betrieb</span>") && !html.includes("Minimum</span>"), "legend only for phases that occur");
  assert.ok(panel._cm.hi >= 60, "the reference value is inside the axis");
  assert.deepEqual(panel._cm.phases, phases);
  assert.ok(!html.includes("NaN") && !html.includes("undefined"));
  const plain = panel._chart(series, { range: "24h", unit: "°" });
  assert.ok(!plain.includes("stroke-dasharray=\"4 4\"") && panel._cm.hi < 60, "without options the chart is unchanged");
});

test("panel header: one row with state, line icons and search/settings buttons", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHass;
  const html = await render(panel, () => { panel._tab = "overview"; });
  assert.ok(html.includes('class="hstate" role="status"'));
  assert.ok(html.includes('data-act="palopen"') && html.includes('data-act="settings"'));
  assert.ok(!html.includes('class="hchips"'));
  assert.equal((html.match(/role="tab"/g) || []).length, 5);
  const header = html.slice(html.indexOf('class="bar-top'), html.indexOf("</header>"));
  assert.ok(header.includes('role="tablist"'), "tabs sit in the header row");
  assert.equal((header.match(/<svg class="li"[^>]*aria-hidden="true"/g) || []).length, 9, "menu, five tabs, bell, search, settings as line icons");
  assert.ok(!header.includes("<ha-icon"));
  assert.ok(header.includes('aria-label="Suche"') && header.includes("⌘K") && header.includes('aria-label="Einstellungen"'));
  check(html);
});

test("the header state says when the unit is not reachable", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = { ...hass, states: { ...states, "select.operating_mode": { ...states["select.operating_mode"], state: "unavailable" } } };
  await render(panel, () => { panel._tab = "overview"; });
  const head = panel._headState(panel._d);
  assert.ok(head.includes('role="status"') && head.includes("Keine Verbindung") && !head.includes("Heizt"));
});

// ---- hot water history card ---------------------------------------------------
const twRows = (vals) => { const now = Date.now() / 1000; return vals.map(([h, s]) => ({ lu: now - h * 3600, s: String(s) })); };
const twData = {
  "sensor.tw_water": twRows([[24, 44], [18, 41], [12, 47], [8, 55], [4, 60], [1, 54.2]]),
  "sensor.tw_power": twRows([[24, 0], [10, 389], [6, 0], [3, 400], [2, 0]]), // heats 4 h + 1 h
  "sensor.tw_pv": twRows([[24, 0], [10, 2.5], [6, 0]]),
  "sensor.tw_outer": twRows([[24, 3], [12, 6], [1, 5.2]]),
  "sensor.tw_program": twRows([[24, "off"], [18, "minimum"], [14, "normal"], [9, "pv"], [5, "off"]]),
};
const twHist = { ...twHass, callWS: async (m) => {
  if (m.type === "history/history_during_period") return Object.fromEntries(m.entity_ids.filter((i) => twData[i]).map((i) => [i, twData[i]]));
  if (m.type === "recorder/statistics_during_period") return Object.fromEntries(m.statistic_ids.map((i) => [i, [1, 2, 3, 4].map((k) => ({ start: (Date.now() - k * 36e5 * 24) , mean: 40 + k, change: 0.5 }))]));
  return twHass.callWS(m);
} };

test("the hot water history shows axes, targets, program phases and the heating time", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHist;
  const html = await render(panel, () => { panel._tab = "warm"; });
  check(html);
  assert.ok(html.includes('class="ch"'), "the chart of the FWT history");
  assert.ok(html.includes("Soll PV 60°") && html.includes("Soll 53°") && html.includes("Minimum 42°"), "target lines");
  const lg = html.slice(html.indexOf('class="legend"', html.indexOf('class="ch"')));
  assert.ok(lg.includes("PV-Betrieb ") && lg.includes("Normalbetrieb ") && !lg.includes("Nachtabschaltung"), "legend lists only phases that occurred");
  assert.ok(html.includes("Heizzeit: 5 h 0 min"), "heating time from the power above 100 W");
  assert.ok(html.includes('data-act="twmetric" data-v="power"') && html.includes('data-act="hrange"') && html.includes('data-act="twcmp"'), "chips, range and previous period");
  assert.ok(html.includes("Min") && html.includes("Ø"), "min / max / mean");
});

test("the hot water history switches measurement and range", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHist;
  await render(panel, () => { panel._tab = "warm"; });
  panel._click({ composedPath: () => [{ dataset: { act: "twmetric", v: "power" } }] });
  const power = await render(panel, () => { panel._tab = "warm"; });
  assert.ok(!power.includes("Σ") && power.includes(" W"), "power: unit, no energy sum column");
  assert.ok(!power.slice(power.indexOf('class="ch"')).includes("Soll PV 60°"), "no target lines on the power curve");
  const month = await render(panel, () => { panel._tab = "warm"; panel._histRange = "30d"; });
  check(month);
  assert.ok(month.includes('class="ch"') && !month.includes("Heizzeit:"), "statistics for long ranges, no heating time under the chart, no phases");
  const prev = await render(panel, () => { panel._tab = "warm"; panel._histRange = "24h"; panel._hcmp = true; });
  assert.ok(prev.includes("Vorzeitraum"), "previous period series");
  panel._hcmp = false;
});

test("without any history the hot water card says so", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHass; // no history behind the websocket
  const html = await render(panel, () => { panel._tab = "warm"; panel._histRange = "24h"; });
  assert.ok(html.includes("Keine Verlaufsdaten.") && !html.includes('class="ch"'), "note instead of a chart");
  check(html);
});

test("the header icons have a fixed size, so the header stays one row high", async () => {
  const fs = await import("node:fs");
  const css = fs.readFileSync(new URL("lib/styles.js", WWW), "utf8");
  assert.match(css, /\.panel \.li \{ width: 20px; height: 20px;/);
  assert.match(css, /\.panel \.bar-top \{[^}]*min-height: 56px;/);
});

test("the main picture shows status, power, today's energy and heating time, and the flow only while heating", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHist;
  const html = await render(panel, () => { panel._tab = "warm"; });
  check(html);
  assert.ok(html.includes('class="twhsvg heat"'), "heating: the flow and the fan are animated");
  assert.ok(html.includes("Energie heute") && html.includes("Heizzeit heute") && html.includes(">Oberteil</span>"), "value rows");
  assert.ok(!html.includes("Heizt seit"), "heating, but the start of the run is unknown: no empty row");
  assert.ok(html.slice(html.indexOf('class="twhead'), html.indexOf('class="twgrid')).includes("<b>Heizt mit PV-Überschuss</b>"), "state and program in the head card");
  const running = new X.ProxonFwtPanel();
  running.hass = { ...twHist, callWS: async (m) => (m.type === "history/history_during_period" && m.entity_ids.includes("sensor.tw_power") ? { "sensor.tw_power": twRows([[2, 0], [0.01, 389]]) } : twHist.callWS(m)) };
  assert.ok((await render(running, () => { running._tab = "warm"; })).includes("Heizt seit"), "a known start is listed");
  const idle = { ...twHist, states: { ...twStates, "sensor.tw_power": { ...twStates["sensor.tw_power"], state: "0" } } };
  const p2 = new X.ProxonFwtPanel();
  p2.hass = idle;
  const rest = await render(p2, () => { p2._tab = "warm"; });
  assert.ok(rest.includes('class="twhsvg "') && rest.includes("<b>bereit</b>"), "idle: no animation, tile says bereit");
  assert.ok(!rest.includes("Heizt seit"));
});

test("heating runs are added up from the power curve", () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  assert.deepEqual(panel._twRuns([[0, 0], [100, 389], [200, 0], [300, 400]], 400), { heat: 200, since: 300 });
  assert.deepEqual(panel._twRuns([[0, 389], [100, 0]], 150), { heat: 100, since: null });
  assert.deepEqual(panel._twRuns([], 10), { heat: 0, since: null });
  assert.deepEqual(panel._twRuns([[0, 100], [10, 100.5]], 20), { heat: 10, since: 10 }, "exactly 100 W does not count as heating");
});

test("the target scale shows zones, marks, pointer and the switching band", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHist;
  const html = await render(panel, () => { panel._tab = "warm"; });
  check(html);
  assert.ok(html.includes('aria-label="Regelung: Minimum 42°, Normal 53°, PV 60°, jetzt 54,2°"'), "the targets are named for screen readers");
  assert.ok(html.includes("jetzt 54,2°</span>"), "pointer at the water temperature");
  for (const z of ["unter Minimum", "heizt", "halten", "Soll erreicht"]) assert.ok(html.includes(`title="${z}"`), `zone ${z}`);
  const full = panel._twScale(panel._d.twwp[0]); // the dashboard card keeps labels and legend
  assert.ok(full.includes("Minimum 42°</span>") && full.includes("Soll erreicht</span>"), "marks and legend outside the panel tab");
  assert.ok(!html.includes('aria-label="Heute"'), "no separate day strip: the history shows the programs");
  const sm = panel._twScale({ ents: {}, id: "tw1" });
  assert.equal(sm, "", "without the numbers there is no scale");
  const nodata = new X.ProxonFwtPanel();
  nodata.hass = twHass; // no history
  assert.ok((await render(nodata, () => { nodata._tab = "warm"; })).includes("jetzt 54,2°"), "the scale needs no history");
});

test("one Operation card: switch, PV status, enables and the last decision; no separate program bar or decision card", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHass;
  const html = await render(panel, () => { panel._tab = "warm"; });
  check(html);
  const op = html.slice(html.indexOf('class="twc"')); // the decision sits in the status bar above the grid, the rest in the control card
  assert.ok(op.includes("Probelauf: zeigt nur an") && op.includes('data-act="twctl"') && op.includes("Automatik") === false, "dry-run switch");
  assert.ok(op.includes("Freigabe Normal: an") && op.includes("Freigabe PV: aus"), "both enables, quietly");
  assert.ok(op.includes("Heizt mit PV-Überschuss") && op.includes("Geprüft vor"), "what was decided, and when");
  assert.ok(op.includes("Geplante Schaltungen"), "planned switching is listed when there is one");
  assert.ok(!html.includes('class="twprog"') && !html.includes("Das Programm wählt der Regler"), "the program bar is gone");
  assert.equal((html.match(/<ha-card>/g) || []).length, 3, "main picture, control (scale, targets, hysteresis), history");
  const idle = { ...twHass, states: { ...twStates, "sensor.tw_planned": { ...twStates["sensor.tw_planned"], state: "0" } } };
  const p2 = new X.ProxonFwtPanel();
  p2.hass = idle;
  assert.ok(!(await render(p2, () => { p2._tab = "warm"; })).includes("Geplante Schaltungen"), "nothing planned: no row");
});

test("the page is a grid: main picture and operation, scale and day, then the history; legend swatches and compact steppers", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHist;
  const html = await render(panel, () => { panel._tab = "warm"; });
  check(html);
  const order = ["tw-hero", "tw-op", "tw-hist"].map((c) => html.indexOf(`class="${c}"`));
  assert.ok(order.every((v) => v > 0) && order.every((v, k) => k === 0 || v > order[k - 1]), "three areas in reading order for the narrow layout");
  assert.ok(!html.includes("tw-day"), "the day card is gone");
  assert.ok(html.includes('class="twgrid"') && html.includes('class="twc"'));
  assert.ok(!html.includes("Ein Fühler in der Mitte des Speichers: Das Wasser ist einheitlich gefüllt.</div>"), "the explanation is a tooltip, not a text line");
  assert.ok(html.includes("<title>Ein Fühler in der Mitte des Speichers"), "tooltip of the main picture");
  assert.ok(html.includes('class="legend"') && html.includes("<i style=\"background:"), "legend with colour swatches (in the card header)");
  const css = (await import("node:fs")).readFileSync(new URL("lib/styles.js", WWW), "utf8");
  assert.match(css, /@container \(min-width: 1000px\)[\s\S]*\.tw-hero[\s\S]*\.tw-hist/);
});

test("the history legend names how long each program ran in the shown range", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHist;
  const html = await render(panel, () => { panel._tab = "warm"; panel._histRange = "24h"; });
  check(html);
  // twData programs: minimum 18 h to 14 h ago (4 h), normal 14 h to 9 h (5 h), pv 9 h to 5 h (4 h), off after that
  const legend = html.slice(html.indexOf('class="legend"', html.indexOf('class="ch"')));
  assert.ok(legend.includes("PV-Betrieb 4 h 0 min") && legend.includes("Normalbetrieb 5 h 0 min") && legend.includes("Minimumbetrieb 4 h 0 min"), "time per program, with the long names");
  assert.ok(!legend.includes("Nachtabschaltung"), "a program that did not run is not listed");
  // the tooltip names only the program, without the duration
  assert.deepEqual(panel._cm.phases.map((p) => p.label).sort(), ["Legionellenschutz", "Minimumbetrieb", "Nachtabschaltung", "Normalbetrieb", "PV-Betrieb"]);
});

test("the targets can be switched off in the water curve and then no longer stretch its scale", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHist;
  const chartPart = (html) => html.slice(html.indexOf('class="ch"'));
  const on = await render(panel, () => { panel._tab = "warm"; panel._histRange = "24h"; });
  assert.ok(on.includes('data-act="twrefs"') && on.includes('aria-pressed="true"'), "button, pressed by default");
  assert.ok(chartPart(on).includes("Soll PV 60°"), "targets drawn");
  const hiOn = panel._cm.hi;
  panel._click({ composedPath: () => [{ dataset: { act: "twrefs" } }] });
  const off = await render(panel, () => { panel._tab = "warm"; });
  assert.ok(off.includes('aria-pressed="false"') && !chartPart(off).includes("Soll PV 60°"), "lines gone");
  assert.ok(panel._cm.hi <= hiOn, "the scale no longer includes the targets");
  const power = await render(panel, () => { panel._twMetric = "power"; panel._tab = "warm"; });
  assert.ok(!power.includes('data-act="twrefs"'), "only on the water curve");
  panel._twRefs = true; panel._twMetric = "water";
});

test("a reference line at the top edge gets its label below the line, so it is not cut off", () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const now = Date.now() / 1000, h = 3600;
  const series = [{ label: "Wasser", color: "#378ADD", pts: [[now - 20 * h, 41], [now - 1 * h, 52]] }];
  const html = panel._chart(series, { range: "24h", unit: "°", refs: [{ v: 60, label: "Soll PV 60°" }, { v: 45, label: "Soll 45°" }] });
  const y = (label) => Number(new RegExp(`y="([\\d.]+)"[^>]*>${label}</text>`).exec(html)[1]);
  const line = (v) => panel._cm.y(v);
  assert.ok(y("Soll PV 60°") > line(60), "top edge: label below its line");
  assert.ok(y("Soll 45°") < line(45), "inside the chart: label above its line");
  assert.ok(y("Soll PV 60°") > 0, "inside the picture");
});

test("the wide hot water layout: hero left and control right at the same height, history over the full width", async () => {
  const css = (await import("node:fs")).readFileSync(new URL("lib/styles.js", WWW), "utf8");
  const wide = css.slice(css.indexOf("@container (min-width: 1000px) {\n  .twgrid"));
  assert.match(wide, /\.tw-hero, \.tw-op \{ align-self: stretch; \}/);
  assert.match(css, /\.tw-op \{ grid-column: 2; grid-row: 1; \}/);
  assert.match(css, /\.tw-hist \{ grid-column: 1 \/ -1; grid-row: 2; \}/);
  assert.match(css, /\.twgrid \{ display: grid;[^}]*align-items: start;/);
});
test("the scale shows 65 degrees although the targets stop at 60, so the PV switching band above 60 is visible", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHass;
  const html = await render(panel, () => { panel._tab = "warm"; });
  const from = html.indexOf('class="twsc2 mini"');
  const scale = html.slice(from, html.indexOf('class="twts"', from));
  assert.ok(from > 0 && scale.includes(">65°</span>") && !scale.includes(">70"), "the axis ends at 65");
  assert.ok(html.includes("Bis das Wasser 61° erreicht"), "the stop point 61 lies on the scale");
});

test("the housing in the main picture is clearly taller than wide, and everything inside it lies inside", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHass;
  const html = await render(panel, () => { panel._tab = "warm"; });
  const m = /<rect width="(\d+)" height="(\d+)" rx="\d+" fill="var\(--card-background-color\)"/.exec(html);
  assert.ok(m, "housing outline");
  const [w, h] = [Number(m[1]), Number(m[2])];
  assert.ok(h / w >= 1.3 && h / w <= 2.3, `aspect ${(h / w).toFixed(2)} looks like a standing unit`);
  const vb = /viewBox="0 0 (\d+) (\d+)" role="img" aria-label="Speicher/.exec(html);
  assert.ok(vb && Number(vb[2]) >= h + 10, "the picture is high enough for the housing");
  assert.ok(Number(vb[1]) >= 8 + w + 120, "and wide enough, with room for the target labels");
});

test("the lane chart stacks measurements on one time axis, each lane with its own scale, with shared bands, legend and crosshair data", () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const now = Date.now() / 1000, h = 3600;
  const pts = (arr) => arr.map(([hh, v]) => [now - hh * h, v]);
  const deg = (v) => `${Math.round(v)}°`, w = (v) => `${Math.round(v)} W`;
  const lanes = [
    { h: 150, axis: true, series: [{ label: "Wasser", color: "#378ADD", pts: pts([[20, 41], [10, 47], [2, 58]]), kind: "line", fmt: deg }], refs: [{ v: 60, label: "Soll PV 60°" }] },
    { h: 90, axis: false, series: [
      { label: "PV-Leistung", short: "PV", color: "#f2a516", kind: "area", pts: pts([[20, 0], [10, 3000], [2, 500]]), fmt: w },
      { label: "Leistung", short: "WP", color: "#185FA5", kind: "line", pts: pts([[20, 0], [10, 400], [2, 0]]), fmt: w, energy: true }] },
    { h: 56, axis: true, series: [{ label: "Luft", color: "#D85A30", pts: pts([[20, 3], [10, 8], [2, 6]]), kind: "line", fmt: deg }], refs: [{ v: 5, label: "PV-Betrieb ab 5°" }] },
  ];
  const phases = [{ iv: [[now - 12 * h, now - 6 * h]], color: "#3fa660", label: "PV-Betrieb", legend: "PV-Betrieb 6 h 0 min" }];
  const html = panel._laneChart(lanes, { range: "24h", phases });
  assert.ok(!html.includes("NaN") && !html.includes("undefined"));
  assert.equal((html.match(/<svg class="ch"/g) || []).length, 1, "one chart");
  assert.ok(html.includes("Soll PV 60°") && html.includes("PV-Betrieb ab 5°"), "reference lines in their lanes");
  assert.ok(html.includes("<polygon") && html.includes(">PV</text>") && html.includes(">WP</text>"), "the lane without axis: area plus the names of the two curves");
  assert.ok(html.includes('fill="#3fa660" opacity=".18"') && html.includes("PV-Betrieb 6 h 0 min"), "phase band through all lanes, legend with the time");
  assert.ok(html.includes("<b>3.000 W</b>") || html.includes("<b>3000 W</b>"), "max of the PV curve in the table");
  assert.ok(!html.includes("Σ"), "no energy sum column");
  const m = panel._cm, top = m.pt, bottom = m.H - m.pb;
  assert.equal(m.series.length, 4);
  for (const s of m.series) {
    for (const [, v] of s.pts) { const yy = s.y(v); assert.ok(yy >= top - 0.5 && yy <= bottom + 0.5, `${s.label}: ${yy} inside ${top}..${bottom}`); }
    assert.equal(typeof s.fmt, "function", "each curve brings its own number format for the tooltip");
  }
  const [water, pv, power, air] = m.series;
  assert.ok(Math.max(...water.pts.map((p) => water.y(p[1]))) < Math.min(...air.pts.map((p) => air.y(p[1]))), "the water lane lies above the air lane");
  assert.ok(pv.y(3000) < pv.y(0) && power.y(400) < power.y(0), "each curve rises with its own scale");
  assert.ok(Math.abs(pv.y(3000) - (power.y(400))) < 20, "both curves of the unlabelled lane fill the lane height, whatever their units");
});

test("the hot water history starts with 'All' in lanes, the chip comes first, and a single measurement is one click away", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHist;
  panel._twMetric = undefined;
  const html = await render(panel, () => { panel._tab = "warm"; panel._histRange = "24h"; panel._hcmp = false; });
  check(html);
  const chips = [...html.matchAll(/data-act="twmetric" data-v="(\w+)"/g)].map((x) => x[1]);
  assert.deepEqual(chips, ["all", "water", "power", "pv", "outer"], "'All' first, then the single measurements");
  assert.ok(/class="vbtn a" data-act="twmetric" data-v="all"/.test(html), "'All' is selected by default");
  const chart = html.slice(html.indexOf('class="ch"'));
  assert.ok(chart.includes("Soll PV 60°") && chart.includes("PV-Betrieb ab 5°"), "targets in the water lane, the PV limit in the air lane");
  assert.ok(chart.includes("<polygon") && chart.includes(">WP</text>") && chart.includes(">PV</text>"), "power lane with the PV area");
  assert.ok(/data-act="twcmp" data-v="[a-z_]+"/.test(html) && !/data-act="twcmp"[^>]*disabled/.test(html), "previous period in the lane view switches to the first measurement");
  const model = panel._cm;
  assert.equal(model.series.length, 4, "four curves with crosshair data");
  // one measurement
  panel._click({ composedPath: () => [{ dataset: { act: "twmetric", v: "water" } }] });
  const water = await render(panel, () => { panel._tab = "warm"; });
  assert.ok(/class="vbtn a" data-act="twmetric" data-v="water"/.test(water) && !water.slice(water.indexOf('class="ch"')).includes(">WP</text>"), "single measurement: the normal chart");
  assert.ok(/data-act="twcmp" data-v=""/.test(water), "previous period toggles in a single view");
  panel._click({ composedPath: () => [{ dataset: { act: "twmetric", v: "all" } }] });
  assert.ok(/class="vbtn a" data-act="twmetric" data-v="all"/.test(await render(panel, () => { panel._tab = "warm"; })), "and back to 'All'");
});

test("the lane view honours the targets switch, the range and the configured PV limit", async () => {
  const settings = [{ ...twSettings[0], twwp: [{ ...twSettings[0].twwp[0], pv_min_outer: 7 }] }];
  const hass7 = { ...twHist, callWS: async (m) => (m.type === "proxon_modbus/settings" ? settings : twHist.callWS(m)) };
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass7;
  panel._twMetric = "all"; panel._twRefs = true;
  const on = await render(panel, () => { panel._tab = "warm"; panel._histRange = "24h"; });
  assert.ok(on.includes("PV-Betrieb ab 7°"), "limit from the settings");
  panel._click({ composedPath: () => [{ dataset: { act: "twrefs" } }] });
  const off = await render(panel, () => { panel._tab = "warm"; });
  assert.ok(!off.slice(off.indexOf('class="ch"')).includes("Soll PV 60°"), "targets switched off in the water lane");
  assert.ok(off.slice(off.indexOf('class="ch"')).includes("PV-Betrieb ab 7°"), "the PV limit stays");
  const month = await render(panel, () => { panel._tab = "warm"; panel._histRange = "30d"; });
  check(month);
  assert.ok(month.includes('class="ch"') && !month.includes("Heizzeit:"), "statistics: lanes without program bands");
  panel._twRefs = true; panel._histRange = "24h"; panel._twMetric = undefined;
});

// ---- FWT history: chips, lanes, tables ------------------------------------------
const fwtRows = (id) => {
  const now = Date.now() / 1000, bin = id.startsWith("binary_sensor.");
  return [[20, 1], [14, 3], [8, 2], [2, 4]].map(([h, k]) => ({ lu: now - h * 3600, s: bin ? (k % 2 ? "on" : "off") : String(10 * k + (id.includes("compressor_speed") ? 3000 : 0)) }));
};
const fwtHist = { ...hass, callWS: async (m) => {
  if (m.type === "history/history_during_period") return Object.fromEntries(m.entity_ids.map((i) => [i, fwtRows(i)]));
  if (m.type === "recorder/statistics_during_period") return Object.fromEntries(m.statistic_ids.map((i) => [i, [1, 2, 3, 4].map((k) => ({ start: Date.now() - k * 36e5, mean: 10 * k, change: 0.5 }))]));
  return hass.callWS(m);
} };
const histPanel = async (prep = () => {}) => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = fwtHist;
  const html = await render(panel, () => { panel._tab = "history"; panel._histRange = "24h"; panel._hcmp = false; prep(panel); });
  return { panel, html };
};
const clickAct = (panel, act, v) => panel._click({ composedPath: () => [{ dataset: { act, v } }] });
const again = (panel) => render(panel, () => { panel._tab = "history"; });

test("the 24 h heat recovery history corrects the inlet while the preheater is on, like the sensor", async () => {
  const card = new X.ProxonFwtCard();
  card.setConfig({ sections: ["schema"] });
  card.hass = hass;
  await render(card, () => {});
  const c = card._d.central, now = Date.now() / 1000;
  const rows = { [c.temp_pre_evaporator]: "10.4", [c.temp_extract_air]: "20.6", [c.temp_fresh_air]: "-3.4", [c.temp_post_preheat]: "11.2" };
  const ser = async (post) => {
    card._hass = { ...hass, callWS: async (m) => m.type === "history/history_during_period"
      ? Object.fromEntries(m.entity_ids.map((i) => [i, [{ lu: now - 3600, s: i === c.temp_post_preheat ? post : rows[i] }]])) : {} };
    const defs = card._metricDefs(card._d, "eff");
    return (await card._loadSeries("24h", "eff", defs))[0].pts;
  };
  const on = await ser("11.2"), off = await ser("-2.4");
  assert.equal(Math.round(on[0][1]), 83, "preheater on: (20.6-10.4)/(20.6-8.28)");
  assert.equal(Math.round(off[0][1]), 43, "preheater off: plain fresh air");
});

test("a curve that has not changed runs to the end of the range, and the mean counts every value for as long as it held", async () => {
  const card = new X.ProxonFwtCard();
  card.setConfig({ sections: ["schema"] });
  card.hass = hass;
  await render(card, () => {});
  const c = card._d.central, now = Date.now() / 1000;
  card._hass = { ...hass, callWS: async (m) => m.type === "history/history_during_period"
    ? Object.fromEntries(m.entity_ids.map((i) => [i, [{ lu: now - 20 * 3600, s: "0" }, { lu: now - 3600, s: "100" }]])) : {} };
  const defs = card._metricDefs(card._d, "drives");
  const series = await card._loadSeries("24h", "drives", defs);
  const pts = series[0].pts;
  assert.ok(Math.abs(pts[pts.length - 1][0] - now) < 5 && pts[pts.length - 1][1] === 100, "the last value is held up to now");
  // 0 for 19 h, then 100 for 1 h: the mean over time is 100 / 20, not (0 + 100) / 2
  const mean = card.constructor._tmean([[0, 0], [19 * 3600, 100], [20 * 3600, 100]]);
  assert.ok(Math.abs(mean - 5) < 1e-9, `time-weighted mean ${mean}`);
  assert.equal(card.constructor._tmean([[0, 7]]), 7);
  assert.equal(card.constructor._tmean([]), null);
});

test("every switch has a name for screen readers, and a failed history load says so", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const html = await render(panel, () => { panel._tab = "overview"; });
  const switches = html.match(/<ha-switch[^>]*>/g) || [];
  assert.ok(switches.length >= 1, "the overview has the intensive ventilation switch");
  assert.ok(switches.every((x) => /aria-label="[^"]+"/.test(x)), `unnamed switch: ${switches.find((x) => !/aria-label="[^"]+"/.test(x))}`);
  panel._hass = { ...hass, callWS: async (m) => { if (m.type.includes("history") || m.type.includes("statistics")) throw new Error("offline"); return hass.callWS(m); } };
  panel._hc = {};
  await render(panel, () => { panel._tab = "history"; panel._histRange = "24h"; panel._metric = "temp"; });
  await tick(); await tick();
  const err = await render(panel, () => { panel._tab = "history"; panel._metric = "temp"; panel._sig = ""; });
  assert.ok(err.includes("konnte nicht geladen werden") && !err.includes("Keine Verlaufsdaten"), "an error is not 'no data'");
});

test("the history tab redraws live updates at most every three seconds, other tabs at once", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  await render(panel, () => { panel._tab = "history"; });
  const before = panel._lastDraw;
  const keep = states["sensor.power_consumption"].state;
  try {
    states["sensor.power_consumption"].state = "777";
    panel.hass = { ...hass, states: { ...states } };
    assert.equal(panel._lastDraw, before, "no new draw inside the window");
    assert.ok(panel._drawTimer, "a later draw is scheduled");
    clearTimeout(panel._drawTimer); panel._drawTimer = null;
    panel._tab = "overview";
    states["sensor.power_consumption"].state = "778";
    panel.hass = { ...hass, states: { ...states } };
    assert.ok(panel._lastDraw >= before && !panel._drawTimer, "other tabs draw at once");
  } finally { states["sensor.power_consumption"].state = keep; }
});

test("the editor offers the unit and keeps the chosen one in the config", async () => {
  const ed = new X.ProxonFwtCardEditor();
  ed._config = {};
  assert.equal(ed._config_from({ ...ed._data({}), device_id: "abc123" }).device_id, "abc123");
  ed._config = { device_id: "abc123" };
  assert.ok(!("device_id" in ed._config_from({ ...ed._data(ed._config), device_id: "" })), "empty again: removed");
});

test("history chips: 'All' first and selected, then the groups; no separate compressor chip; no previous-period switch in 'All'", async () => {
  const { panel, html } = await histPanel();
  check(html);
  const chips = [...html.matchAll(/data-act="metric" data-v="(\w+)"/g)].map((x) => x[1]);
  assert.deepEqual(chips, ["all", "temp", "circuit", "drives", "power", "eff", "co2", "rf"]);
  assert.ok(/class="vbtn a" data-act="metric" data-v="all"/.test(html), "'All' is selected by default");
  assert.ok(!/<button[^>]*data-act="hcmp"/.test(html), "no previous-period switch in the lane view");
  assert.ok(panel._cm.series.length >= 10, "curves of all groups in one chart");
  const tbl = html.slice(html.indexOf('class="hsts"'), html.indexOf("Wärmepumpen-Laufzeit"));
  assert.ok(tbl.length > 100 && !tbl.includes("Σ"), "no sum column in the table (the bar cards below keep theirs)");
  clickAct(panel, "metric", "circuit");
  assert.ok(/<button[^>]*data-act="hcmp"/.test(await again(panel)), "single group: the switch is back");
});

test("the table under a chart has now, min, max and mean; 'now' is the live value of the sensor", async () => {
  const { html } = await histPanel((p) => { p._metric = "temp"; });
  const head = html.slice(html.indexOf('class="hst hh"'), html.indexOf('class="hst hh"') + 400);
  for (const w of ["jetzt", "Min", "Max", "Ø"]) assert.ok(head.toLowerCase().includes(w.toLowerCase()), `column ${w}`);
  const row = html.slice(html.indexOf("</i>Zuluft</span>"));
  assert.ok(row.slice(0, 200).includes("19,4°"), "the now value is the live temperature, not the last point of the curve");
});

test("a click on a table row hides the curve and its scale, a second click shows it again", async () => {
  const { panel } = await histPanel((p) => { p._metric = "temp"; p._hid = {}; });
  const n = panel._cm.series.length;
  clickAct(panel, "ser", "temp|Zuluft");
  const off = await again(panel);
  assert.equal(panel._cm.series.length, n - 1, "one curve less in the plot");
  assert.ok(/class="hst tg off" role="button" tabindex="0" aria-pressed="false" data-act="ser" data-v="temp\|Zuluft"/.test(off), "row stays, dimmed");
  clickAct(panel, "ser", "temp|Zuluft");
  await again(panel);
  assert.equal(panel._cm.series.length, n, "back");
});

test("in the refrigerant circuit the compressor temperature starts hidden", async () => {
  const { panel, html } = await histPanel((p) => { p._metric = "circuit"; p._hid = {}; });
  assert.ok(/hst tg off[^>]*data-v="circuit\|Kompressor"/.test(html), "row dimmed");
  assert.equal(panel._cm.series.length, 5, "five curves in the plot");
  clickAct(panel, "ser", "circuit|Kompressor");
  await again(panel);
  assert.equal(panel._cm.series.length, 6, "shown on click");
});

test("the table folds away and leaves the curve names as switches", async () => {
  const { panel, html } = await histPanel((p) => { p._metric = "temp"; p._hstOpen = true; });
  assert.ok(html.includes('class="hsts"') && html.includes('data-act="hsts" aria-expanded="true"'));
  clickAct(panel, "hsts");
  const folded = await again(panel);
  assert.ok(!folded.includes('class="hsts"') && folded.includes('aria-expanded="false"'), "table gone");
  assert.ok(/class="legend hlg"[^]*data-act="ser"/.test(folded), "the curve names stay clickable");
  clickAct(panel, "hsts");
  assert.ok((await again(panel)).includes('class="hsts"'), "and open again");
});

test("all line charts have the same height; a key figure link opens its chip", async () => {
  const { html } = await histPanel((p) => { p._metric = "temp"; });
  const { CHART_H } = await import(new URL("lib/constants.js", WWW).href);
  const chart = html.slice(html.indexOf('<svg class="ch"')); // not the line icons of the header
  assert.ok(chart.includes(`viewBox="0 0 ${chart.match(/viewBox="0 0 (\d+) \d+"/)[1]} ${CHART_H}"`), "single chart has CHART_H");
  const panel = new X.ProxonFwtPanel();
  panel.hass = fwtHist;
  const ov = await render(panel, () => { panel._tab = "overview"; });
  check(ov);
  assert.ok(/class="ktile go"[^>]*data-act="kpi" data-v="power"[^]*?Kompressor 2\.400 rpm/.test(ov), "tile with power and speed");
  clickAct(panel, "kpi", "drives");
  const hist = await render(panel, () => {});
  assert.ok(/class="vbtn a" data-act="metric" data-v="drives"/.test(hist), "the drives chip is selected");
});

test("central PTC power and energy sensors show as tiles in the rooms summary", async () => {
  ent("sensor.ptc_w", "central", {}, "1.2", { device_class: "power", unit_of_measurement: "kW" });
  ent("sensor.ptc_e", "central", {}, "2500", { device_class: "energy", unit_of_measurement: "Wh" });
  const panel = new X.ProxonFwtPanel();
  panel.hass = { ...hass, callWS: async (m) => (m.type === "proxon_modbus/settings" ? [{ device_id: "central", ptc_power_entity: "sensor.ptc_w", ptc_energy_entity: "sensor.ptc_e" }] : {}) };
  const html = await render(panel, () => { panel._tab = "rooms"; });
  check(html);
  assert.ok(html.includes("1,20") && html.includes("kW"), "power tile");
  assert.ok(html.includes("2,50") && html.includes("kWh"), "energy tile");
});

test("PTC shows in the overview as a count in the rooms tile; its sensors appear in diagnosis and history", async () => {
  ent("sensor.ptc_w", "central", {}, "1.2", { device_class: "power", unit_of_measurement: "kW" });
  ent("sensor.ptc_e", "central", {}, "412", { device_class: "energy", unit_of_measurement: "kWh" });
  const panel = new X.ProxonFwtPanel();
  panel.hass = { ...hass, callWS: async (m) => (m.type === "proxon_modbus/settings" ? [{ device_id: "central", ptc_power_entity: "sensor.ptc_w", ptc_energy_entity: "sensor.ptc_e" }] : {}) };
  let html = await render(panel, () => { panel._tab = "overview"; });
  check(html);
  assert.ok(html.includes("1 PTC aktiv"), "rooms tile with the PTC count");
  assert.ok(html.includes("Kompressor 2.400 rpm"), "the compressor stays in the heat pump tile");
  html = await render(panel, () => { panel._tab = "diag"; });
  check(html);
  assert.ok(html.includes("PTC-Zusatzheizung") && html.includes("pseg"), "diagnosis tile with room segments");
  assert.ok(html.includes("PTC-Verbrauch gesamt") && html.includes("412"), "meter reading");
  html = await render(panel, () => { panel._tab = "history"; panel._metric = "ptc"; });
  check(html);
  assert.ok(html.includes('data-v="ptc"'), "PTC chip in the history");
});

test("without PTC sensors the heat pump tile is the same", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const html = await render(panel, () => { panel._tab = "overview"; });
  assert.ok(html.includes("Kompressor 2.400 rpm") && !html.includes("Räumen heizen"));
});

test("values of one entity open its more-info dialog", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const html = await render(panel, () => { panel._tab = "rooms"; });
  assert.ok(html.includes('data-act="more" data-v="sensor.room0_co2"'), "CO2 chip is a link");
  assert.ok(html.includes('data-act="more" data-v="climate.room0"'), "ring value is a link");
  const seen = [];
  panel.dispatchEvent = (ev) => { seen.push(ev); return true; };
  globalThis.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
  panel._click({ composedPath: () => [{ dataset: { act: "more", v: "sensor.room0_co2" } }] });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].type, "hass-more-info");
  assert.equal(seen[0].detail.entityId, "sensor.room0_co2");
  const diag = await render(panel, () => { panel._tab = "diag"; });
  assert.ok(diag.includes('data-act="more" data-v="sensor.temp_supply_air"'), "measurement rows are links");
});

test("values in schema, operation, diagnosis, status, hints and hot water open their entity", async () => {
  const link = (html, id, what) => assert.ok(html.includes(`data-act="more" data-v="${id}"`), `${what}: ${id}`);
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  let html = await render(panel, () => { panel._tab = "overview"; });
  for (const id of ["sensor.temp_supply_air", "sensor.temp_fresh_air", "sensor.temp_evaporator", "sensor.fan_speed_supply", "sensor.fan_speed_extract", "sensor.temp_compressor", "sensor.heat_recovery"]) link(html, id, "schema or operation");
  link(await render(panel, () => { panel._hintsOpen = true; }), "binary_sensor.error_system", "status in the hints");
  panel._hintsOpen = false;
  html = await render(panel, () => { panel._tab = "diag"; });
  for (const id of ["sensor.compressor_speed", "sensor.hp_runtime_today", "binary_sensor.error_system", "binary_sensor.heat_pump_heating"]) link(html, id, "diagnosis");
  const tw = new X.ProxonFwtPanel();
  tw.hass = twHass;
  html = await render(tw, () => { tw._tab = "warm"; });
  for (const id of ["sensor.tw_water", "sensor.tw_outer", "sensor.tw_pv", "sensor.tw_power"]) link(html, id, "hot water");
});

test("the dashboard card links its values to their entities", async () => {
  const card = new X.ProxonFwtCard();
  card.setConfig({ sections: X.ALL_SECTIONS });
  card.hass = hass;
  const html = await render(card, () => { card._ropen = new Set(["climate.room0"]); }); // the room details sit in a popup
  check(html);
  for (const id of ["sensor.temp_supply_air", "sensor.temp_fresh_air", "sensor.compressor_speed", "sensor.temp_evaporator", "sensor.temp_pre_evaporator",
    "binary_sensor.error_system", "binary_sensor.heat_pump_heating", "climate.room0", "sensor.room0_co2", "sensor.heat_recovery", "sensor.power_consumption"]) {
    assert.ok(html.includes(`data-act="more" data-v="${id}"`), `card: ${id}`);
  }
  assert.ok(html.includes('class="row first'), "the first status row keeps its style");
});

test("the schema lights the preheater only while the air after it is clearly warmer than the fresh air", async () => {
  const card = new X.ProxonFwtCard();
  card.setConfig({ sections: ["schema"] });
  card.hass = hass;
  const set = (fresh, post) => { states["sensor.temp_fresh_air"].state = fresh; states["sensor.temp_post_preheat"].state = post; };
  const keep = [states["sensor.temp_fresh_air"].state, states["sensor.temp_post_preheat"].state];
  try {
    set("-3.4", "11.2");
    const on = await render(card, () => {});
    check(on);
    assert.ok(on.includes("+14,6 K"), "rise shown while on");
    assert.ok(on.includes("Vorwärmung durch die Wärmepumpe: aktiv"), "tooltip on");
    assert.ok(on.includes('class="phf on"') && on.includes("Die Leitung ist vereinfacht dargestellt"), "feed pipe flowing, marked as simplified");
    set("-1.7", "-0.7");
    const off = await render(card, () => {});
    check(off);
    assert.ok(!off.includes("+1 K") && off.includes("Vorwärmung durch die Wärmepumpe: aus"), "idle while the rise is about 1 K");
    assert.ok(!/ K<\/text>/.test(off), "no rise label while idle");
    assert.ok(off.includes('class="phf "'), "feed pipe stays, idle");
    states["sensor.temp_fresh_air"].state = "unavailable";
    const unk = await render(card, () => {});
    check(unk);
    assert.ok(unk.includes("Zustand unbekannt") && !unk.includes("Wärmepumpe: aus"), "unknown, not 'off', without the fresh air temperature");
  } finally { set(...keep); }
});

test("the bypass flag is read as defrost, summer bypass or undetermined, and the schema shows it accordingly", async () => {
  const card = new X.ProxonFwtCard();
  card.setConfig({ sections: ["schema"] });
  card.hass = hass;
  const ids = { bp: "binary_sensor.bypass_active", cool: "binary_sensor.heat_pump_cooling", heat: "binary_sensor.heat_pump_heating", rpm: "sensor.compressor_speed", fresh: "sensor.temp_fresh_air" };
  const keep = Object.values(ids).map((i) => [i, states[i].state]);
  const set = (o) => { for (const [k, v] of Object.entries(o)) states[ids[k]].state = v; };
  const kind = async (o) => { set({ bp: "on", cool: "off", heat: "on", rpm: "4900", fresh: "-3", ...o }); await render(card, () => {}); return card._bypassKind(); };
  try {
    assert.equal(await kind({ bp: "off" }), null, "closed");
    assert.equal(await kind({}), "defrost", "bypass + compressor running + cold");
    assert.equal(await kind({ fresh: "22" }), "summer", "warm");
    assert.equal(await kind({ rpm: "0", fresh: "22" }), "summer", "compressor idle");
    assert.equal(await kind({ rpm: "0" }), "summer", "compressor idle, even when cold");
    assert.equal(await kind({ cool: "on" }), "summer", "cooling is never defrosting");
    assert.equal(await kind({ rpm: "unavailable", heat: "on" }), "defrost", "falls back to the heating flag");
    assert.equal(await kind({ rpm: "unavailable", heat: "unavailable" }), "active", "no heat pump signal: undetermined");
    assert.equal(await kind({ fresh: "unavailable" }), "active", "no fresh air: undetermined (the outside sensor is not mapped either)");
    // schema: defrost keeps the air running through the exchanger, summer takes the detour
    set({ bp: "on", cool: "off", heat: "on", rpm: "4900", fresh: "-3" });
    const d = await render(card, () => {});
    check(d);
    assert.ok(d.includes("Abtauung") && d.includes("Abtau<") && !d.includes("Bypass offen"), "defrost chip and circle");
    assert.ok(!d.includes('class="dim"'), "no dimmed (bypassed) air path while defrosting");
    set({ rpm: "0", fresh: "22", heat: "off" });
    const sm = await render(card, () => {});
    check(sm);
    assert.ok(sm.includes("Bypass offen") && sm.includes('class="dim"') && !sm.includes("Abtauung"), "summer bypass as before");
    assert.match(sm, /<g class="dim"><path class="duct" d="[^"]*" stroke="url\(#gE\)"/, "the bypassed path is the extract air, not the fresh air");
    set({ rpm: "unavailable", heat: "unavailable" });
    const un = await render(card, () => {});
    check(un);
    assert.ok(un.includes("Bypass aktiv") && !un.includes("Abtauung"), "neutral text when undetermined");
  } finally { for (const [i, v] of keep) states[i].state = v; }
});

test("the card's own heat recovery fallback corrects the inlet while the preheater is on, like the sensor", async () => {
  const card = new X.ProxonFwtCard();
  card.setConfig({ sections: ["schema"] });
  card.hass = hass;
  const keep = ["temp_fresh_air", "temp_post_preheat", "temp_extract_air", "temp_pre_evaporator"].map((k) => [k, states[`sensor.${k}`].state]);
  const set = (f, p, e, x) => { for (const [k, v] of [["temp_fresh_air", f], ["temp_post_preheat", p], ["temp_extract_air", e], ["temp_pre_evaporator", x]]) states[`sensor.${k}`].state = v; };
  try {
    await render(card, () => {});
    const hr = card._d.central.heat_recovery;
    card._d.central.heat_recovery = null; // no integration sensor: the card computes it itself
    set("-3.4", "11.2", "20.6", "10.4");
    assert.equal(card._efficiency(), 83, "preheater on: (20.6-10.4)/(20.6-8.28)");
    set("-1.7", "-0.7", "20.6", "3");
    assert.equal(card._efficiency(), 79, "preheater off: plain fresh air");
    set("-3.4", "unavailable", "20.6", "10.4");
    assert.equal(card._efficiency(), 43, "no sensor after the preheater: plain fresh air");
    card._d.central.heat_recovery = hr;
  } finally { for (const [k, v] of keep) states[`sensor.${k}`].state = v; }
});

test("the card shows its own status card and no dead panel links; the editor lists sections by name", async () => {
  const card = new X.ProxonFwtCard();
  card.setConfig({ sections: ["status", "refrigerant", "heatpump", "schema"] });
  card.hass = hass;
  const html = await render(card, () => {});
  check(html);
  assert.ok(html.includes("Alter") || html.includes("Tag 45"), "filter age line of the card status");
  assert.ok(!/<[a-z][^>]*data-act="tab"/.test(html), "no links to panel tabs in the card");
  assert.ok(!html.includes("Außen ·") && html.includes("Kältekreis und Antriebe"));
  const ed = new X.ProxonFwtCardEditor();
  ed.hass = hass;
  ed.setConfig({ type: "custom:proxon-fwt-card" });
  const flat = (sc) => sc.flatMap((s) => (s.schema ? flat(s.schema) : [s.name]));
  assert.deepEqual(flat(ed._form.schema), ["preset", "layout", "sec_operate", "sec_plant", "sec_details", "order", "title", "show_state", "show_alerts", "default_tab", "overview_tiles", "merge_operation", "operation_items", "schema_view", "rooms_view", "rooms", "hotwater", "hotwater_items", "history_range", "history_metric", "history_metrics", "outdoor_side", "device_id"], "no sensor or speed fields in the editor (only the unit to show)");
  assert.equal(ed._label("alerts"), "Meldungen");
});

test("sections: old names map to the new ones, an explicit list keeps its order, presets and alerts work", async () => {
  const { resolveSections, PRESETS } = await import(new URL("lib/constants.js", WWW).href);
  assert.deepEqual(resolveSections({}), PRESETS.standard);
  assert.deepEqual(resolveSections({ preset: "compact" }), ["overview", "operation"]);
  assert.deepEqual(resolveSections({ preset: "all" }), ["overview", "operation", "schema", "rooms", "hotwater", "status", "refrigerant", "history", "runtime", "energy"]);
  assert.deepEqual(resolveSections({ sections: ["rooms", "fan", "air", "heatpump", "kpi", "mode", "quick", "alerts"] }), ["rooms", "operation", "schema", "overview"], "old names mapped, duplicates dropped, own order kept");
  assert.deepEqual(resolveSections({ sections: ["rooms"], preset: "all" }), ["rooms"], "an explicit list wins over the preset");
  assert.throws(() => resolveSections({ sections: ["nope"] }));
  const card = new X.ProxonFwtCard();
  card.setConfig({ preset: "compact" });
  card.hass = hass;
  const html = await render(card, () => {});
  check(html);
  assert.ok(html.includes("ovw") && html.includes("Zuluft") && html.includes("Komfort") && html.includes("opw bare"), "overview with the controls in one card");
  assert.ok(!html.includes("Kältekreis") && !html.includes('class="rooms"'));
  assert.equal(html.split("<ha-card").length - 1, 1, "compact is a single card");
  // the editor writes a preset, or an explicit list once sections are changed
  const ed = new X.ProxonFwtCardEditor();
  ed.hass = hass;
  ed.setConfig({ type: "custom:proxon-fwt-card" });
  assert.deepEqual(ed._config_from({ ...ed._data(ed._config), preset: "all" }), { type: "custom:proxon-fwt-card", preset: "all" });
  assert.deepEqual(ed._config_from({ ...ed._data(ed._config), preset: "standard" }), { type: "custom:proxon-fwt-card" });
  const custom = ed._config_from({ ...ed._data(ed._config), sec_details: ["history"] });
  assert.deepEqual(custom.sections, ["overview", "operation", "schema", "rooms", "hotwater", "status", "history"]);
  assert.equal(custom.preset, undefined);
  assert.equal(ed._data(custom).preset, "custom");
});

test("tabs layout: one card with head and tab bar, the tab shows its sections, a click switches", async () => {
  const card = new X.ProxonFwtCard();
  card.setConfig({ preset: "all", layout: "tabs" });
  card.hass = hass;
  let html = await render(card, () => {});
  check(html);
  assert.ok(html.includes("tabcard") && html.includes("ctabs"));
  for (const t of ["overview", "rooms", "maintenance", "history"]) assert.ok(html.includes(`data-act="ctab" data-v="${t}"`), `tab ${t}`);
  assert.ok(html.includes("ovh") && html.includes("Zuluft") && html.includes("opw bare"), "first tab: head, figures, controls");
  assert.ok(!html.includes("Kältekreis und Antriebe") && !html.includes('class="rgrid'), "other tabs are not rendered");
  html = await render(card, () => { card._ctab = "maintenance"; });
  assert.ok(html.includes("Kältekreis und Antriebe") && html.includes("Gerätefilter") && html.includes("ovh"), "maintenance tab keeps the head");
  card._click({ composedPath: () => [{ dataset: { act: "ctab", v: "rooms" } }] });
  assert.equal(card._ctab, "rooms");
  html = await render(card, () => {});
  assert.ok(html.includes("Wohnen") && !html.includes("Gerätefilter"));
  const one = new X.ProxonFwtCard();
  one.setConfig({ sections: ["rooms"], layout: "tabs" });
  one.hass = hass;
  assert.ok(!(await render(one, () => {})).includes('class="ctabs'), "a single tab shows no tab bar");
  const ord = new X.ProxonFwtCard();
  ord.setConfig({ sections: ["operation", "overview", "rooms"], layout: "tabs" });
  ord.hass = hass;
  const oh = await render(ord, () => {});
  const body = oh.slice(oh.indexOf('class="cbody'));
  assert.ok(body.indexOf("opw bare") >= 0 && body.indexOf("opw bare") < body.indexOf("Zuluft"), "an own order puts the controls above the figures in the tab");
  assert.ok(oh.includes('data-v="overview" aria-label="Überblick"'), "the tab keeps its name");
  assert.throws(() => new X.ProxonFwtCard().setConfig({ layout: "grid" }));
  const ed = new X.ProxonFwtCardEditor();
  ed.hass = hass;
  ed.setConfig({ layout: "tabs" });
  assert.equal(ed._data(ed._config).layout, "tabs");
  assert.equal(ed._config_from({ ...ed._data(ed._config), layout: "stacked" }).layout, undefined);
});

test("the whole room card opens the details, its own controls keep their action", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const html = await render(panel, () => { panel._tab = "rooms"; panel._rview = "cards"; });
  assert.ok(/<div class="rc" data-act="rtoggle" data-v="0">/.test(html), "card is the click target");
  assert.ok(/class="soll" data-room="0" data-act="noop"[^>]*--c:#[0-9a-fA-F]{6}/.test(html), "the bar is coloured by the state, the slider keeps its own action");
  assert.ok(html.includes('data-act="more" data-v="sensor.room0_co2"') && html.includes('data-act="rstep"'), "chips and steps are still their own targets");
  // the innermost element with an action wins: a click in the empty part of the card reaches the card
  panel._click({ composedPath: () => [{ dataset: {} }, { dataset: { act: "rtoggle", v: "0" } }, { dataset: {} }] });
  assert.ok(panel._ropen.size === 1, "details open");
});

test("dashboard card room tiles are tinted by state and show PTC once", async () => {
  const card = new X.ProxonFwtCard();
  card.setConfig({ sections: ["rooms"] });
  card.hass = hass;
  const html = await render(card, () => {});
  assert.ok(/class="tile[^"]*" style="--hc:#D85A30;--ha:14%"/.test(html), "the room whose PTC runs is coral");
  assert.ok(!html.includes("mdi:lightning-bolt"), "no second PTC chip next to the heating chip");
});

test("room cards keep one size: no column count per filter result, equal row heights", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const html = await render(panel, () => { panel._tab = "rooms"; panel._rview = "cards"; panel._rfilter = "heat"; });
  assert.ok(html.includes('<div class="rgrid">'), "the grid has no per-result column style");
  assert.ok(html.includes("grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); grid-auto-rows: 1fr"), "fixed tracks, equal rows");
});

test("a room tile of the dashboard card opens its details as a popup and closes again", async () => {
  const card = new X.ProxonFwtCard();
  card.setConfig({ sections: ["rooms"] });
  card.hass = hass;
  let html = await render(card, () => {});
  assert.ok(/class="tile [^"]*" style="[^"]*" data-act="rtoggle" data-v="1"/.test(html), "tiles open the popup");
  assert.ok(!html.includes('class="rdlg"') && !html.includes('class="det"'), "nothing below the list while closed");
  card._click({ composedPath: () => [{ dataset: { act: "rtoggle", v: "1" } }] });
  assert.equal(card._room, 1);
  html = await render(card, () => {});
  check(html);
  assert.ok(html.includes('class="rdlg"') && html.includes('role="dialog"') && html.includes("Schlafen") && html.includes('data-act="up"'), "popup with the room's controls");
  assert.ok(/class="tile s /.test(html) || /class="tile [^"]*\bs\b/.test(html), "the open room's tile is marked");
  card._click({ composedPath: () => [{ dataset: { act: "rclose" } }] });
  html = await render(card, () => {});
  assert.ok(!html.includes('class="rdlg"'), "closed again");
  // the list view opens the popup too
  html = await render(card, () => { card._view = "list"; });
  assert.ok(/class="rw [^"]*" role="button" tabindex="0" style="[^"]*" data-act="rtoggle"/.test(html));
});

test("the room popup curve has a fixed thin stroke that does not scale with the width", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = { ...hass, callWS: async (m) => (m.type === "history/history_during_period" ? { "climate.room0": [{ s: "heat", a: { current_temperature: 20.1, temperature: 21 }, lu: Date.now() / 1000 - 7200 }, { s: "heat", a: { current_temperature: 20.8, temperature: 21 }, lu: Date.now() / 1000 - 3600 }, { s: "heat", a: { current_temperature: 21, temperature: 21 }, lu: Date.now() / 1000 - 60 }] } : {}) };
  const html = await render(panel, () => { panel._tab = "rooms"; panel._ropen = new Set(["climate.room0"]); });
  assert.ok(/<polyline fill="none" stroke="[^"]+" stroke-width="1\.5"[^>]*vector-effect="non-scaling-stroke"/.test(html), "thin curve with a fixed width");
});

test("the card chip names the state, not only the program", async () => {
  const chipFor = async (reason, program, power) => {
    const q = new X.ProxonFwtCard();
    q.setConfig({ sections: ["hotwater"] });
    q.hass = { ...twHass, states: { ...twStates, "sensor.tw_reason": { ...twStates["sensor.tw_reason"], state: reason }, "sensor.tw_program": { ...twStates["sensor.tw_program"], state: program },
      ...(power ? { "sensor.tw_power": { ...twStates["sensor.tw_power"], state: power } } : {}) } };
    const html = await render(q, () => {});
    const m = /<span class="chip ([^"]*)" title="[^"]*">([^<]*)<\/span>/.exec(html);
    return m ? [m[1], m[2]] : null;
  };
  assert.deepEqual(await chipFor("normal", "normal"), ["a", "Heizt · Normal"]);
  assert.deepEqual(await chipFor("minimum", "minimum"), ["w", "Heizt · Minimum"]);
  assert.deepEqual(await chipFor("target_reached", "normal"), ["", "Soll erreicht · Normal"]);
  assert.deepEqual(await chipFor("none", "normal", "2"), ["", "Pausiert · Normal"]);
  assert.deepEqual(await chipFor("locked", "pv"), ["w", "Wartet · PV"]);
  assert.deepEqual(await chipFor("night", "night"), ["", "Nacht"]);
  assert.deepEqual(await chipFor("sensor_unavailable", "off"), ["r", "Problem"]);
  // the overview tile carries the same state as its last line
  const q = new X.ProxonFwtPanel();
  q.hass = { ...twHass, states: { ...twStates, "sensor.tw_reason": { ...twStates["sensor.tw_reason"], state: "target_reached" }, "sensor.tw_program": { ...twStates["sensor.tw_program"], state: "normal" } } };
  const ov = await render(q, () => { q._tab = "overview"; });
  assert.ok(/<div class="km" title="[^"]*"><span class="dot"[^>]*><\/span><span>Soll erreicht · Normal<\/span>/.test(ov), "state line in the overview tile");
});

test("the control card says in plain words what was decided, for every reason", async () => {
  const cases = { pv: "Heizt mit PV-Überschuss", pv_target_reached: "PV-Soll erreicht", minimum_end: "Minimum erreicht", minimum: "Heizt auf das Minimum",
    night: "Nachtruhe · Wärmepumpe gesperrt", night_end: "Nacht beendet", pv_end: "PV-Überschuss vorbei", normal: "Heizt im Normalbetrieb",
    target_reached: "Soll erreicht", none: "Heizt weiter", locked: "Wartet auf Mindestlauf- oder Pausenzeit", sensor_unavailable: "Wassersensor nicht verfügbar" };
  for (const [reason, text] of Object.entries(cases)) {
    const panel = new X.ProxonFwtPanel();
    panel.hass = { ...twHass, states: { ...twStates, "sensor.tw_reason": { ...twStates["sensor.tw_reason"], state: reason } } };
    const html = await render(panel, () => { panel._tab = "warm"; });
    check(html);
    assert.ok(html.includes(`<b>${text}</b>`), reason);
    assert.ok(!/\{\d\}/.test(html.slice(html.indexOf('class="twst"'), html.indexOf('class="twgrid"'))), `${reason}: no placeholder left`);
  }
  // "none" is only the dead zone of the hysteresis: it must say whether the heat pump runs through it
  const none = async (power, program = "normal") => {
    const q = new X.ProxonFwtPanel();
    q.hass = { ...twHass, states: { ...twStates, "sensor.tw_reason": { ...twStates["sensor.tw_reason"], state: "none" },
      "sensor.tw_power": { ...twStates["sensor.tw_power"], state: power }, "sensor.tw_program": { ...twStates["sensor.tw_program"], state: program } } };
    return render(q, () => { q._tab = "warm"; });
  };
  const running = await none("355");
  assert.ok(running.includes("<b>Heizt weiter</b>") && running.includes("Bis das Wasser 54° erreicht"), "running: keeps heating up to the upper limit");
  assert.ok(!running.includes("Nichts zu tun"), "running: not 'nothing to do'");
  const idle = await none("2");
  assert.ok(idle.includes("<b>Pausiert</b>") && idle.includes("unter 50° fällt"), "idle: says when it starts again");
  assert.ok((await none("355", "pv")).includes("Bis das Wasser 61° erreicht"), "PV program uses the PV limits");
  const cold = new X.ProxonFwtPanel();
  cold.hass = { ...twHass, states: { ...twStates, "sensor.tw_pv_status": { ...twStates["sensor.tw_pv_status"], state: "too_cold" } } };
  assert.ok((await render(cold, () => { cold._tab = "warm"; })).includes("PV gesperrt: zu kalt draußen"), "too cold names what is blocked");
  const night = new X.ProxonFwtPanel();
  night.hass = { ...twHass, states: { ...twStates, "sensor.tw_reason": { ...twStates["sensor.tw_reason"], state: "night" } } };
  assert.ok((await render(night, () => { night._tab = "warm"; })).includes("Heizt erst wieder, wenn das Wasser unter 42° fällt."), "the minimum comes from the target");
  // the three targets sit under the scale as tiles with their own buttons, minimum first
  const p = new X.ProxonFwtPanel();
  p.hass = twHass;
  const html = await render(p, () => { p._tab = "warm"; });
  const i = ["Minimum</small>", "Normalbetrieb</small>", "PV-Betrieb</small>"].map((k) => html.indexOf(k));
  assert.ok(i.every((v) => v > 0) && i[0] < i[1] && i[1] < i[2], "tiles in the order of the scale");
  assert.ok(html.includes('data-v="number.tw_min|1"') || html.includes('data-act="twstep"'), "steps are still twstep buttons");
});

test("entity ids are escaped wherever they are put into data-v", () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const evil = 'sensor.x" onmouseover="alert(1)';
  const html = panel._lk(evil, "v");
  assert.ok(!html.includes(evil) && html.includes("&quot;"), "the quote cannot end the attribute");
  // no template in the sources writes an id into data-v without esc()
  const dir = new URL("../custom_components/proxon_modbus/www/lib/", import.meta.url);
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith(".js"))) {
    const src = fs.readFileSync(new URL(f, dir), "utf8");
    const bad = [...src.matchAll(/data-act="(?:more|twstep|twctl|rptc)" data-v="\$\{(?!esc\()/g)];
    assert.equal(bad.length, 0, `${f}: unescaped entity id in data-v`);
  }
});

test("the card's hot water section shows temperature, targets and the control switch, and is empty without a heat pump", async () => {
  const q = new X.ProxonFwtCard();
  q.setConfig({ sections: ["hotwater"] });
  q.hass = twHass;
  const html = await render(q, () => {});
  assert.ok(html.includes('class="twcard"'), "hot water card present");
  assert.equal((html.match(/data-act="twstep" data-v=/g) || []).length, 6, "three targets with - and +");
  assert.ok(html.includes('data-act="twctl" data-v='), "control switch");
  const none = new X.ProxonFwtCard();
  none.setConfig({ sections: ["hotwater"] });
  assert.equal(none._sec_hotwater({ twwp: [] }), "", "no heat pump, no section");
});

test("hot water section of the card: failed sensor, unavailable switch, missing targets, several pumps, empty card, button names", async () => {
  const card = async (states, cfg = { sections: ["hotwater"] }, hass = twHass) => {
    const q = new X.ProxonFwtCard();
    q.setConfig(cfg);
    q.hass = { ...hass, states: { ...hass.states, ...states } };
    return [q, await render(q, () => {})];
  };
  // failed sensor: no value, no pointer, no unit, tooltip on the chip
  const [, bad] = await card({ "binary_sensor.tw_problem": { ...twStates["binary_sensor.tw_problem"], state: "on" } });
  assert.ok(/<div class="twtemp">–<\/div>/.test(bad), "no value and no unit");
  assert.ok(!bad.includes('class="twpt"'), "no pointer on the scale");
  assert.ok(/<span class="chip r" title="[^"]+">/.test(bad), "chip has a tooltip");
  // switch unavailable: not shown as dry run
  const [, na] = await card({ "switch.tw_control": { ...twStates["switch.tw_control"], state: "unavailable" } });
  assert.ok(na.includes("nicht verfügbar</small>") && !na.includes("Probelauf</small>"), "unavailable, not dry run");
  // buttons name their target
  assert.ok(/aria-label="Minimum senken"/.test(bad) && /aria-label="PV-Betrieb erhöhen"/.test(bad), "button names");
  assert.ok(!/data-act="twstep"[^>]*aria-label="[−+]"/.test(bad), "no bare + or -");
  // no targets: no empty tile grid
  const [q] = await card({});
  const t = q._d.twwp[0];
  const noT = { ...t, ents: Object.fromEntries(Object.entries(t.ents).filter(([k]) => !k.startsWith("twwp_target_"))) };
  assert.ok(!q._twCompact(noT, false).includes('class="twts"'), "no tile grid without targets");
  // several pumps: own title and own clip path each
  const two = q._sec_hotwater({ twwp: [t, { ...t, id: "tw2", name: "Zweite" }] });
  assert.equal((two.match(/<ha-card class="twcard">/g) || []).length, 2);
  assert.ok(two.includes('id="twm' + t.id + '"') && two.includes('id="twmtw2"'), "distinct clip path ids");
  assert.ok(two.includes("Zweite"), "name as title");
  // only hot water chosen and no pump: a hint instead of nothing
  const q2 = new X.ProxonFwtCard();
  q2.setConfig({ sections: ["hotwater"] });
  q2.hass = twHass;
  await render(q2, () => {});
  q2._d = { ...q2._d, twwp: [] };
  q2._render();
  const html = q2.shadowRoot.innerHTML;
  assert.ok(html.includes("keine Daten") && !html.includes('class="twcard"'), "hint instead of an invisible card");
});

test("card options: own section order, chosen rooms, overview figures, header, alerts, start tab, range, invalid values", async () => {
  const mk = async (cfg) => { const q = new X.ProxonFwtCard(); q.setConfig(cfg); q.hass = hass; return [q, await render(q, () => {})]; };
  // order of the list; operation stays merged into the overview at the overview's place
  const [, ord] = await mk({ sections: ["status", "operation", "overview"] });
  assert.ok(ord.indexOf("shield-check-outline") < ord.indexOf('class="ovw"'), "maintenance first");
  assert.ok(ord.includes("opw bare") && !/<ha-card class="opw">/.test(ord), "controls merged, not twice");
  // overview figures and order; header without state
  const [, ov] = await mk({ preset: "compact", overview_tiles: ["fresh", "supply"], show_state: false, title: "Haus" });
  const labels = [...ov.matchAll(/<div class="mini[^"]*"[^>]*><small>([^<]*)<\/small>/g)].map((m) => m[1]);
  assert.deepEqual(labels, ["Frischluft", "Zuluft"]);
  assert.ok(ov.includes("<b>Haus</b>") && !ov.includes('class="spill"'), "title without state pill");
  // chosen rooms in their order; unknown names ignored
  const [q, rm] = await mk({ sections: ["rooms"], rooms: ["Bad & <WC>", "nope", "wohnen"], rooms_view: "list" });
  assert.deepEqual(q._d.rooms.map((r) => r.name), ["Bad &amp; &lt;WC&gt;", "Wohnen"], "names as shown in HA, special characters too");
  assert.ok(rm.includes('class="rw'), "list view from the config");
  // start tab and history range
  const [t] = await mk({ preset: "all", layout: "tabs", default_tab: "rooms", history_range: "7d" });
  assert.equal(t._ctab, "rooms");
  assert.equal(t._histRange, "7d");
  // invalid values are reported
  for (const bad of [{ overview_tiles: ["x"] }, { rooms_view: "grid" }, { default_tab: "x" }, { history_range: "2d" }, { show_alerts: "no" }, { rooms: "Bad" }]) {
    assert.throws(() => new X.ProxonFwtCard().setConfig(bad), JSON.stringify(bad));
  }
  // the editor: new options round-trip, defaults are left out, order list reorders the sections
  const ed = new X.ProxonFwtCardEditor();
  ed.hass = hass;
  ed.setConfig({ type: "custom:proxon-fwt-card" });
  const base = ed._data(ed._config);
  assert.deepEqual(ed._config_from(base), { type: "custom:proxon-fwt-card" }, "defaults write nothing");
  const re = ed._config_from({ ...base, order: ["rooms", ...base.order.filter((s) => s !== "rooms")] });
  assert.equal(re.sections[0], "rooms");
  assert.deepEqual(ed._config_from({ ...base, show_alerts: false, overview_tiles: ["power"], rooms: ["Bad"] }),
    { type: "custom:proxon-fwt-card", show_alerts: false, overview_tiles: ["power"], rooms: ["Bad"] });
  ed.setConfig(re);
  const added = ed._config_from({ ...ed._data(re), sec_details: ["energy"] });
  assert.equal(added.sections[0], "rooms", "ticking a section keeps the custom order");
  assert.equal(added.sections[added.sections.length - 1], "energy", "new section at the end");
});

test("card: unknown device_id says so; tabs have tab semantics and draw only the open tab", async () => {
  const [, bad] = await (async () => { const q = new X.ProxonFwtCard(); q.setConfig({ device_id: "gone" }); q.hass = hass; return [q, await render(q, () => {})]; })();
  assert.ok(bad.includes("„gone“") && bad.includes("nicht gefunden"), "wrong device named");
  const q = new X.ProxonFwtCard();
  q.setConfig({ preset: "all", layout: "tabs" });
  q.hass = hass;
  let html = await render(q, () => {});
  assert.ok(/role="tabpanel" aria-labelledby="ctab-overview"/.test(html) && /aria-controls="cpanel" tabindex="0"/.test(html), "tabpanel, controls, roving tabindex");
  assert.equal((html.match(/role="tab"[^>]*tabindex="0"/g) || []).length, 1, "one tab in the tab order");
  // after the first draw only the open tab is built
  let hist = 0;
  const orig = q._sec_history;
  q._sec_history = function (...a) { hist++; return orig.apply(this, a); };
  q._sig = ""; q._update();
  assert.equal(hist, 0, "hidden history tab not drawn");
  assert.ok(q.shadowRoot.innerHTML.includes('data-v="history"'), "its tab button stays");
  q._ctab = "history"; q._sig = ""; q._update();
  assert.equal(hist, 1, "drawn once it is open");
  assert.equal(q._showsHistory(), true, "history on screen: redraws throttled");
  q._ctab = "rooms"; q._sig = ""; q._update();
  assert.equal(q._showsHistory(), false);
});

test("editor review fixes: preset cannot drop an own list, order field only sorts, YAML kept, rooms filter only the rooms section", async () => {
  const ed = new X.ProxonFwtCardEditor();
  ed.hass = hass;
  const own = { type: "custom:proxon-fwt-card", sections: ["rooms", "overview"], power_entity: "", foo: 1 };
  ed.setConfig(own);
  const d0 = ed._data(own);
  assert.deepEqual(ed._config_from({ ...d0, preset: undefined }).sections, ["rooms", "overview"], "emptied preset ignored");
  assert.deepEqual(ed._config_from({ ...d0, order: ["rooms"] }).sections, ["rooms", "overview"], "removing in the order list changes nothing");
  assert.deepEqual(ed._config_from({ ...d0, order: ["overview", "rooms"] }).sections, ["overview", "rooms"], "but it sorts");
  const kept = ed._config_from({ ...d0, title: "X" });
  assert.equal(kept.power_entity, "", "foreign empty YAML key kept");
  assert.equal(kept.foo, 1);
  const req = ed._form.schema.filter((s) => s.required).map((s) => s.name);
  assert.deepEqual(req, ["preset", "layout"], "preset and layout required");
  assert.equal(ed._form.computeHelper({ name: "order" }), X.TEXT.de.ed_h_order);
  // rooms: only the rooms section; PTC and history keep all rooms; no match is reported as such
  const q = new X.ProxonFwtCard();
  q.setConfig({ sections: ["rooms"], rooms: ["Wohnen"] });
  q.hass = hass;
  await render(q, () => {});
  assert.equal(q._d.rooms.length, 1);
  assert.ok(q._d.allRooms.length > 1 && q._ptcRooms(q._d)[1] === q._d.allRooms.filter((r) => r.ents && r.ents.ptc_active).length, "PTC counts all rooms");
  const none = new X.ProxonFwtCard();
  none.setConfig({ sections: ["rooms"], rooms: ["nix"] });
  none.hass = hass;
  const html = await render(none, () => {});
  assert.ok(html.includes("Keiner der in der Karte gewählten Räume"), "no match said so");
  // card size in the tabs layout
  const t = new X.ProxonFwtCard();
  t.setConfig({ preset: "all", layout: "tabs" });
  assert.equal(t.getCardSize(), 8);
});

test("section content options: operation parts, separate controls card, schema view, history curves, hot water parts and pumps", async () => {
  const mk = async (cfg, h = hass) => { const q = new X.ProxonFwtCard(); q.setConfig(cfg); q.hass = h; return [q, await render(q, () => {})]; };
  // operation parts: only the fan stages; boost and the switches gone
  const [, all] = await mk({ sections: ["operation"] });
  assert.ok(all.includes('data-act="mode"') && all.includes('data-act="fan"'), "everything by default");
  const [, fan] = await mk({ sections: ["operation"], operation_items: ["fan"] });
  assert.ok(fan.includes('data-act="fan"') && !fan.includes('data-act="mode"') && !fan.includes('data-act="boost') && !fan.includes('data-act="intensive"'), "only the fan stages");
  const [, none] = await mk({ sections: ["operation"], operation_items: [] });
  assert.ok(!none.includes('class="opw'), "nothing chosen, no empty card");
  // controls as a card of their own at their place
  const [, sep] = await mk({ sections: ["operation", "overview"], merge_operation: false });
  assert.ok(/<ha-card class="opw">/.test(sep) && !sep.includes("opw bare"), "own card");
  assert.ok(sep.indexOf('class="opw"') < sep.indexOf('class="ovw"'), "in the order of the list");
  // schema view fixed
  const [, simple] = await mk({ sections: ["schema"], schema_view: "simple" });
  assert.ok(!simple.includes('class="sch '), "simple view");
  const [, full] = await mk({ sections: ["schema"], schema_view: "full" });
  assert.ok(full.includes('class="sch '), "full diagram");
  // history: offered curves and start view
  const [h] = await mk({ sections: ["history"], history_metrics: ["power", "temp"], history_metric: "power" });
  const hist = h._sec_history(h._d);
  const chips = [...hist.matchAll(/data-act="metric" data-v="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(chips.every((m) => ["power", "temp"].includes(m)), `only the chosen curves: ${chips}`);
  assert.equal(h._metric, "power", "start view");
  // hot water parts and pump choice
  const [, tw] = await mk({ sections: ["hotwater"], hotwater_items: ["targets"] }, twHass);
  assert.ok(tw.includes('class="twts"') && !tw.includes('class="twsc2"') && !tw.includes('data-act="twctl"'), "targets only");
  const [tq] = await mk({ sections: ["hotwater"], hotwater: ["nope"] }, twHass);
  assert.equal(tq._sec_hotwater(tq._d), "", "unknown pump: nothing");
  const t = tq._d.twwp[0];
  tq.setConfig({ sections: ["hotwater"], hotwater: [t.heater] });
  assert.equal((tq._sec_hotwater(tq._d).match(/<ha-card class="twcard">/g) || []).length, 1, "pump by its water_heater entity");
  // invalid values
  for (const bad of [{ operation_items: ["x"] }, { hotwater_items: ["x"] }, { schema_view: "big" }, { history_metric: "x" }, { history_metrics: "temp" }, { merge_operation: "no" }]) {
    assert.throws(() => new X.ProxonFwtCard().setConfig(bad), JSON.stringify(bad));
  }
  // editor: defaults write nothing, choices round-trip in drawing order
  const ed = new X.ProxonFwtCardEditor();
  ed.hass = hass;
  ed.setConfig({ type: "custom:proxon-fwt-card" });
  const base = ed._data(ed._config);
  assert.deepEqual(ed._config_from(base), { type: "custom:proxon-fwt-card" }, "defaults write nothing");
  assert.deepEqual(ed._config_from({ ...base, operation_items: ["boost", "mode"], merge_operation: false, schema_view: "full", history_metric: "temp", hotwater_items: ["day"] }),
    { type: "custom:proxon-fwt-card", operation_items: ["mode", "boost"], merge_operation: false, schema_view: "full", history_metric: "temp", hotwater_items: ["day"] });
});

// ---- overview tab -----------------------------------------------------------
test("overview: five tiles lead to their area, hints are behind the bell, one-off switches are gone", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHass;
  const html = await render(panel, () => { panel._tab = "overview"; });
  assert.equal((html.match(/class="ktile /g) || []).length, 5);
  for (const to of ['data-v="rooms"', 'data-v="warm"', 'data-v="diag"']) assert.ok(html.includes(to));
  assert.ok(html.includes('data-act="hints"') && !html.includes("Auffälligkeiten"));
  for (const act of ["restoresw", "prefstage", "ptcfansw"]) assert.ok(!html.includes(`data-act="${act}"`));
  assert.ok(html.includes('data-act="settings" data-v="ventilation"'));
  assert.ok(!html.includes("fchip dflt"));
  assert.ok(html.includes("Wechsel möglich") && html.includes("Stoßlüften starten"));
  assert.ok(html.includes("135") && html.includes("Tag 45 von 180"), "filter tile: days left");
  check(html);
});

test("overview without hot water and without rooms shows four tiles at most and no broken values", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = { ...hass, devices: { central: devices.central } };
  const html = await render(panel, () => { panel._tab = "overview"; });
  assert.ok((html.match(/class="ktile /g) || []).length <= 4);
  check(html);
});

test("overview tiles show a dash for a source without a value", async () => {
  const panel = new X.ProxonFwtPanel();
  const gone = Object.fromEntries(["sensor.power_consumption", "sensor.compressor_speed", "sensor.heat_recovery", "sensor.temp_supply_air", "sensor.filter_age_days", "climate.room0", "climate.room1", "climate.room2"]
    .map((k) => [k, { state: "unavailable", attributes: {} }]));
  panel.hass = { ...hass, states: { ...states, ...gone } };
  const html = await render(panel, () => { panel._tab = "overview"; });
  const tiles = html.slice(html.indexOf('class="ktiles"'), html.indexOf('class="ov-schema"'));
  assert.equal((tiles.match(/<b>–<\/b>/g) || []).length, 4);
  check(html);
});

test("the dashboard card keeps its switches", async () => {
  const card = new X.ProxonFwtCard();
  card.setConfig({ sections: X.ALL_SECTIONS });
  card.hass = hass;
  assert.ok((await render(card, () => {})).includes('data-act="restoresw"'));
});

test("overview offers the air paths for phones and the full diagram on demand", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  let html = await render(panel, () => { panel._tab = "overview"; });
  assert.ok(html.includes('class="ov-air"') && html.includes('data-act="schema"') && !html.includes('class="rdlg sdlg"'));
  for (const id of ["sensor.temp_fresh_air", "sensor.temp_supply_air", "sensor.temp_extract_air", "sensor.temp_exhaust_air"]) {
    assert.ok(html.split('class="ov-air"')[1].includes(`data-act="more" data-v="${id}"`), `air paths link ${id}`);
  }
  panel._click({ composedPath: () => [{ dataset: { act: "schema" } }] });
  html = panel.shadowRoot.innerHTML;
  assert.ok(html.includes('class="rdlg sdlg"') && html.includes('data-act="schemaclose"'));
  assert.equal(html.split('id="gF"').length, 2, "one diagram only: its gradient ids must stay unique");
  check(html);
  panel._click({ composedPath: () => [{ dataset: { act: "schemaclose" } }] });
  assert.ok(!panel.shadowRoot.innerHTML.includes('class="rdlg sdlg"'), "closed");
  panel._click({ composedPath: () => [{ dataset: { act: "schema" } }] });
  panel._click({ composedPath: () => [{ dataset: { act: "tab", v: "diag" } }] }); // the compressor in the diagram leads there
  panel._click({ composedPath: () => [{ dataset: { act: "tab", v: "overview" } }] });
  assert.ok(!panel.shadowRoot.innerHTML.includes('class="rdlg sdlg"'), "leaving the tab closes the diagram");
});

test("room cards carry a bar with a target slider; the ring stays in the dialog", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  let html = await render(panel, () => { panel._tab = "rooms"; });
  assert.equal((html.match(/type="range" class="soll"/g) || []).length, 3);
  assert.ok(!html.includes('class="ring"'));
  assert.ok(html.includes('min="18" max="26" step="0.5"'));
  assert.ok(html.includes('aria-label="Soll Wohnen"') && html.includes('aria-label="Soll Bad &amp; &lt;WC&gt;"'));
  assert.ok(html.includes("Balken = Ist, Punkt = Soll (ziehbar)."));
  assert.ok(/data-v="all"[^>]*>Alle <span class="n">3<\/span>/.test(html), "filters carry a count");
  assert.ok(html.includes("40 bis 50 %"), "humidity tile shows the span");
  html = await render(panel, () => { panel._ropen = new Set(["climate.room0"]); });
  assert.ok(html.includes('class="ring"'));
  check(html);
});

test("the target slider of an unavailable room is disabled", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = { ...hass, states: { ...states, "climate.room0": { state: "unavailable", attributes: {} } } };
  const html = await render(panel, () => { panel._tab = "rooms"; });
  assert.match(html, /class="soll" data-room="0"[^>]*disabled/);
  check(html);
});

test("dragging the slider holds back redraws; releasing writes the target and keeps it while the write is pending", async () => {
  const calls = [];
  const panel = new X.ProxonFwtPanel();
  const h = { ...hass, states: { ...states }, callService: async (...a) => { calls.push(a); } };
  panel.hass = h;
  await render(panel, () => { panel._tab = "rooms"; });
  const input = { value: "21", dataset: { room: "0" }, classList: { contains: (c) => c === "soll" }, getAttribute: () => "21", closest: () => null };
  panel._slideStart(input);
  const before = panel.shadowRoot.innerHTML;
  h.states["climate.room0"] = { ...states["climate.room0"], attributes: { ...states["climate.room0"].attributes, current_temperature: 24.9 } };
  panel.hass = { ...h };
  assert.equal(panel.shadowRoot.innerHTML, before, "no redraw under the finger");
  input.value = "23.5";
  panel._slideChange(input);
  assert.ok(panel.shadowRoot.innerHTML.includes("24,9"), "the held update is drawn after the release");
  assert.match(panel.shadowRoot.innerHTML, /class="soll" data-room="0"[^>]*value="23.5"/);
  await new Promise((r) => setTimeout(r, 600));
  assert.deepEqual(calls, [["climate", "set_temperature", { entity_id: "climate.room0", temperature: 23.5 }]]);
});

test("a slider gesture taken over by scrolling writes nothing", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  await render(panel, () => { panel._tab = "rooms"; });
  const input = { value: "21", dataset: { room: "0" }, classList: { contains: (c) => c === "soll" }, getAttribute: () => "21", closest: () => null };
  panel._slideStart(input);
  input.value = "25";
  panel._slideCancel();
  assert.equal(input.value, "21", "the thumb goes back");
  panel._slideChange(input);
  assert.ok(!panel._pend || !panel._pend["climate.room0"]);
  assert.equal(panel._slide, null);
});

test("a drag that ends beside the slider does not open the room", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  await render(panel, () => { panel._tab = "rooms"; });
  panel._pd = { classList: { contains: (c) => c === "soll" } };
  panel._click({ composedPath: () => [{ dataset: { act: "rtoggle", v: "0" }, classList: { contains: (c) => c === "rc" } }] });
  assert.ok(!panel._ropen.size);
});

test("the focus of a slider follows its room when the list re-sorts, and is dropped when the room leaves the filter", () => {
  const panel = new X.ProxonFwtPanel();
  const log = [];
  const slider = (room) => ({ dataset: { act: "noop", room }, classList: { contains: (c) => c === "soll" }, closest: () => null, focus: () => log.push(`focus ${room}`), blur: () => log.push(`blur ${room}`) });
  const nodes = { 0: slider("0"), 1: slider("1") };
  const root = panel.shadowRoot;
  root.querySelector = (q) => { const m = /^\.soll\[data-room="(\d+)"\]$/.exec(q); return m ? nodes[m[1]] || null : null; };
  root.activeElement = nodes[0];
  let keep = panel._keepUi();
  root.activeElement = nodes[1]; // the patched node at the old position now belongs to room 1
  panel._restoreUi(keep);
  assert.deepEqual(log.splice(0), ["focus 0"]);
  root.activeElement = nodes[0];
  keep = panel._keepUi();
  delete nodes[0]; // filtered out
  root.activeElement = nodes[1];
  panel._restoreUi(keep);
  assert.deepEqual(log, ["blur 1"]);
});

test("a room without a target has a disabled slider", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = { ...hass, states: { ...states, "climate.room0": { state: "heat", attributes: { current_temperature: 20, min_temp: 18, max_temp: 26 } } } };
  const html = await render(panel, () => { panel._tab = "rooms"; });
  assert.match(html, /class="soll" data-room="0"[^>]*disabled/);
  assert.doesNotMatch(html, /class="soll" data-room="1"[^>]*disabled/);
});

test("hot water: state, releases and day band in one head card; no empty 'since'", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHass;
  const html = await render(panel, () => { panel._tab = "warm"; });
  const head = html.slice(html.indexOf('class="twhead'), html.indexOf('class="twgrid'));
  assert.ok(head.includes("Freigabe Normal") && head.includes("Probelauf"));
  assert.ok(!/Heizt seit<\/[^>]+>\s*<[^>]+>–/.test(html));
  check(html);
});

test("hot water: a failed sensor is flagged in the head card, also without a controller decision", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = { ...twHass, states: { ...twStates, "binary_sensor.tw_problem": { ...twStates["binary_sensor.tw_problem"], state: "on" },
    "sensor.tw_reason": { ...twStates["sensor.tw_reason"], state: "unavailable" } } };
  const html = await render(panel, () => { panel._tab = "warm"; });
  const head = html.slice(html.indexOf('class="twhead'), html.indexOf('class="twgrid'));
  assert.ok(head.includes('class="chip r"') && head.includes("Sensorproblem"));
  check(html);
});

test("hot water head card: the PV status is a chip in every state, and the band warning is readable", async () => {
  const headFor = async (pvs, over = {}) => {
    const panel = new X.ProxonFwtPanel();
    panel.hass = { ...twHass, states: { ...twStates, "sensor.tw_pv_status": { ...twStates["sensor.tw_pv_status"], state: pvs }, ...over } };
    const html = await render(panel, () => { panel._tab = "warm"; });
    return { html, head: html.slice(html.indexOf('class="twhead'), html.indexOf('class="twgrid')) };
  };
  assert.ok((await headFor("pv")).head.includes('<span class="chip">PV-Strom</span>'));
  assert.ok((await headFor("no_pv")).head.includes('<span class="chip">Kein PV-Strom</span>'));
  assert.ok((await headFor("too_cold")).head.includes('<span class="chip w">PV gesperrt: zu kalt draußen</span>'));
  const narrow = await headFor("pv", { "number.tw_hlow": { ...twStates["number.tw_hlow"], state: "1" }, "number.tw_hhigh": { ...twStates["number.tw_hhigh"], state: "0.5" } });
  assert.ok(/<div class="note" style="color:color-mix\(in srgb, #c98400 55%, var\(--primary-text-color\)\)">Die Spanne/.test(narrow.html), "warning in ink");
  const css = (await import("node:fs")).readFileSync(new URL("lib/styles.js", WWW), "utf8");
  assert.match(css, /\.panel \.twchips \.chip \{ display: inline-flex;/);
});

// ---- global search ------------------------------------------------------------
const palHass = { ...hass, callService: async (...a) => { calls.push(a); } };
const flat = (panel, q = "") => { panel._pal = { q, sel: 0 }; const d = panel._d; const es = panel._palEntries(d); panel._pal = null; return es; };
const press = (panel, key, extra = {}) => {
  const ev = { key, stopped: false, prevented: false, composedPath: () => extra.path || [], preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, stopImmediatePropagation() { this.stopped = true; }, ...extra };
  panel._palKey(ev);
  return ev;
};

test("palette in the panel: escapes names, keeps the query across updates, respects a running write", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = palHass;
  await render(panel, () => { panel._pal = { q: "Bad", sel: 0 }; });
  let html = panel.shadowRoot.innerHTML;
  assert.ok(html.includes("Bad &amp; &lt;WC&gt;") && !html.includes("<WC>"));
  check(html);
  panel.hass = { ...palHass, states: { ...states, "sensor.temp_supply_air": { ...states["sensor.temp_supply_air"], state: "20" } } };
  assert.ok(panel.shadowRoot.innerHTML.includes('value="Bad"'));
  calls.length = 0;
  panel._wbusy = true;
  panel._palRun({ act: "boostmin", v: "30" });
  await tick();
  assert.equal(calls.length, 0);
  assert.equal(panel._pal, null, "the search is closed either way");
  panel._wbusy = false;
  panel._palRun({ act: "boostmin", v: "30" });
  await tick();
  assert.deepEqual(calls[0], ["proxon_modbus", "start_boost", { entity_id: "switch.boost", minutes: 30 }]);
});

test("palette entries: rooms, values, tabs and only the actions whose entity is available", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = palHass;
  await render(panel, () => {});
  const es = flat(panel), ids = es.map((e) => e.id);
  assert.ok(es.some((e) => e.label === "Bad & <WC>" && e.act === "rtoggle" && e.v === "2"), "a room, raw name");
  assert.ok(es.some((e) => e.act === "more" && e.v === "sensor.temp_supply_air" && e.sub.includes("19,4 °C")));
  assert.deepEqual(es.filter((e) => e.group === "pages" && e.act === "tab").map((e) => e.v), ["overview", "rooms", "history", "diag"]);
  for (const id of ["boost-15", "boost-30", "boost-60", "intensive-on", "mode-comfort", "filter"]) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes("mode-eco_winter"), "the current mode is not offered");
  const off = (id) => ({ ...states[id], state: "unavailable" });
  panel.hass = { ...palHass, states: { ...states, "switch.fan_intensive": off("switch.fan_intensive"), "switch.boost": off("switch.boost"),
    "button.filter_changed": off("button.filter_changed"), "select.operating_mode": off("select.operating_mode"), "binary_sensor.fan_stage_4_selectable": off("binary_sensor.fan_stage_4_selectable"),
    "select.fan_stage": off("select.fan_stage"), "sensor.temp_supply_air": off("sensor.temp_supply_air") } };
  const gone = flat(panel);
  assert.deepEqual(gone.filter((e) => e.group === "actions"), []);
  assert.equal(gone.find((e) => e.v === "sensor.temp_supply_air").sub.split(" · ")[0], "–");
});

test("palette: a room opens its dialog (also when it is already open), a value its entity, a tab its page", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = palHass;
  await render(panel, () => {});
  const room = flat(panel).find((e) => e.act === "rtoggle" && e.v === "1");
  panel._palRun(room);
  panel._palRun(room);
  assert.equal(panel._tab, "rooms");
  assert.deepEqual([...panel._ropen], ["climate.room1"]);
  let detail;
  panel.dispatchEvent = (ev) => { detail = ev.detail; return true; };
  const Ev = globalThis.CustomEvent;
  globalThis.CustomEvent = class { constructor(type, init) { this.detail = init.detail; } };
  try { panel._palRun({ act: "more", v: "sensor.temp_supply_air" }); } finally { globalThis.CustomEvent = Ev; }
  assert.deepEqual(detail, { entityId: "sensor.temp_supply_air" });
  panel._palRun({ act: "tab", v: "diag" });
  assert.equal(panel._tab, "diag");
  assert.equal(panel._ropen.size, 0, "no dialog left behind");
});

test("palette keys: Ctrl/Cmd+K only while the panel is on screen, composition and HA dialogs are left alone", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = palHass;
  await render(panel, () => {});
  panel.getClientRects = () => [];
  let ev = press(panel, "k", { ctrlKey: true });
  assert.ok(!panel._pal && !ev.prevented && !ev.stopped, "hidden panel: Home Assistant's quick bar keeps the key");
  panel.getClientRects = () => [1];
  ev = press(panel, "k", { ctrlKey: true, path: [{ localName: "ha-more-info-dialog" }] });
  assert.ok(!panel._pal && !ev.prevented);
  ev = press(panel, "k", { metaKey: true });
  assert.ok(panel._pal && ev.prevented && ev.stopped);
  press(panel, "k", { metaKey: true, repeat: true });
  assert.ok(panel._pal, "a held key does not flicker");
  let html = panel.shadowRoot.innerHTML;
  assert.ok(html.includes('aria-activedescendant="pal-o-0"'));
  ev = press(panel, "ArrowDown");
  assert.ok(ev.prevented && ev.stopped && panel.shadowRoot.innerHTML.includes('aria-activedescendant="pal-o-1"'));
  ev = press(panel, "Enter", { isComposing: true });
  assert.ok(panel._pal && !ev.prevented, "Enter confirms the composition, not the option");
  press(panel, "Enter", { path: [{ tagName: "BUTTON" }] });
  assert.ok(panel._pal, "Enter on the close button stays a click");
  ev = press(panel, "Enter");
  assert.equal(panel._pal, null);
  assert.equal(panel._tab, "rooms", "the second page");
  press(panel, "k", { ctrlKey: true });
  ev = press(panel, "Escape");
  assert.ok(!panel._pal && ev.stopped);
  ev = press(panel, "Escape");
  assert.ok(!ev.stopped, "closed: Escape belongs to the dialogs again");
  panel._click({ composedPath: () => [{ dataset: { act: "palopen" } }] });
  assert.ok(panel._pal);
});

test("palette: the chosen option stays chosen when entries above it disappear", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = palHass;
  await render(panel, () => { panel._pal = { q: "betriebsart", sel: 0 }; });
  panel.getClientRects = () => [1];
  press(panel, "ArrowDown");
  const id = panel._pal.id;
  panel.hass = { ...palHass, states: { ...states, "select.operating_mode": { ...states["select.operating_mode"], state: "off" } } };
  assert.equal(panel._pal.id, id);
});

const withStates = (over) => ({ ...palHass, states: { ...states, ...Object.fromEntries(Object.entries(over).map(([k, v]) => [k, { ...states[k], state: v }])) } });
const openOn = async (q) => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = palHass;
  await render(panel, () => { panel._pal = { q, sel: 0 }; });
  panel.getClientRects = () => [1];
  calls.length = 0;
  return panel;
};

test("palette: a chosen entry that vanished is not replaced by another one", async () => {
  const panel = await openOn("betriebsart");
  press(panel, "ArrowDown");
  press(panel, "ArrowDown");
  assert.equal(panel._pal.id, "mode-eco_summer");
  panel.hass = withStates({ "select.operating_mode": "eco_summer" }); // it is the current mode now: no longer offered
  assert.equal(panel._pal.sel, -1);
  let html = panel.shadowRoot.innerHTML;
  const dialog = html.slice(html.indexOf('class="palscrim"'), html.indexOf('class="palfoot"'));
  assert.ok(dialog.includes("palopt") && !dialog.includes("aria-activedescendant") && !dialog.includes('aria-selected="true"'));
  press(panel, "Enter");
  await tick();
  assert.ok(panel._pal && calls.length === 0, "Enter does nothing");
  panel.hass = palHass; // it comes back: still nothing chosen until a key or typing
  assert.equal(panel._pal.sel, -1);
  press(panel, "ArrowDown");
  assert.equal(panel._pal.sel, 0);
});

test("palette: a toggle that flipped its meaning counts as vanished", async () => {
  const panel = await openOn("intensiv");
  assert.equal(panel._pal.id, "intensive-on");
  panel.hass = withStates({ "switch.fan_intensive": "on" });
  assert.equal(panel._pal.sel, -1);
  press(panel, "Enter");
  await tick();
  assert.equal(calls.length, 0);
});

test("palette: moving from nothing chosen", () => {
  const groups = [{ id: "pages", items: [1, 2] }, { id: "actions", items: [3, 4] }];
  assert.equal(paletteMove(groups, -1, "ArrowDown"), 0);
  assert.equal(paletteMove(groups, -1, "ArrowUp"), 3);
  assert.equal(paletteMove(groups, -1, "Tab"), 0);
  assert.equal(paletteMove(groups, -1, "Tab", true), 2);
});

test("palette: a held Enter runs once and does not reach the page afterwards", async () => {
  const panel = await openOn("intensiv");
  let ev = press(panel, "Enter", { repeat: true });
  await tick();
  assert.ok(panel._pal && ev.prevented && calls.length === 0, "a repeat alone runs nothing");
  press(panel, "Enter");
  await tick();
  assert.equal(calls.length, 1);
  ev = press(panel, "Enter", { repeat: true });
  assert.ok(ev.prevented && ev.stopped && !panel._pal, "the refocused button is not clicked again");
  panel._palKeyUp({ key: "Enter" });
  ev = press(panel, "Enter", { repeat: true });
  assert.ok(!ev.prevented, "released: Enter belongs to the page again");
});

test("palette: an action whose entity became unavailable after the last render does not run, by Enter or click", async () => {
  for (const run of [(p) => press(p, "Enter"), (p) => p._click({ composedPath: () => [{ dataset: { act: "palrun", pal: "0" } }] })]) {
    const panel = await openOn("intensiv");
    panel._hass = withStates({ "switch.fan_intensive": "unavailable" }); // no redraw in between
    run(panel);
    await tick();
    assert.equal(calls.length, 0);
    assert.ok(panel._pal, "stays open, the entry is gone from the list");
    assert.ok(!panel.shadowRoot.innerHTML.includes("Intensivlüftung einschalten</b>"));
  }
});

test("palette: closes when the unit disappears", async () => {
  const panel = await openOn("");
  panel.hass = { ...palHass, entities: {}, devices: {} };
  assert.equal(panel._pal, null);
});

test("palette: the key listeners are removed with the panel", () => {
  const panel = new X.ProxonFwtPanel();
  const { addEventListener, removeEventListener } = globalThis.document;
  const live = new Set();
  globalThis.document.addEventListener = (type, fn, capture) => live.add(`${type}|${capture ? 1 : 0}|${fn === panel._keys || fn === panel._keyUp ? "palette" : "other"}`);
  globalThis.document.removeEventListener = (type, fn, capture) => live.delete(`${type}|${capture ? 1 : 0}|${fn === panel._keys || fn === panel._keyUp ? "palette" : "other"}`);
  try {
    panel.connectedCallback();
    assert.ok(live.has("keydown|1|palette") && live.has("keyup|1|palette"));
    panel.disconnectedCallback();
    assert.deepEqual([...live], []);
  } finally { Object.assign(globalThis.document, { addEventListener, removeEventListener }); }
});

test("palette: a press inside the dialog keeps the focus in the field", () => {
  const panel = new X.ProxonFwtPanel();
  panel._pal = { q: "", sel: 0 };
  const press = (target) => { let kept = false; panel._palMouseDown({ target, preventDefault: () => { kept = true; } }); return kept; };
  const inside = (id) => ({ id, closest: (s) => (s === ".pal" ? {} : null) });
  assert.ok(press(inside("")) && !press(inside("pal-q")) && !press({ id: "", closest: () => null }));
});

// ---- settings page ------------------------------------------------------------

const click = (panel, act, v) => panel._click({ composedPath: () => [{ dataset: { act, v } }] });
const settingsNav = (html) => html.slice(html.indexOf('class="setnav"'), html.indexOf('class="setbody"'));

test("settings: grouped sidebar, integration link, help last with four support buttons", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const html = await render(panel, () => { panel._tab = "settings"; panel._setPage = "help"; });
  const nav = settingsNav(html);
  assert.ok(nav.indexOf("Integration") < nav.lastIndexOf("Hilfe und Info"));
  for (const url of ["https://buymeacoffee.com/bertel2020", "https://ko-fi.com/bertel2020", "https://paypal.me/RobertoMartins", "https://github.com/bertel2020/HA-Proxon_FWT"]) assert.ok(html.includes(url));
  assert.ok(!nav.includes("Warmwasser"));
  for (const group of ["Anlage", "Home Assistant", "Panel"]) assert.ok(nav.includes(`>${group}</h3>`), group);
  const links = [...html.matchAll(/<a [^>]*href="https:[^>]*>/g)].map((m) => m[0]);
  assert.equal(links.length, 8);
  for (const a of links) assert.ok(a.includes('target="_blank"') && a.includes('rel="noopener noreferrer"'), a);
  check(html);
});

test("settings: without a page the desktop shows ventilation, phones the list with what is set", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const html = await render(panel, () => { panel._tab = "settings"; panel._setPage = null; });
  assert.ok(html.includes('class="settings" data-open="0"'));
  assert.match(html, /<h2 class="settitle"[^>]*>Lüftung und Filter</);
  const nav = settingsNav(html);
  assert.match(nav, /class="setitem a"[^>]*data-v="ventilation" aria-current="page"/);
  assert.ok(nav.includes("Verbunden") && nav.includes("3 Räume"));
  assert.match(html, /class="hbtn a"[^>]*data-act="settings"/, "the gear is marked");
  assert.match(html, /class="tabbtn " role="tab" aria-selected="false" tabindex="0"/, "the tabs stay reachable by keyboard");
  check(html);
  const lines = Object.fromEntries(panel._setPages(panel._d).map((p) => [p.id, p.line]));
  assert.equal(lines.measures, "–", "options not loaded: nothing is claimed");
  assert.equal(lines.help, "Version –");
});

test("help: the diagnostics row downloads over a signed path, for administrators only", async () => {
  const calls = [];
  const callWS = async (m) => { calls.push(m); return m.type === "proxon_modbus/settings" ? [{ device_id: "central", entry_id: "abc" }] : m.type === "auth/sign_path" ? Promise.reject(new Error("no")) : {}; };
  const panel = new X.ProxonFwtPanel();
  panel.hass = { ...hass, callWS };
  const html = await render(panel, () => { panel._tab = "settings"; panel._setPage = "help"; });
  assert.ok(html.includes('data-act="diagfile"') && html.includes("Diagnose-Paket herunterladen"));
  check(html);
  await panel._downloadDiagnostics();
  assert.equal(calls.at(-1).path, "/api/diagnostics/config_entry/abc");
  assert.match(panel.shadowRoot.innerHTML, /role="alert">Das Diagnose-Paket konnte nicht/);
  const user = new X.ProxonFwtPanel();
  user.hass = { ...hass, callWS, user: { is_admin: false } };
  assert.ok(!(await render(user, () => { user._tab = "settings"; user._setPage = "help"; })).includes('data-act="diagfile"'));
});

test("settings: the lines follow the options, the version shows in the help page", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = { ...hass, callWS: async (m) => (m.type === "proxon_modbus/settings" ? [{ device_id: "central", filter_interval: 90, version: "9.8.7", power_entity: "sensor.power_consumption" }] : {}) };
  const html = await render(panel, () => { panel._tab = "settings"; panel._setPage = "help"; });
  assert.ok(html.includes("Version 9.8.7"));
  const lines = Object.fromEntries(panel._setPages(panel._d).map((p) => [p.id, p.line]));
  assert.equal(lines.measures, "1 eigener Messwert");
  assert.ok(lines.ventilation.includes("Filter 90 Tage"));
  assert.equal(lines.help, "Version 9.8.7");
  check(html);
});

test("settings: hot water has a page only with a heat pump, with a chip while it only observes", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = twHass;
  const html = await render(panel, () => { panel._tab = "settings"; panel._setPage = "warm"; });
  assert.ok(settingsNav(html).includes("Warmwasser"));
  assert.match(html, /<h2 class="settitle"[^>]*>Warmwasser</);
  assert.equal(panel._setPages(panel._d).find((p) => p.id === "warm").chip, "Probelauf");
  const none = new X.ProxonFwtPanel();
  none.hass = hass;
  const other = await render(none, () => { none._tab = "settings"; none._setPage = "warm"; });
  assert.ok(other.includes('data-open="0"') && !settingsNav(other).includes("Warmwasser"), "a page that is gone falls back to the list");
  check(other);
});

test("settings: gear, rows, back, the integration link in its own tab; search finds the pages", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  await render(panel, () => {});
  click(panel, "settings");
  assert.deepEqual([panel._tab, panel._setPage], ["settings", null]);
  click(panel, "settings", "connection");
  assert.ok(panel.shadowRoot.innerHTML.includes('class="settings" data-open="1"'), "redrawn");
  assert.match(panel.shadowRoot.innerHTML, /data-act="setback"[^]*?Einstellungen/);
  click(panel, "setback");
  assert.ok(panel.shadowRoot.innerHTML.includes('class="settings" data-open="0"'));

  // the integration is a real link, so it always opens in its own tab
  panel._setPage = "connection"; panel._sig = ""; panel._update();
  const links = [...panel.shadowRoot.innerHTML.matchAll(/<a [^>]*href="\/config\/integrations\/integration\/proxon_modbus"[^>]*>/g)].map((m) => m[0]);
  assert.equal(links.length, 2, "sidebar entry and the button on the page");
  for (const a of links) assert.ok(a.includes('target="_blank"') && a.includes('rel="noopener"'), a);

  const entries = panel._palEntries(panel._d).filter((e) => e.act === "settings");
  assert.deepEqual(entries.map((e) => e.v), ["connection", "rooms", "ventilation", "measures", "look", "help"]);
  assert.ok(entries.every((e) => e.group === "pages" && e.searchOnly && e.id === `set-${e.v}`));
  panel._tab = "overview";
  panel._palRun(entries.at(-1));
  assert.deepEqual([panel._tab, panel._setPage], ["settings", "help"]);
});

test("settings: a user without admin rights gets no way to the integration, but is told who changes the options", async () => {
  for (const [language, group, note, diag] of [["de", "Home Assistant", "Ein Administrator ändert diese Optionen in der Integration.", "lädt ein Administrator"],
    ["en", "Home Assistant", "An administrator changes these options in the integration.", "An administrator downloads"]]) {
    const panel = new X.ProxonFwtPanel();
    panel.hass = { ...hass, language, user: { is_admin: false } };
    for (const page of ["connection", "rooms", "ventilation", "measures"]) {
      const html = await render(panel, () => { panel._tab = "settings"; panel._setPage = page; });
      assert.ok(!/href="\/config\/integrations/.test(html), `${language} ${page}`);
      assert.ok(!settingsNav(html).includes(`>${group}</h3>`));
      assert.ok(html.includes(note), `${language} ${page}: who changes it`);
      check(html);
    }
    const help = await render(panel, () => { panel._tab = "settings"; panel._setPage = "help"; });
    assert.ok(help.includes(diag) && !/href="\/config\/integrations/.test(help));
  }
});

test("settings: the hot water line claims no way of control before the options are read", async () => {
  const panel = new X.ProxonFwtPanel();
  const auto = { ...twStates, "switch.tw_control": { ...twStates["switch.tw_control"], state: "on" } };
  panel.hass = { ...twHass, states: auto, callWS: async () => ({}) };
  await render(panel, () => { panel._tab = "settings"; });
  panel._settings = undefined;
  const warm = () => panel._setPages(panel._d).find((p) => p.id === "warm");
  assert.deepEqual([warm().line, warm().chip], ["–", ""]);
  panel._settings = twSettings[0];
  assert.equal(warm().line, "Regelt nach PV und Temperatur");
});

test("settings: navigation stays usable while a write runs, the focus ring stays inside the rows", () => {
  const busy = css.split("\n").find((l) => l.includes(":host([busy])"));
  for (const act of ["settings", "setback"]) assert.ok(busy.includes(`:not([data-act=${act}])`), act);
  assert.match(css, /\.panel \.setitem:focus-visible \{ outline-offset: -2px; \}/);
});

const info = { connection: "tcp", scan_interval: 45, boost_minutes: 25, num_rooms: 3, num_co2_sensors: 2, num_rf_sensors: 0, cooling_available: false };
const button = /href="\/config\/integrations/;
const body = (html) => html.slice(html.indexOf('class="setbody"'));
const withSettings = (base, options) => ({ ...base, callWS: async (m) => (m.type === "proxon_modbus/settings" ? [{ device_id: "central", ...options }] : m.type === "frontend/get_user_data" ? { value: null } : {}) });
const page = (panel, id) => render(panel, () => { panel._tab = "settings"; panel._setPage = id; });

test("settings pages show the options and keep the switches working; without info they show dashes", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const html = body(await page(panel, "ventilation"));
  for (const act of ["restoresw", "prefstage", "ptcfansw"]) assert.ok(html.includes(`data-act="${act}"`), act);
  assert.match(html, button);
  assert.ok(!/speichern/i.test(html));
  const connection = await page(panel, "connection");
  check(connection);
  assert.match(body(connection), /Abfrageintervall<\/span><b>–<\/b>/);
  for (const id of ["rooms", "measures"]) check(await page(panel, id));
  assert.match(body(await page(panel, "measures")), /Leistung<\/span><b>–<\/b>/, "options not loaded: nothing is called unset");
});

test("settings pages: connection, ventilation and own measurements follow the options", async () => {
  const panel = new X.ProxonFwtPanel();
  const states7 = { ...states, "sensor.own": { state: "1", attributes: { friendly_name: 'Zähler <"A&B">' } } };
  panel.hass = withSettings({ ...hass, states: states7 }, { info, filter_interval: 90, recirc_filter: true, outdoor_side: "right", power_entity: "sensor.own", energy_entity: "sensor.gone" });
  const row = (html, label, value) => assert.ok(body(html).includes(`<span>${label}</span><b>${value}</b>`), `${label}: ${value}`);
  const connection = await page(panel, "connection");
  row(connection, "Art", "Netzwerk (TCP)"); row(connection, "Abfrageintervall", "45 s"); row(connection, "Kühlen verfügbar", "Nein");
  assert.match(body(connection), button);
  const vent = await page(panel, "ventilation");
  row(vent, "Stoßlüften, Standarddauer", "25 min"); row(vent, "Filterintervall", "90 Tage"); row(vent, "Umluftfilter", "Eingebaut"); row(vent, "Außenseite des Wärmetauschers", "Rechts");
  const own = await page(panel, "measures");
  row(own, "Leistung", "Zähler &lt;&quot;A&amp;B&quot;&gt;"); row(own, "Energie", "sensor.gone"); row(own, "PTC-Leistung", "nicht gesetzt"); row(own, "Außentemperatur", "nicht gesetzt");
  for (const html of [connection, vent, own]) check(html);
});

test("settings pages: every room names its own sensors, masked", async () => {
  const panel = new X.ProxonFwtPanel();
  const states7 = { ...states, "sensor.own": { state: "1", attributes: { friendly_name: "CO2 <Bad>" } } };
  panel.hass = withSettings({ ...hass, states: states7 }, { info, room_sensors: [{ device_id: "room2", co2: "sensor.own" }] });
  const html = body(await page(panel, "rooms"));
  for (const [label, value] of [["Anzahl Räume", "3"], ["CO₂-Fühler", "2"], ["Feuchtefühler", "0"]]) {
    assert.ok(html.includes(`<span>${label}</span><b>${value}</b>`), `${label}: ${value}`);
  }
  const unset = '<span class="setunset">nicht gesetzt</span>';
  assert.ok(html.includes(`<tr class="none"><th scope="row">Wohnen</th><td data-label="CO₂">${unset}</td><td data-label="Feuchte">${unset}</td></tr>`));
  assert.ok(html.includes(`<th scope="row">Bad &amp; &lt;WC&gt;</th><td data-label="CO₂">CO2 &lt;Bad&gt;</td><td data-label="Feuchte">${unset}</td>`));
  assert.ok(!html.includes("<WC>") && !html.includes("<Bad>"));
});

test("settings pages: hot water lists sensors, PV and releases of each heat pump", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = { ...twHass, user: { is_admin: false } };
  const html = body(await page(panel, "warm"));
  assert.ok(html.includes("<h3>Warmwasser &lt;TWWP&gt;</h3>"));
  for (const [label, value] of [["Regelung", "Probelauf"], ["Wasser", "sensor.tw_water"], ["Oberteil", "sensor.tw_outer"], ["PV-Leistung", "sensor.tw_pv"], ["Freigabe Normal", "switch.freigabe"], ["Freigabe PV", "switch.freigabe_pv"], ["Helligkeit", "nicht gesetzt"]]) {
    assert.ok(html.includes(`<span>${label}</span><b>${value}</b>`), `${label}: ${value}`);
  }
  assert.ok(!button.test(html) && html.includes("Ein Administrator"));
  check(html);
});

test("settings pages: the switches stay for every user, are locked when unavailable and write nothing then or while busy", async () => {
  const panel = new X.ProxonFwtPanel();
  const gone = { ...states };
  for (const id of ["switch.fan_stage_restore", "switch.ptc_fan_boost"]) gone[id] = { state: "unavailable", attributes: {} };
  panel.hass = { ...hass, states: gone, user: { is_admin: false } };
  const locked = body(await page(panel, "ventilation"));
  for (const act of ["restoresw", "ptcfansw"]) assert.match(locked, new RegExp(`<ha-switch[^>]*data-act="${act}"[^>]*disabled`), act);
  assert.match(locked, /data-act="prefstage"[^>]*disabled/);
  assert.ok(!button.test(locked));

  const written = [];
  panel.hass = { ...hass, callService: async (...a) => { written.push(a); } };
  const open = body(await page(panel, "ventilation"));
  for (const act of ["restoresw", "ptcfansw"]) assert.ok(!new RegExp(`data-act="${act}"[^>]*disabled`).test(open), act);
  panel._wbusy = true;
  for (const act of ["restoresw", "prefstage", "ptcfansw"]) click(panel, act, "stage_3");
  panel._click({ composedPath: () => [{ dataset: { act: "restoresw" }, disabled: true }] });
  panel._wbusy = false;
  await tick();
  assert.deepEqual(written, []);
  click(panel, "restoresw");
  await tick();
  assert.deepEqual(written, [["switch", "toggle", { entity_id: "switch.fan_stage_restore" }]]);
});

// ---- safety of clicks and drags -------------------------------------------------

const fire = (panel, type, ev) => { for (const f of panel.on[type] || []) f(ev); };
const node = (dataset, extra = {}) => ({ dataset, isConnected: true, closest: () => null, ...extra });
const down = (panel, el, extra = {}) => fire(panel, "pointerdown", { composedPath: () => [el], button: 0, buttons: 1, pointerId: 1, preventDefault() {}, ...extra });
const clicked = (panel, el, detail) => fire(panel, "click", { composedPath: () => [el], detail });

test("a click whose button became another one since the press is dropped: palette", async () => {
  const panel = await openOn("betriebsart");
  const rows = () => [...panel.shadowRoot.innerHTML.matchAll(/data-act="palrun" data-pal="\d+" data-id="([^"]*)"/g)].map((m) => m[1]);
  const at = rows().indexOf("mode-eco_summer"), row = () => rows()[at];
  assert.ok(at >= 0);
  const el = node({ act: "palrun", pal: String(at), id: row() });
  down(panel, el);
  panel.hass = withStates({ "select.operating_mode": "eco_summer" }); // the rows change, the node is patched in place
  el.dataset.id = row();
  assert.notEqual(el.dataset.id, "mode-eco_summer");
  clicked(panel, el, 1);
  await tick();
  assert.deepEqual(calls, []);
  assert.ok(panel._pal, "the search stays open");
  down(panel, el);
  clicked(panel, el, 1);
  await tick();
  assert.equal(calls.length, 1, "a new press on the row works");
});

test("a click whose button became another one since the press is dropped: steps of a room; keys are exempt", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = palHass;
  await render(panel, () => { panel._tab = "rooms"; });
  const el = node({ act: "rstep", v: "0|1" });
  down(panel, el);
  el.dataset.v = "1|1"; // the list was sorted anew
  clicked(panel, el, 1);
  assert.deepEqual(Object.keys(panel._pend || {}), []);
  clicked(panel, el, 0); // Enter on the button, or click() by a script
  assert.deepEqual(Object.keys(panel._pend), ["climate.room1"]);
  el.dataset.v = "0|1";
  down(panel, el);
  clicked(panel, el, 1);
  assert.deepEqual(Object.keys(panel._pend).sort(), ["climate.room0", "climate.room1"]);
  for (const p of Object.values(panel._pend)) clearTimeout(p.timer);
});

test("dragging the ring ends with the dialog, a released button or a removed panel", async () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = palHass;
  await render(panel, () => { panel._tab = "rooms"; panel._ropen = new Set(["climate.room0"]); });
  const ring = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 150, height: 128 }) };
  const start = () => {
    const knob = node({ act: "noop", ring: "0" }, { parentElement: ring });
    knob.closest = (q) => (q === ".knob" ? knob : null);
    down(panel, knob);
    assert.ok(panel._drag);
    return knob;
  };
  const move = (buttons) => fire(panel, "pointermove", { clientX: 140, clientY: 75, buttons, pointerId: 1 });
  const idle = (why) => { move(1); assert.equal(panel._drag, null, why); assert.deepEqual(Object.keys(panel._pend || {}), [], why); };

  start().isConnected = false;
  idle("the ring is gone");
  start();
  move(0);
  idle("no button is held");
  start();
  click(panel, "rclose");
  idle("the dialog was closed");
  start();
  panel.disconnectedCallback();
  idle("the panel was removed");
  start().dataset.ring = "1";
  idle("the ring belongs to another room now");
  start();
  move(1);
  assert.deepEqual(Object.keys(panel._pend), ["climate.room0"], "a normal drag still sets the target");
  clearTimeout(panel._pend["climate.room0"].timer);
});

test("stage boost: the button does what it says, a stale marker is discarded", async () => {
  const c = { fan_stage: "select.fan_stage", fan_auto: "switch.fan_auto" };
  const at = async (stage, service) => {
    const panel = new X.ProxonFwtPanel(), written = [];
    panel.hass = { ...withStates({ "select.fan_stage": stage, "switch.boost": "unavailable", "switch.fan_auto": "off" }), callService: async (...a) => { written.push(a[2].option); if (service) throw new Error("offline"); } };
    panel._boost = { stage: "stage_1", auto: false };
    const html = await render(panel, () => { panel._tab = "overview"; });
    const label = /data-act="boost">[\s\S]*?<\/ha-icon>([^<]*)</.exec(html)[1];
    const entry = flat(panel).find((e) => e.id.startsWith("boost-stage-")).id;
    panel._toggleBoost(); await tick(); await tick();
    return { panel, written, label, entry };
  };
  let r = await at("stage_2");
  assert.equal(r.entry, "boost-stage-on");
  assert.deepEqual(r.written, ["stage_4"], "start goes to stage 4");
  assert.equal(r.panel._boost.stage, "stage_2", "the return stage is the current one");
  const startLabel = r.label;
  r = await at("stage_4");
  assert.equal(r.entry, "boost-stage-off");
  assert.notEqual(r.label, startLabel);
  assert.deepEqual(r.written, ["stage_1"]);
  assert.equal(r.panel._boost, null);
  r = await at("stage_2", "fails");
  assert.equal(r.panel._boost, null, "the stale marker is gone also when the write fails");
});

test("while a write runs only the writing controls are blocked", () => {
  const busy = css.split("\n").find((l) => l.includes(":host([busy])"));
  for (const act of UI_ACTS) assert.ok(busy.includes(`:not([data-act=${act}])`), act);
  for (const act of ["mode", "fan", "fanauto", "boost", "boostmin", "intensive", "rptc", "ptc", "twctl", "filterchg", "restoresw", "prefstage", "ptcfansw", "coolsw"]) assert.ok(!busy.includes(`[data-act=${act}]`), act);
});

test("a room without data is neutral in cards, list, comparison and dialog", async () => {
  for (const [language, text, ok] of [["de", "Keine Daten", "Im Soll"], ["en", "No data", "On target"]]) {
    for (const [why, state] of [["unavailable", { state: "unavailable", attributes: {} }], ["no target", { state: "heat", attributes: { current_temperature: 20 } }], ["no temperature", { state: "heat", attributes: { temperature: 20 } }]]) {
      const panel = new X.ProxonFwtPanel();
      panel.hass = { ...hass, language, states: { ...states, "climate.room0": state } };
      const i = () => panel._roomInfo(panel._d.rooms[0]);
      for (const view of ["cards", "list", "cmp"]) {
        const html = await render(panel, () => { panel._tab = "rooms"; panel._rview = view; panel._ropen = new Set(); });
        const from = html.indexOf('data-act="rtoggle" data-v="0"'), room = html.slice(from, html.indexOf('data-act="rtoggle" data-v="1"'));
        assert.ok(room.includes(text) && !room.includes(ok), `${language} ${why} ${view}`);
        assert.ok(!room.includes("#3fa660") && !room.includes('class="dot"'), `${language} ${why} ${view}: no colour`);
        check(html);
      }
      const html = await render(panel, () => { panel._ropen = new Set(["climate.room0"]); });
      const dialog = html.slice(html.indexOf('class="rsheet"'));
      assert.ok(dialog.includes(text) && !dialog.includes(ok) && !dialog.includes('stroke="#3fa660"'), `${language} ${why} dialog`);
      assert.equal(i().st[2], "var(--secondary-text-color)");
    }
  }
});

test("only the main button starts a slider or ring drag", () => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = hass;
  const slider = node({ act: "noop", room: "0" }, { classList: { contains: (c) => c === "soll" } });
  down(panel, slider, { button: 2, buttons: 2 });
  assert.ok(!panel._slide);
  down(panel, slider);
  assert.equal(panel._slide, slider);
  panel._slide = null;
  const knob = node({ act: "noop", ring: "0" });
  knob.closest = (q) => (q === ".knob" ? knob : null);
  down(panel, knob, { button: 2, buttons: 2 });
  assert.ok(!panel._drag);
});

test("palette: a redraw that closes the search does not throw", async () => {
  const panel = await openOn("");
  panel._hass = { ...palHass, entities: {}, devices: {} };
  panel.shadowRoot.querySelector = () => null;
  assert.doesNotThrow(() => panel._palDraw());
  assert.equal(panel._pal, null);
});

// ---- the room list stays put while a target is being set --------------------------

const devHass = (over = {}) => {
  const st = { ...states };
  // two rooms 1.0 above their target of 21, the third 1.5: order 2, 0, 1
  for (const [n, cur] of [[0, 22], [1, 22], [2, 22.5]]) st[`climate.room${n}`] = { state: "heat", attributes: { current_temperature: cur, temperature: 21, min_temp: 18, max_temp: 26, target_temp_step: 1 } };
  const h = { ...hass, states: st, written: [], ...over };
  h.callService = over.callService || (async (d, s, x) => { h.written.push([x.entity_id, x.temperature]); st[x.entity_id] = { ...st[x.entity_id], attributes: { ...st[x.entity_id].attributes, temperature: x.temperature } }; });
  return h;
};
const roomsShown = (panel) => [...new Set([...panel.shadowRoot.innerHTML.replace(/<div class="rdlg"[\s\S]*/, "").matchAll(/data-act="rtoggle" data-v="(\d+)"/g)].map((m) => m[1]))].join("");
const devPanel = async (h, view = "cards") => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = h;
  await render(panel, () => { panel._tab = "rooms"; panel._rview = view; panel._rfilter = "dev"; });
  assert.equal(roomsShown(panel), "201");
  return panel;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// a tap on the "+" of the card at this place, whatever room it belongs to now
const tapPlus = (panel, place) => {
  const v = [...panel.shadowRoot.innerHTML.matchAll(/data-act="rstep" data-v="(\d+\|1)"/g)][place][1];
  const el = node({ act: "rstep", v });
  down(panel, el);
  clicked(panel, el, 1);
};

test("a double tap at one place sets one room, although the first tap takes it out of the filter; afterwards the list is sorted anew", async () => {
  const h = devHass(), panel = await devPanel(h);
  tapPlus(panel, 1);
  assert.equal(roomsShown(panel), "201", "the card stays where it is");
  assert.equal(panel._roomInfo(panel._d.rooms[0]).dev, 0, "its value and state are up to date");
  await wait(300);
  tapPlus(panel, 1);
  assert.deepEqual(Object.keys(panel._pend), ["climate.room0"]);
  await wait(700);
  assert.deepEqual(h.written, [["climate.room0", 23]]);
  assert.equal(roomsShown(panel), "201", "still held shortly after the write");
  tapPlus(panel, 1); // 24: the hold starts over
  await wait(1200);
  assert.equal(roomsShown(panel), "201");
  await wait(1500);
  assert.deepEqual(h.written, [["climate.room0", 23], ["climate.room0", 24]]);
  assert.equal(roomsShown(panel), "021", "sorted by the new deviation");
});

test("the room list is held for the slider, the keys and the dialog, in every view, and as long as a write runs", async () => {
  let finish;
  const h = devHass({ callService: () => new Promise((r) => { finish = r; }) });
  const ways = {
    slider: (p) => p._slideChange({ value: "22", dataset: { room: "0" }, classList: { contains: (c) => c === "soll" }, getAttribute: () => "21" }),
    keys: (p) => fire(p, "keydown", { key: "ArrowUp", preventDefault() {}, target: { closest: (q) => (q === ".knob" ? { dataset: { ring: "0" } } : null), getAttribute: () => null } }),
    dialog: (p) => { click(p, "rtoggle", "0"); click(p, "rstep", "0|1"); click(p, "rclose"); },
  };
  const panels = [];
  for (const [name, set] of Object.entries(ways)) for (const view of ["cards", "cmp", "list"]) {
    const panel = await devPanel(h, view);
    set(panel);
    assert.equal(roomsShown(panel), "201", `${name} ${view}`);
    panels.push(panel);
  }
  await wait(2300);
  for (const panel of panels) { assert.ok(panel._wbusy); assert.equal(roomsShown(panel), "201", "the write is still running"); panel.disconnectedCallback(); }
  finish();
});

test("another filter, view or tab sorts at once; the hold ends with the panel", async () => {
  const h = devHass({ callService: async () => {} });
  for (const go of [(p) => { click(p, "rfilter", "all"); click(p, "rfilter", "dev"); }, (p) => click(p, "rview", "list"), (p) => { click(p, "tab", "diag"); click(p, "tab", "rooms"); }]) {
    const panel = await devPanel(h);
    click(panel, "rstep", "0|1");
    assert.equal(roomsShown(panel), "201");
    go(panel);
    assert.equal(roomsShown(panel), "21");
    clearTimeout(panel._pend["climate.room0"].timer);
  }
  const panel = await devPanel(h);
  click(panel, "rstep", "0|1");
  clearTimeout(panel._pend["climate.room0"].timer);
  let drawn = 0;
  panel.disconnectedCallback();
  panel._update = () => { drawn++; };
  await wait(1800);
  assert.equal(drawn, 0, "no timer is left");
  delete panel._update;
  click(panel, "rstep", "1|1"); // attached again without a redraw: the next input is protected too
  assert.equal(panel._hold?.ids.length, 3);
  clearTimeout(panel._pend["climate.room1"].timer);
  panel.disconnectedCallback();
});

test("the schema draws the device filter in both intakes, ahead of the fans and the preheater", async () => {
  const card = new X.ProxonFwtCard();
  card.setConfig({ sections: ["schema"] });
  card.hass = hass;
  const ids = ["sensor.filter_age_days", "sensor.filter_shutdown_days", "binary_sensor.filter_device"];
  const keep = ids.map((i) => [i, states[i]?.state]);
  const draw = async (age, left, due) => {
    [age, left, due].forEach((v, n) => { states[ids[n]].state = v; });
    const html = await render(card, () => {});
    check(html);
    return html;
  };
  try {
    const ok = await draw("45", "30", "off");
    assert.equal(ok.split("Gerätefilter: Tag 45").length - 1, 4, "two filters, each with tooltip and label for screen readers");
    assert.ok(ok.includes(">135 T</text>") && !ok.includes('class="pulse"'));
    const due = await draw("181", "20", "on");
    assert.ok(due.includes(">wechseln</text>") && due.includes('class="pulse"'));
    const shut = await draw("200", "5", "on");
    assert.ok(shut.includes(">noch 5 T</text>") && shut.includes("#db4437"));
    // air direction: filter (120), fan (170), preheater (226)
    assert.ok(ok.includes('x="111" y="56"') && ok.includes('cx="170" cy="75"') && ok.includes('x="218" y="61"'));
  } finally { for (const [i, v] of keep) states[i].state = v; }
});

// ---- legionella protection of the hot water heat pump -----------------------------

const MIN = 60e3, DAY = 864e5;
const isoIn = (ms) => new Date(Date.now() + ms).toISOString();
const dayDe = (ms, year = true) => new Date(Date.now() + ms).toLocaleDateString("de", { day: "2-digit", month: "2-digit", ...(year ? { year: "numeric" } : {}) });
const midnight = (days) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days).toISOString(); };

// The hot water heat pump with the entities of the legionella protection in one status.
const legHass = (status, { attrs = {}, last = isoIn(-40 * DAY), control = "on", fn = status === "off" ? "off" : "on", reason, program, error = null, states: over = {}, ...rest } = {}) => {
  const ents = { ...twEntities }, st = { ...twStates };
  const add = (id, key, state, a = {}) => {
    ents[id] = { entity_id: id, platform: "proxon_modbus", device_id: "tw1", translation_key: key };
    st[id] = { state, attributes: a, last_updated: "2026-11-07T11:00:00Z" };
  };
  add("switch.tw_leg", "twwp_legionella", fn);
  add("number.tw_leg_days", "twwp_legionella_days", "30", { min: 7, max: 90, step: 1 });
  add("number.tw_leg_temp", "twwp_legionella_temp", "60", { min: 55, max: 65, step: 1 });
  add("number.tw_leg_hold", "twwp_legionella_hold", "60", { min: 10, max: 180, step: 10 });
  add("sensor.tw_leg_status", "twwp_legionella_status", status, { next_due: null, latest_start: null, run_since: null, hold_since: null, retry_at: null, peak: null, ...attrs });
  add("sensor.tw_leg_last", "twwp_legionella_last", last);
  add("button.tw_leg_start", "twwp_legionella_start", "unknown");
  add("button.tw_leg_cancel", "twwp_legionella_cancel", "unknown");
  const run = status === "heating" || status === "holding";
  st["switch.tw_control"] = { ...st["switch.tw_control"], state: control };
  st["sensor.tw_reason"] = { ...st["sensor.tw_reason"], state: reason || (run ? "legionella" : "none"), attributes: { ...st["sensor.tw_reason"].attributes, control: control === "on", last_error: error } };
  st["sensor.tw_program"] = { ...st["sensor.tw_program"], state: program || (run && reason !== "locked" ? "legionella" : "off") };
  if (reason === "locked") st["switch.freigabe"] = { ...st["switch.freigabe"], state: "off" }; // the minimum pause holds back only a switch that is off
  return { ...twHass, entities: ents, states: { ...st, ...over }, ...rest };
};
const legPage = async (h, tab = "warm") => {
  const panel = new X.ProxonFwtPanel();
  panel.hass = h;
  const html = (await render(panel, () => { panel._tab = tab; panel._setPage = "warm"; })).replace(/\u00a0/g, " "); // "60 °C" does not break
  check(html);
  for (const bad of ["null", "Invalid Date"]) assert.ok(!html.includes(bad), `${bad} in output`);
  const from = html.indexOf('<section class="twleg');
  return { panel, html, card: from < 0 ? "" : html.slice(from, html.indexOf("</section>", from)), head: html.slice(html.indexOf('class="twhead'), html.indexOf('class="twgrid')) };
};
const legRow = (card, label, value) => assert.ok(card.includes(`<span>${label}</span><b >${value}</b>`), `${label}: ${value} in ${card}`);
const START = /<button[^>]*data-act="twleg" data-v="button.tw_leg_start"[^>]*>/, CANCEL = /<button[^>]*data-act="twleg" data-v="button.tw_leg_cancel"[^>]*>/;

test("legionella: no card and no settings without the entities or with the function off", async () => {
  const old = await legPage(twHass);
  assert.ok(!/legionell/i.test(old.html), "an older integration shows nothing of it");
  assert.ok(!/legionell/i.test((await legPage(twHass, "settings")).html));
  assert.ok(!old.panel._palEntries(old.panel._d).some((e) => /legionell/i.test(e.label)));

  const off = await legPage(legHass("off"));
  assert.equal(off.card, "");
  const set = (await legPage(legHass("off"), "settings")).html;
  assert.match(set, /<ha-switch[^>]*data-act="twctl" data-v="switch.tw_leg"/);
  assert.ok(set.includes("Funktion aktiv") && !set.includes('data-act="twstep"'), "only the switch");
  const gone = (await legPage(legHass("unavailable", { fn: "unavailable" }), "settings")).html;
  assert.match(gone, /<ha-switch[^>]*data-v="switch.tw_leg"[^>]*disabled/);
  assert.equal((await legPage(legHass("unavailable", { fn: "unavailable" }))).card, "");
});

test("legionella settings: the card is on top, its values step by the step of their entity", async () => {
  const { panel, html } = await legPage(legHass("ready", { attrs: { next_due: isoIn(14 * DAY) } }), "settings");
  assert.ok(html.indexOf("<h3>Legionellenschutz</h3>") > 0 && html.indexOf("<h3>Legionellenschutz</h3>") < html.indexOf("<h3>Warmwasser &lt;TWWP&gt;</h3>"));
  for (const [label, value] of [["Abstand", "30 Tage"], ["Temperatur", "60 °C"], ["Haltezeit", "60 min"]]) {
    assert.ok(html.includes(`<small>${label}</small>`) && html.includes(`<b>${value}</b>`), label);
    assert.ok(html.includes(`aria-label="${label} senken"`) && html.includes(`aria-label="${label} erhöhen"`), label);
  }
  assert.ok(html.includes("Die Leitungen werden dabei nicht desinfiziert."));
  calls.length = 0;
  click(panel, "twstep", "number.tw_leg_hold|1");
  assert.ok(panel.shadowRoot.innerHTML.includes("<b>70 min</b>"), "the pending value shows at once");
  await wait(700);
  assert.deepEqual(calls, [["number", "set_value", { entity_id: "number.tw_leg_hold", value: 70 }]]);
});

test("legionella card: ready, due and too cold say when the next run comes", async () => {
  const ready = (await legPage(legHass("ready", { last: isoIn(-16 * DAY), attrs: { next_due: isoIn(14 * DAY), retry_at: isoIn(-DAY) } }))).card;
  legRow(ready, "Zuletzt erreicht", dayDe(-16 * DAY));
  legRow(ready, "Nächster Lauf", `ab ${dayDe(14 * DAY)}`);
  assert.ok(ready.includes(">Bereit</span>") && START.test(ready) && !CANCEL.test(ready) && !START.exec(ready)[0].includes("disabled"));
  // a cancelled run that was not due yet: the date counts, not the day after the cancel
  legRow((await legPage(legHass("ready", { attrs: { next_due: isoIn(14 * DAY), retry_at: midnight(1) } }))).card, "Nächster Lauf", `ab ${dayDe(14 * DAY)}`);

  const next = async (attrs, last) => (await legPage(legHass("due", { attrs: { next_due: isoIn(-DAY), ...attrs }, ...(last ? { last } : {}) }))).card;
  const due = await next({ latest_start: isoIn(2 * DAY) });
  assert.ok(due.includes(">Fällig</span>"));
  legRow(due, "Nächster Lauf", `bei PV-Überschuss, spätestens ${dayDe(2 * DAY, false)}`);
  legRow(await next({ latest_start: isoIn(3 * DAY), retry_at: midnight(1) }), "Nächster Lauf", `ab morgen bei PV-Überschuss, spätestens ${dayDe(3 * DAY, false)}`);
  legRow(await next({ latest_start: isoIn(-DAY), retry_at: midnight(1) }), "Nächster Lauf", "morgen, tagsüber");
  legRow(await next({ latest_start: isoIn(-DAY), retry_at: midnight(-1) }), "Nächster Lauf", "tagsüber, sobald möglich");
  const unknown = await next({ next_due: null, latest_start: isoIn(3 * DAY) }, "unknown");
  assert.ok(!unknown.includes("Zuletzt erreicht") && !unknown.includes("unbekannt"), "an unknown time is left out");

  const cold = (await legPage(legHass("too_cold", { attrs: { next_due: isoIn(-DAY), latest_start: isoIn(DAY), retry_at: midnight(1) } }))).card;
  legRow(cold, "Nächster Lauf", "Wartet: zu kalt draußen");
});

test("legionella card: heating and holding show the progress, the scald warning and Cancel", async () => {
  const h = await legPage(legHass("heating", { attrs: { run_since: isoIn(-80 * MIN), peak: 54.2 } }));
  legRow(h.card, "Speicher", "54,2 von 60 °C");
  legRow(h.card, "Läuft seit", "1 h 20 min");
  assert.ok(h.card.includes(">Läuft</span>") && h.card.includes("Verbrühungsgefahr") && CANCEL.test(h.card) && !START.test(h.card));
  assert.match(h.card, /role="progressbar"[^>]*aria-valuenow="81"/);
  assert.ok(h.head.includes("<b>Legionellenschutz: heizt auf 60 °C</b>") && h.head.includes("bis 60 °C für 60 Minuten gehalten sind"));
  assert.equal(h.panel._twChipText(h.panel._d.twwp[0])[0], "Heizt · Legionellenschutz");

  const o = await legPage(legHass("holding", { attrs: { run_since: isoIn(-200 * MIN), hold_since: isoIn(-25 * MIN - 5e3) }, states: { "sensor.tw_water": { ...twStates["sensor.tw_water"], state: "60.4" } } }));
  legRow(o.card, "Gehalten", "25 von 60 min");
  legRow(o.card, "Speicher", "60,4 °C");
  assert.ok(o.card.includes("Verbrühungsgefahr") && CANCEL.test(o.card));
  assert.match(o.card, /role="progressbar"[^>]*aria-valuenow="42"/);
  assert.ok(o.head.includes("<b>Legionellenschutz: hält 60 °C</b>") && o.head.includes("Noch 35 Minuten, danach übernimmt die normale Regelung."));

  const none = await legPage(legHass("heating", { states: { "sensor.tw_water": { state: "unavailable", attributes: {} }, "water_heater.tw": { state: "off", attributes: { current_temperature: null } } } }));
  legRow(none.card, "Speicher", "– von 60 °C");
  assert.ok(!none.card.includes("progressbar") && !none.card.includes("Läuft seit"), "nothing is made up without readings");
});

test("legionella card: a run held back by the minimum pause waits, it does not claim to heat", async () => {
  const w = await legPage(legHass("heating", { reason: "locked" })); // no run_since before the run has begun
  assert.ok(w.card.includes(">Wartet</span>") && CANCEL.test(w.card));
  legRow(w.card, "Start", "nach der Mindestpause");
  assert.ok(!w.card.includes("Läuft") && !w.card.includes("Heizt") && !w.card.includes("progressbar"));
  assert.ok(w.head.includes("<b>Legionellenschutz: wartet auf die Mindestpause</b>") && !w.head.includes("heizt auf") && w.head.includes("Startet, sobald"));
  const dry = await legPage(legHass("heating", { control: "off", reason: "locked", attrs: { run_since: isoIn(-MIN) } }));
  assert.ok(dry.head.includes("Probelauf: Es wird nichts geschaltet.") && !dry.head.includes("Startet, sobald"));
});

test("legionella card: a failed run says why, warns in the overview and at the bell", async () => {
  const f = await legPage(legHass("failed", { attrs: { next_due: isoIn(-5 * DAY), latest_start: isoIn(-2 * DAY), retry_at: midnight(1), peak: 56.8 } }));
  assert.ok(f.card.includes(">Abgebrochen</span>") && START.test(f.card));
  legRow(f.card, "Nächster Versuch", "morgen, tagsüber");
  assert.ok(f.card.includes("60 °C wurden in 12 Stunden nicht erreicht, höchstens 56,8 °C."));
  const alert = f.panel._twAlerts(f.panel._d).find((a) => /Legionellenschutz/.test(a[2]));
  assert.deepEqual([alert[0], alert[2], alert[3]], ["w", "Warmwasser: Legionellenschutz nicht abgeschlossen", "warm"]);
  const hint = f.panel._insights(f.panel._d).find((i) => /Legionellenschutz/.test(i.title));
  assert.deepEqual([hint.lvl, hint.tab, hint.ent], ["w", "warm", "sensor.tw_leg_status"]);

  const failed = async (attrs) => (await legPage(legHass("failed", { attrs }))).card;
  assert.ok((await failed({ peak: 60.6 })).includes("60 °C wurden erreicht, aber nicht 60 Minuten lang gehalten."));
  assert.ok((await failed({ peak: null })).includes("60 °C wurden in 12 Stunden nicht erreicht."));
  // started by hand long before it was due: the next attempt is the regular date
  legRow(await failed({ next_due: isoIn(10 * DAY), retry_at: midnight(1) }), "Nächster Versuch", `ab ${dayDe(10 * DAY)}`);
  const ready = await legPage(legHass("ready", { attrs: { next_due: isoIn(DAY) } }));
  assert.ok(!ready.panel._twAlerts(ready.panel._d).length && !ready.panel._insights(ready.panel._d).some((i) => /Legionellenschutz/.test(i.title)));
});

test("legionella card: a dry run never claims to heat, and Start is locked with the reason", async () => {
  const r = (await legPage(legHass("ready", { control: "off", attrs: { next_due: isoIn(DAY) } }))).card;
  assert.ok(START.exec(r)[0].includes("disabled") && r.includes("„Regelung aktiv“"));
  const h = await legPage(legHass("heating", { control: "off", attrs: { run_since: isoIn(-80 * MIN) } }));
  assert.ok(h.card.includes(">Probelauf</span>") && h.card.includes("Es wird nichts geschaltet") && !h.card.includes("Verbrühungsgefahr") && !h.card.includes("Läuft"));
  legRow(h.card, "Simuliert seit", "1 h 20 min");
  assert.ok(h.head.includes("<b>Legionellenschutz: würde auf 60 °C heizen</b>") && !h.head.includes("Hat Vorrang"));
  assert.equal(h.panel._twChipText(h.panel._d.twwp[0])[0], "Probelauf · Legionellenschutz");
  const o = await legPage(legHass("holding", { control: "off", attrs: { hold_since: isoIn(-MIN) } }));
  assert.ok(o.head.includes("würde 60 °C halten") && !o.head.includes("hält 60"));
  assert.ok(o.card.includes("Verbrühungsgefahr"), "the water really is that hot");
});

test("legionella card: a PV release left on without the control is named, with the scald warning once", async () => {
  const pv = (state) => ({ "switch.freigabe_pv": { state, attributes: {} } }), count = (html, text) => html.split(text).length - 1;
  const card = async (status, state, more = {}) => (await legPage(legHass(status, { control: "off", states: pv(state), ...more }))).card;
  const note = "Die PV-Freigabe ist noch an und wird nicht ausgeschaltet. Wasser kann über 60 °C heiß sein: Verbrühungsgefahr.";
  for (const status of ["ready", "due", "too_cold", "failed", "heating", "holding"]) {
    const on = await card(status, "on");
    assert.ok(on.includes(note) && on.includes("Probelauf"), status);
    assert.equal(count(on, "Verbrühungsgefahr"), 1, `${status}: one warning`);
    for (const state of ["off", "unavailable"]) assert.ok(!(await card(status, state)).includes("PV-Freigabe"), `${status} ${state}`);
    assert.ok(!(await card(status, "on", { control: "on" })).includes("PV-Freigabe"), `${status} with the control on`);
  }
  assert.ok((await card("ready", "on", { language: "en" })).includes("The PV release is still on and is not being switched off. Water can be hotter than 60 °C: risk of scalding."));
  const temp = { ...pv("on"), "number.tw_leg_temp": { state: "65", attributes: { min: 55, max: 65, step: 1 } } };
  assert.ok((await card("ready", "on", { states: temp })).includes("über 65 °C heiß"), "the set temperature");
  const none = await card("ready", "on", { callWS: async (m) => {
    const r = await twHass.callWS(m);
    return m.type === "proxon_modbus/settings" ? r.map((c) => ({ ...c, twwp: c.twwp?.map((t) => ({ ...t, enable_pv_switch: null })) })) : r;
  } });
  assert.ok(none && !none.includes("PV-Freigabe"), "not configured");
});

test("legionella card: a failed switch command shows during a run, masked", async () => {
  const run = await legPage(legHass("heating", { error: "switch.x: <b>offline" }));
  assert.ok(run.card.includes("Letzter Fehler: switch.x: &lt;b&gt;offline"));
  assert.ok(!(await legPage(legHass("ready", { error: "old", attrs: { next_due: isoIn(DAY) } }))).card.includes("old"));
});

test("legionella: start and cancel press their button, a refusal shows its message, the card follows the attributes", async () => {
  const h = legHass("ready", { attrs: { next_due: isoIn(14 * DAY) } });
  const { panel } = await legPage(h);
  calls.length = 0;
  click(panel, "twleg", "button.tw_leg_start");
  await tick();
  assert.deepEqual(calls, [["button", "press", { entity_id: "button.tw_leg_start" }]]);
  panel._legPress = {}; // later than the pause after a press
  const Ev = globalThis.CustomEvent, seen = [];
  globalThis.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init.detail; } };
  panel.dispatchEvent = (ev) => { seen.push(ev); return true; };
  try {
    panel.hass = { ...h, callService: async () => { throw new Error("Draußen ist es zu kalt"); } };
    click(panel, "twleg", "button.tw_leg_start");
    await tick();
  } finally { globalThis.CustomEvent = Ev; }
  assert.ok(seen.some((e) => e.type === "hass-notification" && e.detail.message.includes("Draußen ist es zu kalt")));
  // only an attribute changes
  panel.hass = legHass("ready", { attrs: { next_due: isoIn(20 * DAY) } });
  assert.ok(panel.shadowRoot.innerHTML.includes(`ab ${dayDe(20 * DAY)}`));
});

test("legionella: the end of a run and the program have their own words and colour", async () => {
  const e = await legPage(legHass("ready", { reason: "legionella_end", attrs: { next_due: isoIn(30 * DAY) } }));
  assert.ok(e.head.includes("<b>Legionellenschutz beendet</b>") && e.head.includes("Die normale Regelung übernimmt."));
  const now = Date.now() / 1000;
  const callWS = async (m) => (m.type === "history/history_during_period" && m.entity_ids.includes("sensor.tw_program")
    ? { "sensor.tw_program": [{ lu: now - 7200, s: "legionella" }, { lu: now - 3600, s: "off" }] } : twHass.callWS(m));
  const { panel, head } = await legPage(legHass("ready", { callWS, attrs: { next_due: isoIn(30 * DAY) } }));
  assert.ok(head.includes("background:#c2477f") && head.includes("Legionellenschutz</span>"), "day strip");
  const phases = await panel._twLoadPhases("sensor.tw_program", "24h");
  assert.deepEqual(phases.filter((p) => p.iv.length).map((p) => [p.label, p.color]), [["Legionellenschutz", "#c2477f"]]);
});

test("legionella: the search finds the settings page and the action, in both languages", async () => {
  const { searchPalette } = await import(new URL("lib/palette.js", WWW).href);
  for (const language of ["de", "en"]) for (const q of ["Legionellen", "Legionellenschutz", "legionella"]) {
    const find = async (h) => {
      const { panel } = await legPage({ ...h, language });
      return Object.fromEntries(searchPalette(q, panel._palEntries(panel._d)).map((g) => [g.id, g.items]));
    };
    const ready = await find(legHass("ready", { attrs: { next_due: isoIn(DAY) } }));
    assert.deepEqual(ready.pages.slice(0, 1).map((e) => [e.act, e.v]), [["settings", "warm"]], `${language} ${q}`);
    assert.deepEqual(ready.actions.map((e) => [e.act, e.v]), [["twleg", "button.tw_leg_start"]], `${language} ${q}`);
    assert.deepEqual((await find(legHass("holding", { attrs: { hold_since: isoIn(-MIN) } }))).actions.map((e) => e.v), ["button.tw_leg_cancel"]);
    const off = await find(legHass("off"));
    assert.ok(off.pages.length === 1 && !off.actions, "off: the page to switch it on, no action");
    assert.ok(!(await find(legHass("ready", { control: "off", attrs: { next_due: isoIn(DAY) } }))).actions, "dry run: Start would be refused");
  }
});

test("legionella: every status renders in English, in the panel and in the dashboard card", async () => {
  for (const status of ["off", "ready", "due", "too_cold", "heating", "holding", "failed"]) for (const control of ["on", "off"]) {
    const h = { ...legHass(status, { control }), language: "en" };
    const { html, card } = await legPage(h);
    assert.ok(!/Legionellen|Läuft|tw_l_/.test(html), `${status}: no German text or raw key`);
    assert.equal(card !== "", status !== "off");
    const q = new X.ProxonFwtCard();
    q.setConfig({ sections: ["hotwater"] });
    q.hass = h;
    check(await render(q, () => {}));
  }
});

test("legionella card: a hold that is not confirmed yet never shows as complete", async () => {
  // the sensor failed at minute 57: hold_since stays for a while, the wall clock goes on
  for (const [min, shown, pct] of [[60, "59 von 60 min", 98], [75, "59 von 60 min", 98], [-5, "0 von 60 min", 0]]) {
    const { card, head } = await legPage(legHass("holding", { attrs: { run_since: isoIn(-200 * MIN), hold_since: isoIn(-min * MIN - 5e3) } }));
    legRow(card, "Gehalten", shown);
    assert.ok(card.includes(`aria-valuenow="${pct}"`), `${min}: ${pct} %`);
    assert.ok(head.includes(min > 0 ? "Noch 1 Minute, danach" : "Noch 60 Minuten, danach"));
  }
});

test("legionella: a double press on Start does not cancel the run; Cancel after a pause and a retry after a refusal work", async () => {
  const ready = legHass("ready", { attrs: { next_due: isoIn(14 * DAY) } }), running = legHass("heating", { attrs: { run_since: isoIn(0) } });
  const { panel } = await legPage(ready);
  const pressed = [];
  const from = (h, after, fail) => ({ ...h, callService: async (d, s, x) => {
    pressed.push(x.entity_id);
    await tick();
    if (fail) throw new Error("refused");
    if (after) panel.hass = from(after);
  } });
  const el = node({ act: "twleg", v: "button.tw_leg_start" });
  const press = (detail) => { // what stands on the patched node now: the button of the current status
    el.dataset.v = panel.shadowRoot.innerHTML.match(/data-act="twleg" data-v="([^"]*)"/)[1];
    if (detail) down(panel, el);
    clicked(panel, el, detail);
  };
  for (const detail of [1, 0]) { // pointer, then keyboard
    pressed.length = 0;
    panel._legPress = {};
    panel.hass = from(ready, running);
    press(detail);
    await wait(30);
    assert.ok(panel.shadowRoot.innerHTML.includes('data-v="button.tw_leg_cancel"'), "the run has started");
    press(detail);
    await wait(30);
    assert.deepEqual(pressed, ["button.tw_leg_start"]);
    // the same action from the search
    const cancel = flat(panel).find((e) => e.act === "twleg");
    panel._palRun(cancel);
    await wait(30);
    assert.deepEqual(pressed, ["button.tw_leg_start"]);
    await wait(1100);
    press(detail);
    await wait(30);
    assert.deepEqual(pressed, ["button.tw_leg_start", "button.tw_leg_cancel"]);
  }
  pressed.length = 0;
  panel._legPress = {};
  panel.hass = from(ready, null, true);
  press(1);
  await wait(30);
  press(1);
  await wait(30);
  assert.deepEqual(pressed, ["button.tw_leg_start", "button.tw_leg_start"], "a refused start can be tried again at once");
});

test("legionella: the pause counts from the end of a slow call; a held Enter presses once", async () => {
  const { panel } = await legPage(legHass("ready", { attrs: { next_due: isoIn(14 * DAY) } }));
  const pressed = [];
  panel.hass = { ...legHass("ready", { attrs: { next_due: isoIn(14 * DAY) } }), callService: async (d, s, x) => { pressed.push(x.entity_id); await wait(1200); } };
  click(panel, "twleg", "button.tw_leg_start");
  await wait(1300);
  click(panel, "twleg", "button.tw_leg_cancel");
  assert.deepEqual(pressed, ["button.tw_leg_start"]);
  const key = (repeat, act = "twleg") => {
    const ev = { key: "Enter", repeat, prevented: false, preventDefault() { this.prevented = true; }, target: { closest: (q) => (q === `[data-act="${act}"]` ? {} : null), getAttribute: () => null } };
    fire(panel, "keydown", ev);
    return ev.prevented;
  };
  assert.deepEqual([key(true), key(false), key(true, "twstep")], [true, false, false]);
});

test("legionella card: a failed or due run names the frost limit", async () => {
  const cold = { "sensor.tw_pv_status": { ...twStates["sensor.tw_pv_status"], state: "too_cold" } };
  const over = { next_due: isoIn(-5 * DAY), latest_start: isoIn(-2 * DAY), retry_at: midnight(1), peak: 56.8 };
  const failed = (await legPage(legHass("failed", { attrs: over, states: cold }))).card;
  legRow(failed, "Nächster Versuch", "Wartet: zu kalt draußen");
  assert.ok(failed.includes(">Abgebrochen</span>"));
  const due = (await legPage(legHass("due", { attrs: over, states: cold }))).card;
  legRow(due, "Nächster Lauf", "Wartet: zu kalt draußen");
  assert.ok(due.includes(">Wartet</span>"));
  // not due for days: the cold of today does not matter
  legRow((await legPage(legHass("failed", { attrs: { ...over, next_due: isoIn(10 * DAY) }, states: cold }))).card, "Nächster Versuch", `ab ${dayDe(10 * DAY)}`);
});

test("legionella card: water at the target before the run could begin is waiting, a run that has begun is not", async () => {
  const at = (extra, status = "holding") => legPage(legHass(status, { reason: "locked", attrs: { run_since: isoIn(-MIN), hold_since: isoIn(-5 * MIN - 5e3) }, ...extra }));
  const w = await at({});
  assert.ok(w.card.includes(">Wartet</span>") && !w.card.includes("Läuft") && w.head.includes("wartet auf die Mindestpause"));
  legRow(w.card, "Gehalten", "5 von 60 min");
  legRow(w.card, "Start", "nach der Mindestpause");
  assert.ok(w.card.includes("Verbrühungsgefahr"), "the water is hot");
  for (const begun of [{ program: "legionella" }, { states: { "switch.freigabe": { state: "on", attributes: {} } } }]) {
    const r = await at(begun);
    assert.ok(r.card.includes(">Läuft</span>") && !r.card.includes("Mindestpause") && r.head.includes("<b>Legionellenschutz: hält 60 °C</b>") && r.head.includes("mdi:shield-check-outline"));
  }
  // heating with the main release off: nothing heats, whatever the program says
  assert.ok((await at({ program: "legionella" }, "heating")).card.includes(">Wartet</span>"));
});

test("legionella card: dates and 'tomorrow' follow the time zone of Home Assistant, else the browser's", async () => {
  const zone = (time_zone) => ({ config: { time_zone } });
  const real = Date.now;
  Date.now = () => Date.parse("2026-12-28T12:00:00Z"); // 02:00 on the 29th on Kiritimati, 01:00 on the 28th on Midway
  try {
    const over = { next_due: "2026-12-20T00:00:00Z", latest_start: "2026-12-23T00:00:00Z" };
    const next = async (tz, retry_at) => (await legPage(legHass("failed", { attrs: { ...over, retry_at }, last: "2026-11-23T12:00:00Z", ...zone(tz) }))).card;
    const far = await next("Pacific/Kiritimati", "2026-12-29T10:00:00Z"); // midnight of the 30th there
    legRow(far, "Nächster Versuch", "morgen, tagsüber");
    legRow(far, "Zuletzt erreicht", "24.11.2026");
    const west = await next("Pacific/Midway", "2026-12-29T11:00:00Z"); // midnight of the 29th there
    legRow(west, "Nächster Versuch", "morgen, tagsüber");
    legRow(west, "Zuletzt erreicht", "23.11.2026");
    const local = new Date(Date.parse("2026-11-23T12:00:00Z")).toLocaleDateString("de", { day: "2-digit", month: "2-digit", year: "numeric" });
    for (const bad of [undefined, null, "", "No/Where"]) legRow(await next(bad, "2026-12-29T10:00:00Z"), "Zuletzt erreicht", local);
  } finally { Date.now = real; }
});

test("legionella: with two heat pumps every card, search entry and hint belongs to its own device", async () => {
  const h = legHass("ready", { attrs: { next_due: isoIn(14 * DAY) } });
  const entities2 = { ...h.entities }, states2 = { ...h.states };
  for (const [id, e] of Object.entries(h.entities)) if (e.device_id === "tw1") {
    const id2 = id.replace(".tw", ".zw");
    entities2[id2] = { ...e, entity_id: id2, device_id: "tw2" };
    states2[id2] = { ...h.states[id] };
  }
  states2["sensor.zw_leg_status"] = { state: "heating", attributes: { run_since: isoIn(-MIN), peak: 50 } };
  const two = { ...h, entities: entities2, states: states2, devices: { ...twDevices, tw2: { id: "tw2", name: "Zweite", via_device_id: "central", identifiers: [["proxon_modbus", "e1_twwp_SUB2"]] } } };
  const { panel, html } = await legPage(two);
  const second = html.indexOf("Zweite</h3>");
  assert.deepEqual([...html.matchAll(/data-act="twleg" data-v="([^"]*)"/g)].map((m) => [m[1], m.index > second]), [["button.tw_leg_start", false], ["button.zw_leg_cancel", true]]);
  const actions = panel._palEntries(panel._d).filter((e) => e.act === "twleg");
  assert.deepEqual(actions.map((e) => [e.label, e.sub, e.v]), [["Legionellenschutz starten", "Warmwasser <TWWP>", "button.tw_leg_start"], ["Legionellenschutz abbrechen", "Zweite", "button.zw_leg_cancel"]]);
  const set = (await legPage(two, "settings")).html;
  assert.ok(set.includes("Legionellenschutz · Warmwasser &lt;TWWP&gt;</h3>") && set.includes("Legionellenschutz · Zweite</h3>"));
  assert.ok(set.includes('data-v="switch.tw_leg"') && set.includes('data-v="switch.zw_leg"'));
  // the pause after a press is per device
  const pressed = [];
  panel.hass = { ...two, callService: async (d, s, x) => { pressed.push(x.entity_id); } };
  click(panel, "twleg", "button.tw_leg_start");
  await tick();
  click(panel, "twleg", "button.zw_leg_cancel");
  await tick();
  assert.deepEqual(pressed, ["button.tw_leg_start", "button.zw_leg_cancel"]);
});

test("legionella settings: the steps stop at the limits of the entity", async () => {
  const limits = { days: [7, 90, 1], temp: [55, 65, 1], hold: [10, 180, 10] };
  for (const [key, [min, max, step]] of Object.entries(limits)) for (const [edge, dir] of [[min, -1], [max, 1]]) {
    const id = `number.tw_leg_${key}`, written = [];
    const { panel } = await legPage(legHass("ready", { attrs: { next_due: isoIn(DAY) }, states: { [id]: { state: String(edge), attributes: { min, max, step } } },
      callService: async (...a) => { written.push(a[2].value); } }), "settings");
    click(panel, "twstep", `${id}|${dir}`);
    assert.equal(panel._twTarget(id), edge, `${key} stays at ${edge}`);
    click(panel, "twstep", `${id}|${-dir}`);
    await wait(600);
    assert.deepEqual(written.filter((v) => v !== edge), [edge - dir * step]);
  }
});

test("legionella: after a redraw the focus stays with the button of the same heat pump, or goes nowhere", () => {
  const focused = (before, active, after, patched = null) => { // patched: what the focused node has become
    const panel = new X.ProxonFwtPanel(), root = panel.shadowRoot, log = [];
    const ids = ["button.a_start", "button.a_cancel", "button.b_start", "button.b_cancel"];
    panel._hass = { entities: Object.fromEntries(ids.map((id) => [id, { device_id: id[7] }])) };
    const button = (v) => ({ dataset: { act: "twleg", v }, classList: { contains: () => false }, closest: () => null, focus() { log.push(v); }, blur() { log.push("blur"); } });
    let buttons = before.map(button);
    root.querySelectorAll = (sel) => buttons.filter((b) => !sel.includes("data-v") || sel.includes(`"${b.dataset.v}"`));
    root.activeElement = buttons[active];
    const keep = panel._keepUi();
    buttons = after.map(button);
    root.activeElement = patched === null ? null : buttons[patched];
    panel._restoreUi(keep);
    return log;
  };
  const both = ["button.a_start", "button.b_start"];
  assert.deepEqual(focused(both, 1, ["button.a_start", "button.b_cancel"]), ["button.b_cancel"], "Start becomes Cancel");
  assert.deepEqual(focused(both, 1, ["button.b_cancel"], 0), ["button.b_cancel"], "the other card is gone");
  assert.deepEqual(focused(both, 0, ["button.b_start"]), [], "its own card is gone");
  assert.deepEqual(focused(both, 0, ["button.b_start"], 0), ["blur"], "and its node now belongs to the other heat pump");
});

const cardHtml = async (cfg, h = hass, width = 1000) => {
  const q = new X.ProxonFwtCard();
  q.clientWidth = width;
  q.setConfig(cfg);
  q.hass = h;
  return render(q, () => {});
};
const patched = (patch) => ({ ...hass, states: Object.fromEntries(Object.entries(states).map(([id, s]) => [id, patch(id, s) || s])) });
const unreachable = (s) => ({ ...s, state: "unavailable", attributes: {} });

test("card: narrow cards draw the air paths as HTML, the wide diagram only where it fits", async () => {
  for (const width of [360, 428, 600]) {
    const html = await cardHtml({ sections: ["schema"] }, hass, width);
    assert.ok(html.includes('class="apg"') && !html.includes("<svg width="), `${width} px: no 560 px drawing`);
    for (const label of ["Frischluft", "Fortluft", "Abluft", "Zuluft"]) assert.ok(html.includes(label), `${width} px: ${label}`);
    assert.ok(!html.includes('data-act="schema"'), "the card has no dialog for the full diagram");
  }
  assert.ok((await cardHtml({ sections: ["schema"] }, hass, 620)).includes('class="sch '), "wide card: full diagram");
  assert.ok((await cardHtml({ sections: ["schema"], schema_view: "simple" }, hass, 900)).includes('class="apg"'), "simple on a wide card");
});

test("card: an unreachable unit is said so, not shown as off or fine", async () => {
  const off = patched((id, s) => unreachable(s));
  const html = await cardHtml({ sections: ["overview", "operation", "rooms", "status"] }, off);
  assert.ok(html.includes("Anlage nicht erreichbar"), "said so");
  assert.ok(!html.includes("Wärmepumpe aus"), "not claimed off");
  assert.ok(!html.includes("Lüfterstufe nur in Eco"), "no mode hint without a mode");
  assert.ok(html.includes("Keine Daten") && !html.includes("Im Soll"), "rooms without a reading are not on target");
  assert.ok(/Systemstörung|Gerätefilter/.test(html), "the status section stays");
  const up = await cardHtml({ sections: ["overview", "operation", "rooms", "status"] });
  assert.ok(!up.includes("Anlage nicht erreichbar"), "reachable: no notice");
  // only the heat pump signals missing: nothing is claimed about it, the unit is still reachable
  const noHp = patched((id, s) => (/heat_pump|compressor_speed/.test(id) ? unreachable(s) : null));
  const part = await cardHtml({ sections: ["overview", "schema"] }, noHp);
  assert.ok(!part.includes("Wärmepumpe aus") && !part.includes("Anlage nicht erreichbar"));
});

test("card: a room off its target says below or above, not on target", async () => {
  const h = patched((id, s) => (id === "climate.room0" ? { ...s, attributes: { ...s.attributes, current_temperature: 20.5 } }
    : id === "climate.room2" ? { ...s, attributes: { ...s.attributes, current_temperature: 22.5 } } : null));
  for (const rooms_view of ["tiles", "list"]) {
    const html = await cardHtml({ sections: ["rooms"], rooms_view }, h);
    for (const text of ["Unter Soll", "Über Soll", "PTC heizt", "600 ppm", "40 %"]) assert.ok(html.includes(text), `${rooms_view}: ${text}`);
    assert.ok(!html.includes("Im Soll"), `${rooms_view}: no room is at its target here`);
  }
});

test("card: the simple view carries what the full diagram shows", async () => {
  const html = await cardHtml({ sections: ["schema"] }, hass, 390);
  for (const label of ["Wärmepumpe", "Kompressor", "Zuluftventilator", "Abluftventilator", "Vorwärme", "Verdampfer", "Kondensator", "Gerätefilter"]) assert.ok(html.includes(label), label);
  for (const value of ["2.400 rpm", "70,0°", "1.500 rpm", "1.480 rpm", "10,0°", "+5,9 K", "45,0°", "40,0°", "135"]) assert.ok(html.includes(value), value);
  assert.ok(!html.includes('class="apbp"'), "bypass closed: no way around the exchanger");
  const summer = patched((id, s) => (id === "binary_sensor.bypass_active" ? { ...s, state: "on" } : id === "sensor.temp_fresh_air" ? { ...s, state: "21" } : null));
  assert.ok((await cardHtml({ sections: ["schema"] }, summer, 390)).includes('class="apbp"'), "open bypass is drawn");
});

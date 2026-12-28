// Run with: node --test tests/panel.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const WWW = new URL("../custom_components/proxon_modbus/www/", import.meta.url);
const textSrc = fs.readFileSync(new URL("lib/text.js", WWW), "utf8");

class El {
  constructor() { this.attrs = new Set(); this.events = []; this.style = {}; }
  attachShadow() { this.shadowRoot = { innerHTML: "", querySelector: () => null, querySelectorAll: () => [], addEventListener() {} }; return this.shadowRoot; }
  addEventListener() {}
  removeEventListener() {}
  toggleAttribute(n, on) { on ? this.attrs.add(n) : this.attrs.delete(n); }
  dispatchEvent(e) { this.events.push(e); return true; }
}

// The panel is a set of ES modules that expect a browser: provide the few globals they touch.
const registry = {};
Object.assign(globalThis, {
  HTMLElement: El, CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } }, Event: class {},
  customElements: { get: (n) => registry[n], define: (n, c) => { registry[n] = c; } },
  window: { customCards: [] }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  document: { createElement: (tag) => ({ tag, textContent: "" }) },
  ResizeObserver: class { observe() {} disconnect() {} },
});
globalThis.window.window = globalThis.window;

const { ProxonFwtBase, esc, TEXT } = await import(new URL("proxon-fwt-card.js", WWW).href);
const make = () => { const e = new ProxonFwtBase(); e._update = () => {}; e._hass = { language: "de", states: {} }; return e; };

test("TEXT has no duplicate keys within a language", () => {
  const body = textSrc.slice(textSrc.indexOf("export const TEXT = {"));
  const blocks = body.split(/\n  (?:de|en): \{/).slice(1);
  assert.equal(blocks.length, 2);
  for (const b of blocks) {
    const keys = [...b.matchAll(/(?:^|[\s,{])([a-z][a-z0-9_]*): "/g)].map((m) => m[1]);
    const dup = keys.filter((k, i) => keys.indexOf(k) !== i);
    assert.deepEqual(dup, []);
  }
});

test("de and en define the same keys", () => {
  assert.deepEqual(Object.keys(TEXT.de).sort(), Object.keys(TEXT.en).sort());
});

test("filter age sentence keeps its placeholders", () => {
  const p = make();
  assert.equal(p._t("f_age_text", "3", "180", "177"), "Tag 3 von 180 · noch 177 Tage");
});

test("esc masks markup in text and attributes", () => {
  assert.equal(esc(`<img src=x onerror="a">&'`), "&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;");
  assert.equal(esc(null), "");
});

test("history cache is dropped when the data source changes", () => {
  const p = make();
  p._settingsFor = "dev1";
  p._settings = { power_entity: "sensor.a" };
  let loads = 0;
  const loader = () => { loads++; return Promise.resolve(1); };
  p._hget("run", loader);
  p._hget("run", loader);
  assert.equal(loads, 1);
  p._settings = { power_entity: "sensor.b" };
  p._hget("run", loader);
  assert.equal(loads, 2);
  p._settingsFor = "dev2";
  p._hget("run", loader);
  assert.equal(loads, 3);
});

test("_write runs calls in order, locks while busy and reports failures", async () => {
  const p = make();
  const order = [];
  const first = p._write(async () => { order.push("a"); await null; order.push("b"); });
  assert.ok(p.attrs.has("busy"));
  await p._write(async () => order.push("ignored"));
  await first;
  assert.deepEqual(order, ["a", "b"]);
  assert.ok(!p.attrs.has("busy"));
  await p._write(async () => { throw new Error("boom"); });
  assert.equal(p.events.length, 1);
  assert.match(p.events[0].detail.message, /boom/);
  assert.ok(!p.attrs.has("busy"));
});

test("room details open in a dialog, one at a time, and close again", () => {
  const p = make();
  p._d = { central: {}, rooms: [{ climate: "climate.a" }, { climate: "climate.b" }] };
  const click = (act, v) => p._click({ composedPath: () => [{ dataset: { act, v } }] });
  click("rtoggle", "0");
  assert.deepEqual([...p._ropen], ["climate.a"]);
  click("rtoggle", "1");
  assert.deepEqual([...p._ropen], ["climate.b"]);
  click("rtoggle", "1");
  assert.equal(p._ropen.size, 0);
  click("rtoggle", "0");
  click("rclose");
  assert.equal(p._ropen.size, 0);
});

test("runtime and energy bars carry hover tooltips for every range", () => {
  const p = make();
  p._d = { central: {} };
  p._num = () => null;
  const day = 86400, t0 = Math.floor(Date.now() / 1000 / day) * day - 6 * day;
  const rows = Array.from({ length: 7 }, (_, i) => ({ t: t0 + i * day, h: 1 + i, starts: 2, out: 5 + i, kwh: 3 + i }));
  for (const range of ["24h", "7d", "30d", "1y"]) {
    const html = p._barChart(rows, { key: "h", label: "runtime", color: "#3fa660", unit: "h", range, out: true });
    assert.equal((html.match(/data-tip="/g) || []).length, 7, range);
    assert.match(html, /class="tip"/);
  }
  assert.match(p._barChart(rows, { key: "kwh", label: "energy", color: "#BA7517", unit: "kWh", range: "7d" }), /data-tip="[^"]*\|3 kWh/);
  assert.match(p._barChart([], { key: "h", label: "runtime", color: "#000", unit: "h", range: "7d" }), /class="note"/);
});

test("power entities reporting kW or MW are normalised to W", () => {
  const p = make();
  p._d = { central: { power_consumption: "sensor.p" } };
  p._config = {};
  const set = (state, unit) => { p._hass.states["sensor.p"] = { state, attributes: { unit_of_measurement: unit } }; p._hass.entities = {}; };
  p._num = (id) => { const s = p._hass.states[id]; return s ? Number(s.state) : null; };
  p._state = (id) => p._hass.states[id];
  p._opt = () => undefined;
  set("450", "W"); assert.equal(p._pnum(), 450);
  set("0.45", "kW"); assert.equal(p._pnum(), 450);
  set("0.0005", "MW"); assert.equal(p._pnum(), 500);
});

test("a dismissed hint survives a short gap of its cause but not a long one", () => {
  const p = make();
  p._dismissedLoaded = true;
  p._saveDismissed = () => {};
  p._dismissed = { co2: Date.now() };
  p._pruneDismissed([{ key: "co2" }]);
  p._pruneDismissed([]);
  assert.ok("co2" in p._dismissed);
  p._seen.co2 = Date.now() - 31 * 60000;
  p._pruneDismissed([]);
  assert.ok(!("co2" in p._dismissed));
});

test("fast +/- clicks add up and are written once", async () => {
  const p = make();
  const calls = [];
  p._hass.callService = async (...a) => { calls.push(a); };
  p._hass.states["climate.a"] = { state: "heat", attributes: { temperature: 20, min_temp: 18, max_temp: 30, target_temp_step: 1 } };
  p._state = (id) => p._hass.states[id];
  p._d = { central: {}, rooms: [{ climate: "climate.a" }] };
  for (let i = 0; i < 3; i++) p._bump("climate.a", 1);
  assert.equal(p._tgt("climate.a", p._hass.states["climate.a"].attributes), 23);
  await new Promise((r) => setTimeout(r, 700));
  assert.equal(calls.length, 1);
  assert.equal(JSON.stringify(calls[0]), JSON.stringify(["climate", "set_temperature", { entity_id: "climate.a", temperature: 23 }]));
});

test("history loads wait for the settings and failed loads are retried soon", async () => {
  const p = make();
  p._settingsFor = "dev1";
  let loads = 0;
  p._hget("x", () => { loads++; return Promise.resolve(1); });
  assert.equal(loads, 0); // settings not loaded yet
  p._settings = {};
  p._hget("x", () => { loads++; return Promise.reject(new Error("ws")); });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(loads, 1);
  assert.equal(p._hc.x.v, null);
  assert.ok(Date.now() - p._hc.x.t > 250000); // cached as nearly expired: retried after ~15 s, not 5 min
});

test("discovery is reused until the registries change", () => {
  const p = make();
  let runs = 0;
  p._discoverNow = () => { runs++; return { central: {}, rooms: [] }; };
  p._config = {};
  p._hass.entities = {}; p._hass.devices = {};
  p._discover(); p._discover();
  assert.equal(runs, 1);
  p._hass.entities = {};
  p._discover();
  assert.equal(runs, 2);
  p._dmiss = true; // a state was missing: the result must not be cached
  p._discoverNow = () => { runs++; p._dmiss = true; return { central: {}, rooms: [] }; };
  p._hass.devices = {};
  p._discover(); p._discover();
  assert.equal(runs, 4);
});

test("styles fall back to a <style> tag without constructable stylesheets", () => {
  const p = make();
  assert.match(p._styleTag(), /^<style>/);
});

test("unknown translation keys (raw entity states) are masked", () => {
  const p = make();
  assert.equal(p._t('<img src=x onerror="a">'), "&lt;img src=x onerror=&quot;a&quot;&gt;");
  assert.equal(p._t("f_unknown").includes("<"), false);
});

test("bar chart tooltips are built from text nodes, not parsed as markup", () => {
  const tip = { style: {}, offsetWidth: 0, replaceChildren(...c) { this.children = c; }, set innerHTML(v) { throw new Error("innerHTML used"); } };
  const handlers = {};
  const svg = { addEventListener: (n, f) => { handlers[n] = f; }, closest: () => null };
  const el = { getAttribute: () => "<img onerror=x>|1 h" };
  const box = { querySelector: (q) => (q === "[data-tip]" ? {} : q === "svg" ? svg : tip), getBoundingClientRect: () => ({ left: 0, width: 100 }) };
  const p = make();
  p.shadowRoot.querySelectorAll = () => [box];
  p._bindTips();
  handlers.pointermove({ target: { closest: () => el }, clientX: 5 });
  assert.equal(tip.children[0].textContent, "<img onerror=x>");
  assert.equal(tip.children[1].textContent, "1 h");
});

test("rooms follow the configured room number, not the registry order", () => {
  const p = make();
  const climate = (id, dev) => ({ entity_id: `climate.${id}`, platform: "proxon_modbus", device_id: dev });
  p._hass.entities = {
    mode: { entity_id: "select.mode", platform: "proxon_modbus", device_id: "central", translation_key: "operating_mode" },
    c1: climate("b", "r1"), c0: climate("a", "r0"),
  };
  const dev = (id, name, n) => ({ id, name, via_device_id: "central", identifiers: n === undefined ? [] : [["proxon_modbus", `entry_room_${n}`]] });
  p._hass.devices = { r1: dev("r1", "Zweites", 1), r0: dev("r0", "Erstes", 0), central: { id: "central", name: "Proxon" } };
  p._config = {};
  assert.equal(JSON.stringify(p._discoverNow().rooms.map((r) => r.name)), '["Erstes","Zweites"]');
  p._hass.devices = { r1: dev("r1", "Zweites"), r0: dev("r0", "Erstes"), central: { id: "central", name: "Proxon" } };
  assert.equal(JSON.stringify(p._discoverNow().rooms.map((r) => r.name)), '["Zweites","Erstes"]'); // no identifiers: registry order
});

test("an energy meter gives the consumption per bucket and replaces the estimate from the power", async () => {
  const p = make();
  p._d = { central: { power_consumption: "sensor.p", hp_runtime_total: "sensor.rt" } };
  p._config = {};
  const day = 86400e3, t0 = Math.floor(Date.now() / day) * day - 2 * day;
  let meterUnit = "Wh", withMeter = true;
  p._opt = (k) => (k === "energy_entity" && withMeter ? "sensor.e" : undefined);
  p._state = (id) => (id === "sensor.e" ? { attributes: { unit_of_measurement: meterUnit } } : { attributes: {} });
  p._outdoorId = () => null;
  p._pscale = () => 1;
  p._hass.callWS = async () => ({
    "sensor.rt": [{ start: t0, change: 2 }, { start: t0 + day, change: 3 }],
    "sensor.p": [{ start: t0, mean: 1000 }, { start: t0 + day, mean: 2000 }],
    "sensor.e": withMeter ? [{ start: t0, change: 1500 }, { start: t0 + day, change: 2500 }] : [],
  });
  assert.equal(p._escale === undefined, false);
  let rows = await p._loadBuckets(p._d, "7d");
  assert.deepEqual(rows.map((r) => r.kwh), [1.5, 2.5]); // Wh -> kWh, not 1000 W x 24 h
  assert.equal(rows.meter, true);
  meterUnit = "MWh";
  assert.equal(p._escale(), 1e3);
  meterUnit = "kWh";
  assert.equal(p._escale(), 1);
  withMeter = false; // no meter configured: estimate from the mean power
  rows = await p._loadBuckets(p._d, "7d");
  assert.deepEqual(rows.map((r) => Math.round(r.kwh)), [24, 48]);
  assert.equal(rows.meter, false);
});

// ---- global search ------------------------------------------------------------
const { searchPalette, paletteMove, renderPalette } = await import(new URL("lib/palette.js", WWW).href);
const E = [{ group: "devices", id: "r", label: "Küche", keywords: [], searchOnly: true },
  { group: "pages", id: "p", label: "Übersicht", keywords: [] }, { group: "actions", id: "a", label: "Stoßlüften 30 Min.", keywords: ["boost"] }];

test("palette: finds without accents, groups in order, empty search hides devices", () => {
  assert.equal(searchPalette("kuche", E)[0].items[0].id, "r");
  assert.equal(searchPalette("boost", E)[0].id, "actions");
  assert.deepEqual(searchPalette("", E).map((g) => g.id), ["pages", "actions"]);
  assert.equal(paletteMove(searchPalette("", E), 0, "Tab"), 1);
  assert.equal(paletteMove(searchPalette("", E), 0, "ArrowUp"), 1);
});

test("palette: ß and subscript digits are found as typed on a plain keyboard", () => {
  assert.equal(searchPalette("stoss", E)[0].items[0].id, "a");
  assert.equal(searchPalette("co2", [{ group: "devices", id: "c", label: "Bad CO₂" }])[0].items[0].id, "c");
});

test("palette: markup in labels, values and the query is masked; the chosen option is announced to the field", () => {
  const entries = [{ group: "pages", id: "x", label: 'A<b>"&', sub: "<i>", icon: "rooms" }];
  const t = (k, ...a) => [k, ...a].join(" ");
  const html = renderPalette(searchPalette("", entries), { t, query: '"><img>', sel: 0 });
  assert.ok(!html.includes("<b>\"") && !html.includes("<i>") && !html.includes("<img>"));
  assert.ok(html.includes('aria-activedescendant="pal-o-0"') && html.includes('id="pal-o-0"') && html.includes('role="combobox"') && html.includes('role="listbox"') && html.includes('aria-live="polite"'));
  const none = renderPalette([], { t, query: "zz", sel: 0 });
  assert.ok(!none.includes("aria-activedescendant") && none.includes("pal_none zz"));
});

test("colour schemes: unknown choices fall back, the mode follows Home Assistant unless chosen", async () => {
  const { cleanLook, isDark, tokens, SCHEMES } = await import(new URL("lib/theme.js", WWW).href);
  assert.deepEqual(cleanLook({ scheme: "pink", mode: "neon", size: "huge" }), { scheme: "ocean", mode: "auto", size: "normal" });
  assert.equal(tokens({ scheme: "ocean", size: "small" }, false)["--pp-fs"], "0.857");
  assert.equal(isDark({ mode: "auto" }, true), true);
  assert.equal(isDark({ mode: "light" }, true), false);
  for (const scheme of Object.keys(SCHEMES)) {
    for (const dark of [false, true]) assert.ok(Object.values(tokens({ scheme }, dark)).every(Boolean));
  }
  // light: the ground is clearly darker than the white cards, muted text stays readable on it
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const scheme of Object.keys(SCHEMES)) {
    const t = tokens({ scheme }, false);
    assert.ok(contrast(t["--card-background-color"], t["--primary-background-color"]) > 1.15, `${scheme}: cards stand out`);
    assert.ok(contrast(t["--secondary-text-color"], t["--primary-background-color"]) >= 4.5, `${scheme}: muted text is readable`);
    assert.equal(t["--text-primary-color"], "#fff");
  }
});

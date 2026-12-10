import { PRESETS, SECTION_ORDER, LAYOUTS, TAB_GROUPS, OVERVIEW_TILES, ROOM_VIEWS, HISTORY_RANGES, OPERATION_ITEMS, HOTWATER_ITEMS, SCHEMA_VIEWS, HISTORY_METRICS, METRIC_META, resolveSections } from "./constants.js";
import { TEXT } from "./text.js";

// The sections in the editor, grouped by purpose.
const GROUPS = [["operate", ["operation", "rooms", "hotwater"]], ["plant", ["overview", "schema", "status"]], ["details", ["refrigerant", "history", "runtime", "energy"]]];
const HELPERS = GROUPS.map(([g]) => `sec_${g}`);
// Display options that the form shows as they are; booleans default to true, the others to "not set".
const BOOLS = ["show_state", "show_alerts", "merge_operation"];
const PLAIN = ["title", "default_tab", "history_range", "history_metric", "rooms_view", "rooms", "hotwater"];
// Part lists: shown with every entry ticked when not set; the full list is not written to the config.
const PARTS = { overview_tiles: OVERVIEW_TILES, operation_items: OPERATION_ITEMS, hotwater_items: HOTWATER_ITEMS, history_metrics: HISTORY_METRICS };
// Labels of the operation parts: the texts the card itself uses for them.
const OP_LABEL = { mode: "mode", fan: "fan_stage_l", rpm: "drive_speed", intensive: "intensive", restore: "fan_restore", ptc_fan: "ptc_fan", boost: "boost", cooling: "cooling_enable" };

export class ProxonFwtCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = config;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._form) this._form.hass = hass;
  }

  get _T() {
    const lang = ((this._hass && this._hass.language) || "en").split("-")[0];
    return TEXT[lang] || TEXT.en;
  }

  _label(name) {
    const T = this._T;
    return T[`ed_${name}`] || T[name] || name;
  }

  // The preset shown: an explicit list is "custom", else the chosen preset (standard by default).
  _preset(cfg) {
    if (cfg.sections !== undefined) return "custom";
    return PRESETS[cfg.preset] ? cfg.preset : "standard";
  }

  // What the form shows: the preset, the sections per group, the layout.
  _data(cfg) {
    const secs = resolveSections(cfg);
    const data = { preset: this._preset(cfg), layout: LAYOUTS.includes(cfg.layout) ? cfg.layout : "stacked", outdoor_side: cfg.outdoor_side || "auto", device_id: cfg.device_id || "" };
    for (const [g, list] of GROUPS) data[`sec_${g}`] = secs.filter((s) => list.includes(s));
    data.order = secs;
    for (const k of BOOLS) data[k] = cfg[k] !== false;
    for (const k of PLAIN) if (cfg[k] !== undefined) data[k] = cfg[k];
    for (const [k, all] of Object.entries(PARTS)) data[k] = cfg[k] || all;
    data.schema_view = cfg.schema_view || "auto";
    return data;
  }

  // The form's value back into the card config: a changed preset replaces the list, changed sections make it "custom".
  _config_from(v) {
    const prev = this._data(this._config);
    const cfg = { ...this._config };
    for (const k of HELPERS) delete cfg[k];
    delete cfg.order;
    // The chosen sections keep the order they had; newly ticked ones go to the end. The order list itself reorders them.
    const ticked = (val) => SECTION_ORDER.filter((s) => HELPERS.some((h) => (val[h] || []).includes(s)));
    const pickedBefore = prev.order;
    const now = ticked(v);
    let picked = [...pickedBefore.filter((s) => now.includes(s)), ...now.filter((s) => !pickedBefore.includes(s))];
    // The order list only sorts: a section removed there stays (it is hidden by unticking it above).
    if (Array.isArray(v.order) && v.order.join() !== pickedBefore.join() && now.join() === ticked(prev).join()) {
      const kept = v.order.filter((s) => now.includes(s));
      if (now.every((s) => kept.includes(s))) picked = kept; // a removal there changes nothing
    }
    if (v.preset && v.preset !== prev.preset) { // an emptied preset field is ignored, it must not drop an own list
      delete cfg.sections;
      if (v.preset === "custom") cfg.sections = pickedBefore;
      else if (v.preset === "standard") delete cfg.preset;
      else cfg.preset = v.preset;
    } else if (picked.join() !== pickedBefore.join()) {
      cfg.sections = picked;
      delete cfg.preset;
    }
    if (v.layout === "tabs") cfg.layout = "tabs"; else delete cfg.layout;
    if (v.outdoor_side && v.outdoor_side !== "auto") cfg.outdoor_side = v.outdoor_side; else delete cfg.outdoor_side;
    if (v.device_id) cfg.device_id = v.device_id; else delete cfg.device_id;
    for (const k of BOOLS) if (v[k] === false) cfg[k] = false; else delete cfg[k];
    for (const k of PLAIN) if (v[k] !== undefined && v[k] !== "" && !(Array.isArray(v[k]) && !v[k].length)) cfg[k] = v[k]; else delete cfg[k];
    for (const [k, all] of Object.entries(PARTS)) {
      const list = Array.isArray(v[k]) ? v[k] : all;
      // overview_tiles keeps the order picked there; the other lists are ticks only, kept in the order the card draws them
      const val = k === "overview_tiles" ? list : all.filter((x) => list.includes(x));
      if (val.join() !== all.join()) cfg[k] = val; else delete cfg[k];
    }
    if (v.schema_view && v.schema_view !== "auto") cfg.schema_view = v.schema_view; else delete cfg.schema_view;
    // Only the keys of the form are cleaned; other YAML keys stay as the user wrote them.
    for (const k of [...BOOLS, ...PLAIN, ...Object.keys(PARTS), "preset", "layout", "outdoor_side", "device_id", "sections", "schema_view"]) if (cfg[k] === "" || cfg[k] === undefined || cfg[k] === null) delete cfg[k];
    return cfg;
  }

  // The room names of the integration (devices below the central unit with a "_room_<n>" identifier), for the room picker.
  _roomNames() {
    const devs = Object.values((this._hass && this._hass.devices) || {});
    return devs.filter((d) => (d.identifiers || []).some((i) => i && i[0] === "proxon_modbus" && /_room_\d+$/.test(String(i[1]))))
      .map((d) => d.name_by_user || d.name).filter(Boolean);
  }

  // The hot water heat pumps of the integration (devices with a "_twwp_<id>" identifier), for the hot water picker.
  _twwpNames() {
    const devs = Object.values((this._hass && this._hass.devices) || {});
    return devs.filter((d) => (d.identifiers || []).some((i) => i && i[0] === "proxon_modbus" && /_twwp_[^_]+$/.test(String(i[1]))))
      .map((d) => d.name_by_user || d.name).filter(Boolean);
  }

  _render() {
    if (!this._config) return;
    const T = this._T;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.addEventListener("value-changed", (ev) => {
        const cfg = this._config_from(ev.detail.value);
        this._config = cfg;
        this._form.data = this._data(cfg);
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: cfg }, bubbles: true, composed: true }));
      });
      this.appendChild(this._form);
    }
    const sel = (name, options, required = false) => ({ name, ...(required ? { required: true } : {}), selector: { select: { mode: "dropdown", options } } });
    const opt = (value, label) => ({ value, label });
    const ticks = (name, options) => ({ name, selector: { select: { multiple: true, mode: "list", options } } });
    const metrics = HISTORY_METRICS.map((m) => opt(m, T[METRIC_META[m].label]));
    const order = resolveSections(this._config);
    this._form.hass = this._hass;
    this._form.computeLabel = (s) => (HELPERS.includes(s.name) ? T[`ed_g_${s.name.slice(4)}`] : this._label(s.name));
    this._form.computeHelper = (s) => T[`ed_h_${s.name}`] || undefined;
    this._form.schema = [
      sel("preset", ["compact", "standard", "all", "custom"].map((p) => opt(p, T[`ed_p_${p}`])), true),
      sel("layout", LAYOUTS.map((l) => opt(l, T[`ed_l_${l}`])), true),
      { type: "expandable", name: "", title: T.ed_sections, flatten: true, schema: GROUPS.map(([g, list]) => (
        { name: `sec_${g}`, selector: { select: { multiple: true, mode: "list", options: list.map((s) => opt(s, T[`sec_${s}`])) } } }))
        .concat([{ name: "order", selector: { select: { multiple: true, reorder: true, mode: "dropdown", options: order.map((s) => opt(s, T[`sec_${s}`])) } } }]) },
      { type: "expandable", name: "", title: T.ed_display, flatten: true, schema: [
        { name: "title", selector: { text: {} } },
        { name: "show_state", selector: { boolean: {} } },
        { name: "show_alerts", selector: { boolean: {} } },
        sel("default_tab", TAB_GROUPS.map(([id, list]) => opt(id, T[`sec_${list[0]}`])))] },
      { type: "expandable", name: "", title: T.ed_content, flatten: true, schema: [
        { name: "overview_tiles", selector: { select: { multiple: true, reorder: true, mode: "dropdown", options: OVERVIEW_TILES.map((k) => opt(k, T[`ed_t_${k}`])) } } },
        { name: "merge_operation", selector: { boolean: {} } },
        ticks("operation_items", OPERATION_ITEMS.map((k) => opt(k, T[OP_LABEL[k]]))),
        sel("schema_view", SCHEMA_VIEWS.map((k) => opt(k, T[`ed_s_${k}`])), true),
        sel("rooms_view", ROOM_VIEWS.map((r) => opt(r, T[r]))),
        { name: "rooms", selector: { select: { multiple: true, reorder: true, custom_value: true, mode: "dropdown", options: this._roomNames().map((n) => opt(n, n)) } } },
        { name: "hotwater", selector: { select: { multiple: true, reorder: true, custom_value: true, mode: "dropdown", options: this._twwpNames().map((n) => opt(n, n)) } } },
        ticks("hotwater_items", HOTWATER_ITEMS.map((k) => opt(k, T[`ed_w_${k}`]))),
        sel("history_range", HISTORY_RANGES.map((r) => opt(r, T[`ed_r_${r}`]))),
        sel("history_metric", metrics),
        { name: "history_metrics", selector: { select: { multiple: true, mode: "dropdown", options: metrics } } }] },
      { type: "expandable", name: "", title: T.ed_advanced, flatten: true, schema: [
        sel("outdoor_side", [opt("auto", T.ed_side_auto), opt("left", T.ed_left), opt("right", T.ed_right)], true),
        { name: "device_id", selector: { device: { filter: { integration: "proxon_modbus" }, entity: { domain: "select" } } } }] },
    ];
    // Sensors and the speed limits come from the integration options (or the YAML); they stay in the config untouched.
    this._form.data = this._data(this._config);
  }
}

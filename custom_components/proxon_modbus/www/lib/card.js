import { resolveSections, GRID_SECTIONS, PRESETS, LAYOUTS, TAB_GROUPS, OVERVIEW_TILES, ROOM_VIEWS, HISTORY_RANGES, OPERATION_ITEMS, HOTWATER_ITEMS, SCHEMA_VIEWS, HISTORY_METRICS, esc } from "./constants.js";

// A list option: undefined stays undefined, else every entry must be one of `allowed` (when given).
const listOpt = (config, key, allowed) => {
  const v = config[key];
  if (v === undefined) return;
  if (!Array.isArray(v) || v.some((x) => typeof x !== "string" || (allowed && !allowed.includes(x)))) {
    throw new Error(`${key} must be a list${allowed ? ` of: ${allowed.join(", ")}` : " of names"}`);
  }
};
const oneOf = (config, key, allowed) => {
  if (config[key] !== undefined && !allowed.includes(config[key])) throw new Error(`${key} must be one of: ${allowed.join(", ")}`);
};
import { ProxonFwtBase } from "./compose.js";

export class ProxonFwtCard extends ProxonFwtBase {
  static getStubConfig() {
    return { type: "custom:proxon-fwt-card" };
  }

  static getConfigElement() {
    return document.createElement("proxon-fwt-card-editor");
  }

  setConfig(config) {
    const sections = resolveSections(config);
    if (config.preset && !PRESETS[config.preset] && config.preset !== "custom") {
      throw new Error(`preset must be one of: ${Object.keys(PRESETS).join(", ")}, custom`);
    }
    if (config.layout && !LAYOUTS.includes(config.layout)) {
      throw new Error(`layout must be one of: ${LAYOUTS.join(", ")}`);
    }
    if (config.outdoor_side && !["left", "right"].includes(config.outdoor_side)) {
      throw new Error("outdoor_side must be 'left' or 'right'");
    }
    listOpt(config, "overview_tiles", OVERVIEW_TILES);
    listOpt(config, "rooms");
    listOpt(config, "operation_items", OPERATION_ITEMS);
    listOpt(config, "hotwater_items", HOTWATER_ITEMS);
    listOpt(config, "hotwater");
    listOpt(config, "history_metrics", HISTORY_METRICS);
    oneOf(config, "rooms_view", ROOM_VIEWS);
    oneOf(config, "history_range", HISTORY_RANGES);
    oneOf(config, "history_metric", HISTORY_METRICS);
    oneOf(config, "schema_view", SCHEMA_VIEWS);
    oneOf(config, "default_tab", TAB_GROUPS.map(([id]) => id));
    for (const k of ["show_alerts", "show_state", "merge_operation"]) if (config[k] !== undefined && typeof config[k] !== "boolean") throw new Error(`${k} must be true or false`);
    // Starting values: applied when the option changes, so a click in the card (view, tab, range) is kept until then.
    const prev = this._config || {};
    if (config.rooms_view !== prev.rooms_view) this._view = config.rooms_view || "tiles";
    if (config.default_tab !== prev.default_tab) this._ctab = config.default_tab;
    if (config.history_range !== prev.history_range) this._histRange = config.history_range;
    if (config.history_metric !== prev.history_metric) this._metric = config.history_metric;
    this._config = { max_fan_rpm: 3000, max_compressor_rpm: 6000, ...config, sections };
    this._sig = "";
    if (this._hass) this._update();
  }

  getCardSize() {
    const c = this._config;
    if (!c || !c.sections) return 6;
    if (c.layout === "tabs") return 8; // one tab at a time: header, tab bar and the tallest usual tab
    return c.sections.length < 3 ? 6 : 12;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  // The rooms section shows only the rooms the card config names (room name or climate entity), in that order; all rooms without
  // the option. Everything else (PTC, hints, history, the figures) keeps using all rooms through `allRooms`.
  _discoverNow() {
    const d = super._discoverNow();
    const want = this._config && this._config.rooms;
    if (!d || !Array.isArray(want) || !want.length) return d;
    const key = (x) => String(x).trim().toLowerCase();
    const rooms = [];
    for (const w of want.map(key)) {
      const r = d.rooms.find((x) => !rooms.includes(x) && (key(x.climate) === w || key(x.name) === key(esc(w))));
      if (r) rooms.push(r);
    }
    return { ...d, rooms, allRooms: d.rooms, roomsFiltered: true };
  }

  // The sections as HTML, in the order of the config. Overview and operation share one card: the operation controls sit
  // under the overview figures, at the place of the overview (operation alone only when the overview has nothing to show).
  // merge_operation: false keeps them apart, each at its own place.
  _sectionHtml(d, secs) {
    const out = [];
    const ov = secs.includes("overview") ? this._overviewParts(d) : null;
    const merge = !!ov && secs.includes("operation") && this._config.merge_operation !== false;
    for (const s of secs) {
      if (s === "operation" && merge) continue;
      let html;
      if (s === "overview") html = ov ? `<ha-card class="ovw">${ov.head}${ov.body}${merge ? this._sec_operation(d, { bare: true }) : ""}</ha-card>` : "";
      else html = this[`_sec_${s}`](d);
      if (html) out.push([s, html]);
    }
    return out;
  }

  // Tabbed layout: one card, its head (state, mode, figures' title) stays; the tabs group the sections by purpose.
  // Within a tab the sections follow the order of the config (an own list may put the controls above the figures);
  // the tab keeps its name from the first of its sections in the fixed grouping.
  _tabsHtml(d) {
    const secs = this._config.sections;
    const o = this._overviewParts(d);
    const groups = TAB_GROUPS.map(([id, list, icon]) => ({ id, icon, mine: secs.filter((s) => list.includes(s)), first: list.find((s) => secs.includes(s)) })).filter((g) => g.mine.length);
    const build = (g) => g.mine.map((s) => (s === "overview" ? (o ? o.body : "") : s === "operation" ? this._sec_operation(d, { bare: true }) : this[`_sec_${s}`](d))).join("");
    // Which tabs have content: found by drawing all of them, but only when the discovery changed or once a minute.
    // In between only the open tab is drawn (the hidden ones would rebuild charts and load history for nothing).
    // Keyed on what decides about the tabs, not on the discovery object: that one is new on every update while a sensor still has no state.
    const key = `${secs.join()}|${Object.keys(d.central).length}|${d.rooms.length}|${(d.twwp || []).length}|${this._config.show_state === false}`;
    let known = this._tabsKnown;
    const fresh = !known || known.key !== key || Date.now() - known.t > 60000;
    const html = {};
    if (fresh) {
      for (const g of groups) html[g.id] = build(g);
      known = this._tabsKnown = { key, t: Date.now(), ids: groups.filter((g) => html[g.id]).map((g) => g.id) };
    }
    let ids = known.ids;
    if (!ids.length) return "";
    let curId = ids.includes(this._ctab) ? this._ctab : ids[0];
    if (!(curId in html)) html[curId] = build(groups.find((g) => g.id === curId));
    if (!html[curId]) { this._tabsKnown = null; return this._tabsHtml(d); } // the open tab became empty: look at all tabs again
    this._curTab = curId;
    const label = (id) => this._t(`sec_${groups.find((g) => g.id === id).first}`);
    const icon = (id) => groups.find((g) => g.id === id).icon;
    const bar = ids.length > 1 ? `<div class="ctabs" role="tablist" aria-label="${esc(this._config.title || "Proxon FWT")}">${ids.map((id) => `<button class="ctab ${id === curId ? "a" : ""}" id="ctab-${id}" role="tab" aria-selected="${id === curId}" aria-controls="cpanel" tabindex="${id === curId ? 0 : -1}" data-act="ctab" data-v="${id}" aria-label="${label(id)}">${this._icon(icon(id))}<span>${label(id)}</span></button>`).join("")}</div>` : "";
    return `<ha-card class="tabcard">${o ? o.head : `<div class="ovh"><b>${esc(this._config.title || "Proxon FWT")}</b></div>`}${bar}<div class="cbody"${ids.length > 1 ? ` id="cpanel" role="tabpanel" aria-labelledby="ctab-${curId}"` : ""}>${html[curId]}</div></ha-card>`;
  }

  // Chosen sections without any data (for example only "hotwater" and no hot water heat pump): say so instead of showing nothing.
  _emptyCard() {
    return `<ha-card><div class="empty">${this._t("empty_sections")}</div></ha-card>`;
  }

  _render() {
    const d = this._d;
    let body;
    if (!d) {
      body = `<ha-card><div class="empty">${this._config.device_id ? this._t("no_device", esc(this._config.device_id)) : this._t("none")}</div></ha-card>`;
    } else if (this._config.layout === "tabs") {
      const alerts = this._config.show_alerts === false ? "" : this._sec_alerts(d);
      const tabs = this._tabsHtml(d);
      body = tabs || alerts ? `<div class="stack">${alerts}${tabs}</div>` : this._emptyCard();
    } else {
      const parts = [];
      let cluster = [];
      const flush = () => {
        if (cluster.length) parts.push(`<div class="grid">${cluster.join("")}</div>`);
        cluster = [];
      };
      const alerts = this._config.show_alerts === false ? "" : this._sec_alerts(d);
      if (alerts) parts.push(alerts);
      for (const [s, html] of this._sectionHtml(d, this._config.sections)) {
        if (GRID_SECTIONS.includes(s)) cluster.push(html);
        else { flush(); parts.push(html); }
      }
      flush();
      body = parts.length ? `<div class="stack">${parts.join("")}</div>` : this._emptyCard();
    }
    this._paint(`${this._styleTag()}${body}`);
  }
}

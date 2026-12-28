// The settings page behind the gear: a grouped sidebar (on phones a list, one card per group) and the pages
// beside it. Side panel only. UI state: this._tab === "settings" and this._setPage (null: nothing chosen).
import { BAD, esc } from "./constants.js";
import { lineIcon } from "./icons.js";
import { MODES, SCHEMES, SIZES, isDark, tokens } from "./theme.js";

const REPO = "https://github.com/bertel2020/HA-Proxon_FWT";
const INTEGRATION = "/config/integrations/integration/proxon_modbus";
// without a chosen page the desktop shows this one (phones show the list)
const DEFAULT_PAGE = "ventilation";
// option key -> text key of its label
const OWN_VALUES = [["power_entity", "power"], ["energy_entity", "set_energy"], ["ptc_power_entity", "set_ptc_power"], ["ptc_energy_entity", "set_ptc_energy"], ["outdoor_entity", "set_outdoor_temp"]];
const TWWP_VALUES = [["water_temp", "tw_m_water"], ["outer_temp", "tw_outer_short"], ["brightness", "set_brightness"], ["pv_power", "tw_pv_power"], ["pv_power_avg", "set_pv_avg"],
  ["enable_switch", "set_release"], ["enable_pv_switch", "set_release_pv"], ["power_entity", "power"], ["energy_entity", "set_energy"]];

const link = (url, icon, text, cls) => `<a class="${cls}" href="${url}" target="_blank" rel="noopener noreferrer">${icon ? lineIcon(icon) : ""}<span>${text}</span></a>`;

export class SettingsMethods {
  _phone() {
    return !!(window.matchMedia && window.matchMedia("(max-width: 640px)").matches);
  }

  // Only an administrator can open the integration page; without the flag nothing is taken away.
  _noAdmin() {
    return this._hass.user?.is_admin === false;
  }

  // The pages of the settings: what the sidebar, the list on phones and the search show.
  _setPages(d) {
    const c = d.central, page = (id, group, line, chip = "") => ({ id, group, label: this._t(id === "warm" ? "tab_warm" : `set_${id}`), line, chip });
    // before the options are read (or without them) nothing is claimed about them
    const loaded = !!(this._settings && Object.keys(this._settings).length);
    const mode = this._state(c.operating_mode), offline = !mode || mode.state === "unavailable";
    const n = d.rooms.length, own = OWN_VALUES.filter(([k]) => this._opt(k)).length;

    const vent = [], restore = this._state(c.fan_stage_restore);
    if (restore && !BAD.includes(restore.state)) {
      const pref = c.fan_stage_preferred && this._state(c.fan_stage_preferred);
      const stage = /^stage_(\d)$/.exec((pref && pref.state) || restore.attributes.preferred_stage || "");
      vent.push(restore.state !== "on" ? this._t("set_l_restore_off") : stage ? this._t("set_l_restore", stage[1]) : this._t("set_l_restore_new"));
    }
    if (loaded) vent.push(this._t("set_l_filter", String(this._filterInfo(c).iv)));

    const out = [
      page("connection", "unit", this._t(offline ? "live_lost" : "set_connected"), offline ? this._t("set_offline") : ""),
      page("rooms", "unit", !n ? this._t("no_rooms") : n === 1 ? this._t("rs_room") : this._t("rs_rooms", String(n))),
      page("ventilation", "unit", vent.join(" · ") || "–"),
      page("measures", "unit", !loaded ? "–" : !own ? this._t("set_l_none") : own === 1 ? this._t("set_l_one") : this._t("set_l_many", String(own))),
    ];
    if (d.twwp.length) {
      const ctl = d.twwp.map((t) => this._state(t.ents.twwp_control)).filter((s) => s && !BAD.includes(s.state));
      const dry = ctl.some((s) => s.state !== "on");
      const pv = d.twwp.some((t) => this._twCfg(t).pv_power);
      out.push(page("warm", "unit", !ctl.length || (!loaded && !dry) ? "–" : this._t(dry ? "set_l_tw_obs" : pv ? "set_l_tw_pv" : "set_l_tw_temp"), dry ? this._t("tw_dry") : ""));
    }
    out.push(page("look", "panel", `${this._t(`look_${this._look.scheme}`)} · ${this._t(`look_${this._look.mode}`)} · ${this._t(`look_${this._look.size}`)}`));
    out.push(page("help", "panel", this._t("set_l_version", esc(this._opt("version", "–")))));
    return out;
  }

  _settingsView(d) {
    const pages = this._setPages(d);
    // a page that is gone (the heat pump was removed) falls back to the list
    const chosen = pages.find((p) => p.id === this._setPage), shown = chosen || pages.find((p) => p.id === DEFAULT_PAGE);
    const current = chosen || !this._phone() ? ' aria-current="page"' : "";
    const item = (p) => `<button class="setitem${p === shown ? " a" : ""}" data-act="settings" data-v="${p.id}"${p === shown ? current : ""}><span class="sett"><span class="setname">${p.label}</span><small>${p.line}</small></span>${p.chip ? `<span class="setchip">${p.chip}</span>` : ""}${lineIcon("chevron")}</button>`;
    const group = (id, rows) => `<section class="setgrp"><h3>${this._t(`set_group_${id}`)}</h3>${rows}</section>`;
    const of = (id) => pages.filter((p) => p.group === id).map(item).join("");
    const integration = `<a class="setitem" href="${INTEGRATION}" target="_blank" rel="noopener"><span class="sett"><span class="setname">${this._t("set_integration")}</span></span>${lineIcon("external")}</a>`;
    return `<div class="settings" data-open="${chosen ? 1 : 0}">
      <nav class="setnav" aria-label="${this._t("settings")}">${group("unit", of("unit"))}${this._noAdmin() ? "" : group("ha", integration)}${group("panel", of("panel"))}</nav>
      <div class="setbody"><button class="setback" data-act="setback">${lineIcon("back")}${this._t("settings")}</button>
        ${shown.id === "help" || shown.id === "look" ? "" : `<h2 class="settitle">${shown.label}</h2>`}${shown.id === "help" ? this._setHelp() : this._setContent(d, shown)}</div></div>`;
  }

  // A page of options: what is set now, and the way to the integration where it is changed.
  _setContent(d, p) {
    if (p.id === "look") return this._setAppearance();
    if (p.id === "connection") return this._setConnection(p);
    if (p.id === "rooms") return this._setRooms(d);
    if (p.id === "ventilation") return this._setVentilation(d.central);
    if (p.id === "measures") return this._setMeasures();
    return this._setHotWater(d, p);
  }

  _setCard(title, rows, more = "") {
    return `<ha-card class="setcard">${title ? `<h3>${title}</h3>` : ""}<div class="setrows">${rows.map(([label, value]) => `<div class="setrow"><span>${label}</span><b>${value}</b></div>`).join("")}</div>${more}</ha-card>`;
  }

  // Below the last card of a page: only an administrator gets the button.
  _setChange() {
    return this._noAdmin() ? `<p class="setnote">${this._t("set_by_admin")}</p>` : `<p class="setnote">${this._t("set_in_integration")}</p>
      <a class="setbtn" href="${INTEGRATION}" target="_blank" rel="noopener">${lineIcon("external")}<span>${this._t("set_change")}</span></a>`;
  }

  // A value of the options; "–" while they are not loaded (or lack it).
  _setValue(value, show = String) {
    return value === undefined || value === null ? "–" : show(value);
  }

  // The name of a chosen entity; "not set" only once the options are read.
  _setEntity(id, loaded = !!(this._settings && Object.keys(this._settings).length)) {
    if (!id) return loaded ? this._t("set_unset") : "–";
    return esc(this._state(id)?.attributes.friendly_name || id);
  }

  _setConnection(p) {
    const info = this._settings?.info || {};
    return this._setCard("", [
      [this._t("set_status"), p.line],
      [this._t("set_kind"), this._setValue(info.connection, (v) => this._t(v === "serial" ? "set_serial" : "set_tcp"))],
      [this._t("set_interval"), this._setValue(info.scan_interval, (v) => `${esc(v)} s`)],
      [this._t("cooling_available"), this._setValue(info.cooling_available, (v) => this._t(v ? "tw_yes" : "set_no"))],
    ], this._setChange());
  }

  _setRooms(d) {
    const info = this._settings?.info || {}, count = (v) => this._setValue(v, esc);
    const rooms = d.allRooms || d.rooms;
    const facts = this._setCard("", [[this._t("set_num_rooms"), count(info.num_rooms)], [this._t("set_num_co2"), count(info.num_co2_sensors)], [this._t("set_num_rf"), count(info.num_rf_sensors)]],
      rooms.length ? "" : this._setChange());
    return facts + (rooms.length ? this._setOwnSensors(rooms) : "");
  }

  // One row per room, one column per kind of sensor; on phones each room is a block of its own.
  _setOwnSensors(rooms) {
    const loaded = !!(this._settings && Object.keys(this._settings).length);
    const kinds = [["co2", "ownCo2"], ["humidity", "ownRf"]];
    const unset = `<span class="setunset">${this._setEntity(null, loaded)}</span>`;
    const row = (r) => {
      const none = !kinds.some(([, key]) => r[key]);
      const cells = kinds.map(([kind, key]) => `<td data-label="${this._t(`set_short_${kind}`)}">${r[key] ? this._setEntity(r[key]) : unset}</td>`).join("");
      return `<tr${none ? ' class="none"' : ""}><th scope="row">${r.name}</th>${cells}</tr>`;
    };
    return `<ha-card class="setcard"><h3>${this._t("set_own_sensors")}</h3><table class="setsens"><thead><tr><th scope="col">${this._t("set_room")}</th>${kinds.map(([kind]) => `<th scope="col">${this._t(`set_short_${kind}`)}</th>`).join("")}</tr></thead>
      <tbody>${rooms.map(row).join("")}</tbody></table>${this._setChange()}</ha-card>`;
  }

  // The one-off switches are entities: they work at once, for every user.
  _setVentilation(c) {
    const toggle = (id, act, key) => `<div class="row">${this._t(key)}<span class="sp"><ha-switch aria-label="${this._t(key)}" data-act="${act}" ${this._on(id) ? "checked" : ""} ${this._ok(id) ? "" : "disabled"}></ha-switch></span></div>`;
    let now = "";
    if (c.fan_stage_restore) {
      const preferred = c.fan_stage_preferred && this._ok(c.fan_stage_preferred) && this._state(c.fan_stage_preferred).state;
      const { pref, prefLabel } = this._restoreState(c);
      now += `${toggle(c.fan_stage_restore, "restoresw", "fan_restore")}<div class="row prefrow"><span>${this._t("fan_pref")}${preferred || prefLabel ? "" : `: ${this._t("fan_pref_none")}`}</span>${this._prefSeg(c, preferred || pref)}</div>`;
    }
    if (c.ptc_fan_boost) now += toggle(c.ptc_fan_boost, "ptcfansw", "ptc_fan");
    const info = this._settings?.info || {}, loaded = !!(this._settings && Object.keys(this._settings).length);
    return `${now ? `<ha-card class="setcard setsw"><h3>${this._t("set_now")}</h3>${now}</ha-card>` : ""}${this._setCard(this._t("set_options"), [
      [this._t("set_boost_minutes"), this._setValue(info.boost_minutes, (v) => `${esc(v)} min`)],
      [this._t("set_filter_interval"), loaded ? this._t("set_days", String(this._filterInfo(c).iv)) : "–"],
      [this._t("filter_recirc"), loaded ? this._t(this._recirc() ? "set_fitted" : "set_not_fitted") : "–"],
      [this._t("ed_outdoor_side"), loaded ? this._t(this._opt("outdoor_side", "left") === "right" ? "ed_right" : "ed_left") : "–"],
    ], this._setChange())}`;
  }

  _setMeasures() {
    return this._setCard("", OWN_VALUES.map(([k, label]) => [this._t(label), this._setEntity(this._opt(k))]), this._setChange());
  }

  // The legionella protection of one heat pump: its switch and, while it is on, the values. All are entities and work at once.
  _setLegionella(t, many = false) {
    const id = t.ents.twwp_legionella, on = this._on(id);
    if (!this._state(id)) return "";
    const step = (key, label, show) => {
      const entity = t.ents[key], name = this._t(label), down = !this._ok(entity), v = this._twTarget(entity);
      const btn = (dir, text, icon) => this._btn(`data-act="twstep" data-v="${esc(entity)}|${dir}" aria-label="${esc(this._t(text, name))}"`, "round", this._icon(icon), down);
      return entity ? `<div class="twrow"><small>${name}</small><div class="twstp">${btn(-1, "tw_dec", "mdi:minus")}<b>${v === null ? "–" : show(this._fmt(v, 0))}</b>${btn(1, "tw_inc", "mdi:plus")}</div></div>` : "";
    };
    return `<ha-card class="setcard setsw"><h3>${this._t("tw_l")}${many ? ` · ${t.name}` : ""}</h3>
      <div class="row">${this._t("tw_l_on")}<span class="sp"><ha-switch aria-label="${this._t("tw_l")}: ${this._t("tw_l_on")}" data-act="twctl" data-v="${esc(id)}" ${on ? "checked" : ""} ${this._ok(id) ? "" : "disabled"}></ha-switch></span></div>
      ${on ? step("twwp_legionella_days", "tw_l_days", (v) => this._t("set_days", v)) + step("twwp_legionella_temp", "tw_l_temp", (v) => `${v} °C`) + step("twwp_legionella_hold", "tw_l_hold", (v) => `${v} min`) : ""}
      <p class="setnote">${this._t("tw_l_about")}</p></ha-card>`;
  }

  _setHotWater(d, p) {
    return d.twwp.map((t) => this._setLegionella(t, d.twwp.length > 1)).join("") + d.twwp.map((t, i) => {
      const cfg = this._twCfg(t), loaded = Object.keys(cfg).length > 0, ctl = this._state(t.ents.twwp_control);
      const how = !ctl || BAD.includes(ctl.state) ? "–" : ctl.state !== "on" ? this._t("tw_dry") : this._t("tw_reg_on");
      return this._setCard(t.name, [[this._t("tw_reg"), how], ...TWWP_VALUES.map(([k, label]) => [this._t(label), this._setEntity(cfg[k], loaded)])],
        i === d.twwp.length - 1 ? this._setChange() : "");
    }).join("");
  }

  // Colour scheme and light/dark of the side panel: applied at once, kept for the Home Assistant user.
  _setAppearance() {
    const dark = isDark(this._look, this._hass.themes?.darkMode);
    const choice = (kind, values, dot = () => "") => `<div class="setpick"><span id="look-${kind}">${this._t(`look_${kind}_title`)}</span><div class="picks" role="group" aria-labelledby="look-${kind}">${values
      .map((v) => `<button type="button" class="pick${this._look[kind] === v ? " a" : ""}" aria-pressed="${this._look[kind] === v}" data-act="look" data-v="${kind}|${v}">${dot(v)}${this._t(`look_${v}`)}</button>`).join("")}</div></div>`;
    const dot = (scheme) => `<i class="swatch" style="background:${tokens({ ...this._look, scheme }, dark)["--primary-color"]}"></i>`;
    return `<ha-card class="setcard"><div class="looktop"><span class="looksign">${lineIcon("palette")}</span><h3>${this._t("set_look")}</h3></div>
      ${choice("scheme", Object.keys(SCHEMES), dot)}${choice("mode", MODES)}${choice("size", Object.keys(SIZES))}<p class="setnote">${this._t("look_note")}</p></ha-card>`;
  }

  _setHelp() {
    const manual = `${REPO}${(this._hass.language || "en").startsWith("de") ? "#readme" : "/blob/main/README.en.md"}`;
    const row = (url, icon, key) => link(url, icon, this._t(key), "helprow");
    const btn = (url, icon, text) => link(url, icon, text, "setbtn");
    return `<ha-card class="setcard helphead"><span class="logo"><img src="/proxon_modbus/icon.png" alt="" width="44" height="44"></span>
        <div><b>Proxon FWT</b><p class="setnote">${this._t("set_l_version", esc(this._opt("version", "–")))} · ${this._t("help_for")} · ${this._t("help_license")}</p>${link(REPO, "", this._t("help_source"), "helplink")}</div></ha-card>
      <div class="helpcols">
        <ha-card class="setcard"><h3>${this._t("help_title")}</h3>${row(manual, "book", "help_manual")}${row(`${REPO}/releases`, "list", "help_news")}${row(`${REPO}/issues/new`, "bug", "help_report")}${this._helpDiag()}</ha-card>
        <ha-card class="setcard"><h3>${this._t("help_support")}</h3><p class="setnote">${this._t("help_hobby")}</p>
          <div class="helpbtns">${btn(REPO, "star", this._t("help_star"))}${btn("https://buymeacoffee.com/bertel2020", "coffee", "Buy Me a Coffee")}${btn("https://ko-fi.com/bertel2020", "heart", "Ko-fi")}${btn("https://paypal.me/RobertoMartins", "card", "PayPal")}</div></ha-card>
      </div>
      <p class="setmark">${this._t("help_trademark")}</p>`;
  }

  // Only an administrator may download it; the id of the config entry comes with the options.
  _helpDiag() {
    if (this._noAdmin()) return `<p class="setnote">${this._t("help_diag_admin")}</p>`;
    if (!this._settings?.entry_id) return "";
    return `<button type="button" class="helprow" data-act="diagfile">${lineIcon("download")}<span>${this._t("help_diag")}</span></button>
      ${this._diagFailed ? `<p class="setnote" role="alert">${this._t("help_diag_failed")}</p>` : ""}<p class="setnote">${this._t("help_diag_hint")}</p>`;
  }

  // The same file Home Assistant offers on the page of the integration, fetched over a short-lived signed path.
  async _downloadDiagnostics() {
    const failed = !!this._diagFailed;
    this._diagFailed = false;
    try {
      const signed = await this._hass.callWS({ type: "auth/sign_path", path: `/api/diagnostics/config_entry/${this._settings.entry_id}`, expires: 60 });
      const a = document.createElement("a");
      a.href = signed.path;
      a.download = "";
      this.shadowRoot.appendChild(a);
      a.click();
      a.remove();
    } catch (e) {
      this._diagFailed = true;
    }
    if (failed || this._diagFailed) { this._sig = ""; this._update(); }
  }

  // The gear, a row or an entry of the search; without a page: the list on phones, the default page beside the sidebar else.
  _openSettings(page) {
    const fresh = this._tab !== "settings";
    this._schemaFull = this._hintsOpen = false;
    this._ropen?.clear();
    this._tab = "settings";
    this._setPage = page || null;
    // on phones the row or the list goes away with the click: the focus follows
    if (page && this._phone()) this._focusReq = "sel:.setback";
    this._sig = ""; this._update();
    if ((fresh || this._phone()) && this.scrollIntoView) this.scrollIntoView({ block: "start" });
  }

  _closeSettingsPage() {
    const was = this._setPage;
    this._setPage = null;
    if (was) this._focusReq = `sel:.setitem[data-v="${was}"]`;
    this._sig = ""; this._update();
  }
}

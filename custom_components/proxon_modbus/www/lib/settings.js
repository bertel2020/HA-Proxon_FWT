// The settings page behind the gear: a grouped sidebar (on phones a list, one card per group) and the pages
// beside it. Side panel only. UI state: this._tab === "settings" and this._setPage (null: nothing chosen).
import { BAD, esc } from "./constants.js";
import { lineIcon } from "./icons.js";

const REPO = "https://github.com/bertel2020/HA-Proxon_FWT";
const INTEGRATION = "/config/integrations/integration/proxon_modbus";
// without a chosen page the desktop shows this one (phones show the list)
const DEFAULT_PAGE = "ventilation";
const OWN_VALUES = ["power_entity", "outdoor_entity", "energy_entity", "ptc_power_entity", "ptc_energy_entity"];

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
    const n = d.rooms.length, own = OWN_VALUES.filter((k) => this._opt(k)).length;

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
    const integration = `<button class="setitem" data-act="integration"><span class="sett"><span class="setname">${this._t("set_integration")}</span></span>${lineIcon("external")}</button>`;
    return `<div class="settings" data-open="${chosen ? 1 : 0}"><h2 class="sethead">${this._t("settings")}</h2>
      <nav class="setnav" aria-label="${this._t("settings")}">${group("unit", of("unit"))}${this._noAdmin() ? "" : group("ha", integration)}${group("panel", of("panel"))}</nav>
      <div class="setbody"><button class="setback" data-act="setback">${lineIcon("back")}${this._t("settings")}</button>
        <h2 class="settitle">${shown.label}</h2>${shown.id === "help" ? this._setHelp() : this._setSummary(shown)}</div></div>`;
  }

  // A page of options: what is set now, and the way to the integration where it is changed.
  _setSummary(p) {
    return `<ha-card class="setcard"><div class="setnow"><span>${p.line}</span>${p.chip ? `<span class="setchip">${p.chip}</span>` : ""}</div>
      ${this._noAdmin() ? `<p class="setnote">${this._t("set_by_admin")}</p>` : `<p class="setnote">${this._t("set_in_integration")}</p>
      <button class="setbtn" data-act="integration">${lineIcon("external")}<span>${this._t("set_change")}</span></button>`}</ha-card>`;
  }

  _setHelp() {
    const manual = `${REPO}${(this._hass.language || "en").startsWith("de") ? "#readme" : "/blob/main/README.en.md"}`;
    const row = (url, icon, key) => link(url, icon, this._t(key), "helprow");
    const btn = (url, icon, text) => link(url, icon, text, "setbtn");
    return `<ha-card class="setcard helphead"><span class="logo"><img src="/proxon_modbus/icon.png" alt="" width="44" height="44"></span>
        <div><b>Proxon FWT</b><p class="setnote">${this._t("set_l_version", esc(this._opt("version", "–")))} · ${this._t("help_for")} · ${this._t("help_license")}</p>${link(REPO, "", this._t("help_source"), "helplink")}</div></ha-card>
      <div class="helpcols">
        <ha-card class="setcard"><h3>${this._t("help_title")}</h3>${row(manual, "book", "help_manual")}${row(`${REPO}/releases`, "list", "help_news")}${row(`${REPO}/issues/new`, "bug", "help_report")}<p class="setnote">${this._t(this._noAdmin() ? "help_diag_admin" : "help_diag")}</p></ha-card>
        <ha-card class="setcard"><h3>${this._t("help_support")}</h3><p class="setnote">${this._t("help_hobby")}</p>
          <div class="helpbtns">${btn(REPO, "star", this._t("help_star"))}${btn("https://buymeacoffee.com/bertel2020", "coffee", "Buy Me a Coffee")}${btn("https://ko-fi.com/bertel2020", "heart", "Ko-fi")}${btn("https://paypal.me/RobertoMartins", "card", "PayPal")}</div></ha-card>
      </div>
      <p class="setmark">${this._t("help_trademark")}</p>`;
  }

  // The gear, a row or an entry of the search; without a page: the list on phones, the default page beside the sidebar else.
  _openSettings(page) {
    const fresh = this._tab !== "settings";
    this._schemaFull = false;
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

  _openIntegration() {
    history.pushState(null, "", INTEGRATION);
    window.dispatchEvent(new CustomEvent("location-changed"));
  }
}

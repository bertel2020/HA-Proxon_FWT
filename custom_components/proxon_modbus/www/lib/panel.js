import { BLUE, CORAL, AMBER, GREEN, ROOM_HOLD_MS, esc, ink } from "./constants.js";
import { ProxonFwtBase, mixin } from "./compose.js";
import { PanelOverviewMethods } from "./panel-overview.js";
import { SettingsMethods } from "./settings.js";
import { lineIcon } from "./icons.js";
import { TEXT } from "./text.js";
import { searchPalette, paletteMove, renderPalette } from "./palette.js";
import { LOOK_KEY, applyLook, cleanLook } from "./theme.js";

export class ProxonFwtPanel extends ProxonFwtBase {
  get _isPanel() {
    return true;
  }

  constructor() {
    super();
    this._drawerMode = true;
    this._config = { max_fan_rpm: 3000, max_compressor_rpm: 6000 };
    this._setPage = null; // the chosen settings page
    this._pal = null; // the open search: { q, sel, id (of the chosen entry), back (where the focus was) }
    let cached;
    try { cached = JSON.parse(localStorage.getItem(LOOK_KEY)); } catch (e) { /* ignore */ }
    this._look = cleanLook(cached); // colour scheme and light/dark
    this.shadowRoot.addEventListener("input", (ev) => { if (ev.target && ev.target.id === "pal-q") this._palSearch(ev.target.value); });
    // a mouse press on the results must not take the focus out of the search field
    this.shadowRoot.addEventListener("mousedown", (ev) => this._palMouseDown(ev));
  }

  set hass(hass) {
    const first = !this._hass;
    super.hass = hass;
    this._paintLook();
    if (first) this._loadLook();
  }

  get hass() {
    return this._hass;
  }

  // ---- colour scheme ----------------------------------------------------

  _paintLook() {
    const dark = this._hass?.themes?.darkMode;
    const key = `${this._look.scheme}|${this._look.mode}|${this._look.size}|${dark}`;
    if (key === this._lookKey) return;
    this._lookKey = key;
    applyLook(this, this._look, dark);
  }

  // The choice of the Home Assistant user, so that it holds on every device; the browser's copy shows until it is read.
  async _loadLook() {
    let value;
    try { value = (await this._hass.callWS({ type: "frontend/get_user_data", key: LOOK_KEY }))?.value; } catch (e) { return; }
    if (!value || this._lookChosen) return; // chosen here in the meantime
    this._setLookValue(cleanLook(value));
  }

  _setLookValue(look) {
    this._look = look;
    try { localStorage.setItem(LOOK_KEY, JSON.stringify(look)); } catch (e) { /* ignore */ }
    this._paintLook();
    this._sig = ""; this._update();
  }

  // "scheme|forest" or "mode|dark" from the settings page.
  _chooseLook(choice) {
    const [kind, value] = String(choice).split("|");
    this._lookChosen = true;
    this._setLookValue(cleanLook({ ...this._look, [kind]: value }));
    this._hass.callWS({ type: "frontend/set_user_data", key: LOOK_KEY, value: this._look }).catch(() => {});
  }

  connectedCallback() {
    super.connectedCallback();
    if (this._keys || typeof document === "undefined") return;
    // capture phase: before the dialogs of the panel and before Home Assistant's own Ctrl+K on the window
    this._keys = (ev) => this._palKey(ev);
    document.addEventListener("keydown", this._keys, true);
    this._keyUp = (ev) => this._palKeyUp(ev);
    document.addEventListener("keyup", this._keyUp, true);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._hold) { this._releaseRooms(); this._sig = ""; }
    if (this._keys) {
      document.removeEventListener("keydown", this._keys, true);
      document.removeEventListener("keyup", this._keyUp, true);
      this._keys = this._keyUp = null;
    }
    this._eatEnter = false;
    if (this._pal || this._hintsOpen) { this._pal = null; this._hintsOpen = false; this._sig = ""; }
  }

  _uiSig() {
    // the times of the legionella protection are attributes, they can change while its status stays
    const legionella = ((this._d && this._d.twwp) || []).map((t) => JSON.stringify(this._state(t.ents.twwp_legionella_status)?.attributes)).join();
    return `${legionella}|${this._schemaFull ? "schema" : ""}|${this._hintsOpen ? "hints" : ""}|${this._pal ? `${this._pal.sel}|${this._pal.q}` : "-"}|${this._setPage || ""}`;
  }

  // ---- search (Ctrl/Cmd+K) ----------------------------------------------

  // Whether a key press is meant for the panel: it is on screen and the key does not come from a dialog of Home Assistant above it.
  _onScreen(ev) {
    if (this.isConnected === false || (this.getClientRects && !this.getClientRects().length)) return false;
    return !ev.composedPath().some((n) => /^(dialog|ha-(more-info-|voice-command-)?dialog|ha-(md|wa|adaptive)-dialog|ha-quick-bar)$/.test(n.localName || ""));
  }

  _palKeyUp(ev) {
    if (ev.key === "Enter") this._eatEnter = false;
  }

  _palMouseDown(ev) {
    const t = ev.target;
    if (this._pal && t.id !== "pal-q" && t.closest && t.closest(".pal")) ev.preventDefault();
  }

  _palKey(ev) {
    if (ev.isComposing || ev.keyCode === 229) return; // the keys of an input method belong to it
    if (ev.key === "Enter") {
      // a held Enter must neither run an entry, nor click the button the focus returns to and open the search again
      if (ev.repeat && (this._pal || this._eatEnter)) { ev.preventDefault(); ev.stopImmediatePropagation(); return; }
      this._eatEnter = !!this._pal;
    }
    const toggle = (ev.key === "k" || ev.key === "K") && (ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey;
    if (!(toggle || this._pal) || !this._onScreen(ev)) return;
    const take = () => { ev.preventDefault(); ev.stopImmediatePropagation(); };
    if (toggle) {
      if (!this._pal && !this._d) return;
      take();
      if (ev.repeat) return;
      if (this._pal) this._palClose(); else this._palOpen();
    } else if (ev.key === "Escape") {
      take();
      this._palClose();
    } else if (ev.key === "Enter") {
      const from = ev.composedPath()[0];
      if (from && from.tagName === "BUTTON") return;
      take();
      this._palPick(this._pal.sel);
    } else if (ev.key === "ArrowDown" || ev.key === "ArrowUp" || (ev.key === "Tab" && !ev.ctrlKey && !ev.metaKey && !ev.altKey)) {
      take(); // Tab stays in the dialog: it moves between the groups
      this._pal.sel = paletteMove(this._palGroups || [], this._pal.sel, ev.key, ev.shiftKey);
      this._pal.id = this._palItems()[this._pal.sel]?.id;
      this._palDraw();
    }
  }

  _palItems() {
    return (this._palGroups || []).flatMap((g) => g.items);
  }

  _palOpen() {
    if (this._pal || !this._d) return;
    this._slideRelease(); // nothing is redrawn under a dragged slider
    this._hintsOpen = false;
    this._pal = { q: "", sel: 0, back: this.shadowRoot.activeElement || null };
    this._sig = ""; this._update();
    const input = this.shadowRoot.querySelector && this.shadowRoot.querySelector("#pal-q");
    if (input) input.focus();
  }

  // Closing gives the focus back to where it was, else to the magnifier.
  _palClose() {
    const pal = this._pal;
    if (!pal) return;
    this._pal = null;
    this._palGroups = null;
    this._sig = ""; this._update();
    const root = this.shadowRoot;
    const back = pal.back && pal.back.isConnected ? pal.back : root.querySelector && root.querySelector('[data-act="palopen"]');
    if (back && back.focus) back.focus({ preventScroll: true });
  }

  _palSearch(q) {
    if (!this._pal) return;
    Object.assign(this._pal, { q, sel: 0, id: undefined });
    const list = this.shadowRoot.querySelector && this.shadowRoot.querySelector("#pal-list");
    if (list) list.scrollTop = 0;
    this._palDraw();
  }

  _palDraw() {
    this._sig = ""; this._update();
    const el = this.shadowRoot.querySelector && this.shadowRoot.querySelector(`#pal-o-${this._pal?.sel}`);
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
  }

  // Runs the entry at this place of the list only if it is still offered now: the list may be older than the states.
  _palPick(at) {
    const id = this._palItems()[at]?.id;
    if (id === undefined || !this._d) return;
    const entry = this._palEntries(this._d).find((e) => e.id === id);
    if (entry) this._palRun(entry); else this._palDraw();
  }

  // The HTML of the open search. The chosen entry stays chosen while values change; if it disappears, nothing is chosen
  // (never its neighbour: Enter could switch the unit in another way than the one meant).
  _palView() {
    const pal = this._pal;
    if (!this._d) { this._pal = this._palGroups = null; return ""; }
    if (!pal) return "";
    const groups = (this._palGroups = searchPalette(pal.q, this._palEntries(this._d)));
    const items = this._palItems();
    if (pal.id !== undefined) pal.sel = items.findIndex((e) => e.id === pal.id);
    else if (pal.sel >= 0) pal.sel = Math.max(0, Math.min(pal.sel, items.length - 1));
    pal.id = items[pal.sel]?.id;
    return renderPalette(groups, { t: (k, ...a) => this._t(k, ...a), query: pal.q, sel: pal.sel });
  }

  // Runs through _click like a click on the page, so the lock during a write and the error message apply.
  _palRun(entry) {
    if (!entry) return;
    this._palClose();
    if (entry.act === "rtoggle") { this._schemaFull = false; this._tab = "rooms"; this._ropen?.clear(); } // open it, never toggle it shut
    else if (entry.act === "tab") this._ropen?.clear();
    this._click({ composedPath: () => [{ dataset: { act: entry.act, v: entry.v } }] });
  }

  _click(ev) {
    const el = ev.composedPath().find((n) => n.dataset && n.dataset.act);
    switch (el && el.dataset.act) {
      case "palopen": this._palOpen(); break;
      case "palclose": this._palClose(); break;
      case "palscrim": if (this._pd === el) this._palClose(); break; // beside the dialog; a drag ending there is no close
      case "palrun": this._palPick(Number(el.dataset.pal)); break;
      case "hints": this._showHints(!this._hintsOpen); break;
      case "hintsclose":
        if (el.classList && el.classList.contains("nscrim") && this._pd !== el) break; // a drag that ended beside the window is not a close
        this._showHints(false); break;
      case "dismiss": case "undismiss": this._focusReq = "open"; super._click(ev); break; // the button is gone afterwards
      case "tab": this._hintsOpen = false; super._click(ev); break;
      case "settings": this._openSettings(el.dataset.v); break;
      case "setback": this._closeSettingsPage(); break;
      case "look": this._chooseLook(el.dataset.v); break;
      case "diagfile": this._downloadDiagnostics(); break;
      default: super._click(ev);
    }
  }

  _showHints(open) {
    if (open) { this._schemaFull = false; this._ropen?.clear(); } // the search can open them over another dialog, which would cover them
    this._hintsOpen = open;
    this._focusReq = open ? "open" : 'sel:[data-act="hints"]';
    this._sig = ""; this._update();
  }

  // What the search can find; only actions whose entity is available.
  _palEntries(d) {
    const c = d.central, h = this._hass, lang = h.language, out = [];
    const usable = (id) => { const s = this._state(id); return !!s && s.state !== "unavailable"; };
    const words = (...keys) => keys.flatMap((k) => [TEXT.de[k], TEXT.en[k]]).filter(Boolean);
    // the names of the discovery are already masked for HTML; the search needs them as they are
    const rawName = (devId, fallback) => { const dev = h.devices[devId]; return dev ? dev.name_by_user || dev.name : fallback; };
    const found = (id, label, sub, icon, keywords, act = "more", v = id) => out.push({ group: "devices", id: `v-${id}`, label, sub, icon, keywords, act, v, searchOnly: true });

    d.rooms.forEach((r, n) => {
      const name = rawName(h.entities[r.climate]?.device_id, r.name), i = this._roomInfo(r);
      const deg = (v, dg) => (v === null || v === undefined ? "–" : `${this._fmt(v, dg)}°`);
      found(r.climate, name, `${deg(i.cur, 1)} · ${this._t("target")} ${deg(i.tgt, i.tgt % 1 ? 1 : 0)} · ${i.st[0]}`, "rooms", words("rooms"), "rtoggle", String(n));
      if (r.co2) found(r.co2, `${name} CO₂`, i.co2 === null ? "–" : `${Math.round(i.co2)} ppm`, "diag", words("co2"));
      if (r.rf) found(r.rf, `${name} ${this._t("humidity")}`, i.rf === null ? "–" : `${Math.round(i.rf)} %`, "warm", words("humidity"));
    });

    const reading = (id, key, group, text, icon, suffix = "") => {
      if (id && this._state(id)) found(id, `${this._t(key)}${suffix}`, `${text} · ${this._t(group)}`, icon, words(key)); // the category is no keyword: it would rank level with a match in the name
    };
    const temp = (id) => (this._num(id) === null ? "–" : `${this._fmt(this._num(id))} °C`);
    const rpm = (id) => (this._num(id) === null ? "–" : `${this._num(id).toLocaleString(lang)} rpm`);
    for (const [k, key] of [["temp_supply_air", "supply"], ["temp_extract_air", "extract"], ["temp_exhaust_air", "exhaust"], ["temp_fresh_air", "fresh"]]) reading(c[k], key, "g_air", temp(c[k]), "thermo");
    reading(this._outdoorId(), "outside", "g_air", temp(this._outdoorId()), "thermo");
    const eff = this._efficiency();
    reading(c.heat_recovery, "efficiency", "g_air", eff === null ? "–" : `${eff} %`, "wind");
    for (const [k, key] of [["temp_pre_evaporator", "pre_evaporator"], ["temp_evaporator", "evaporator"], ["temp_post_preheat", "post_preheat"], ["temp_pre_condenser", "pre_condenser"], ["temp_condenser", "condenser"], ["temp_compressor", "compressor"]]) reading(c[k], key, "g_circuit", temp(c[k]), "thermo");
    for (const [k, key] of [["compressor_speed", "compressor"], ["fan_speed_supply", "supply_fan"], ["fan_speed_extract", "extract_fan"]]) reading(c[k], key, "g_drive", rpm(c[k]), "wind", " (rpm)");
    const power = this._pnum();
    reading(this._powerId(), "power_long", "heatpump", power === null ? "–" : `${this._fmt(power, power % 1 ? 1 : 0)} W`, "bolt");
    const age = this._num(c.filter_age_days);
    reading(c.filter_age_days, "filter_device", "sec_status", age === null ? "–" : this._t("f_day_of", String(Math.round(age)), String(this._filterInfo(c).iv)), "filter");
    for (const t of d.twwp) {
      const cur = this._state(t.heater)?.attributes.current_temperature;
      found(t.heater, rawName(t.id, t.name), cur === null || cur === undefined ? "–" : `${this._fmt(Number(cur))} °C`, "warm", words("tab_warm"));
    }

    for (const k of ["overview", "rooms"].concat(d.twwp.length ? ["warm"] : [], ["history", "diag"])) {
      out.push({ group: "pages", id: `page-${k}`, label: this._t(`tab_${k}`), sub: "", keywords: words(`tab_${k}`), icon: k, act: "tab", v: k });
    }

    out.push({ group: "pages", id: "hints", label: this._t("hints_t"), sub: "", keywords: words("hints_t"), icon: "bell", act: "hints", searchOnly: true });

    for (const p of this._setPages(d)) {
      out.push({ group: "pages", id: `set-${p.id}`, label: p.label, sub: this._t("settings"), keywords: words("settings", p.id === "warm" ? "tab_warm" : `set_${p.id}`), icon: "settings", act: "settings", v: p.id, searchOnly: true });
    }

    const legionella = [...words("tw_l"), "Legionellen", "Legionella"];
    if (d.twwp.some((t) => this._state(t.ents.twwp_legionella))) {
      out.push({ group: "pages", id: "set-legionella", label: this._t("tw_l"), sub: `${this._t("settings")} › ${this._t("tab_warm")}`, keywords: legionella, icon: "settings", act: "settings", v: "warm", searchOnly: true });
    }

    const action = (id, label, sub, keywords, icon, act, v) => out.push({ group: "actions", id, label, sub, keywords, icon, act, v });
    const boost = this._boostMode(c), boostWords = words("boost", "pal_boost_start");
    if (boost === "timer") {
      if (this._on(c.boost)) action("boost-stop", this._t("pal_boost_stop"), "", words("boost", "pal_boost_stop"), "wind", "boost");
      else for (const m of [15, 30, 60]) action(`boost-${m}`, this._t("pal_boost", String(m)), this._t("boost_after"), boostWords, "wind", "boostmin", String(m));
    } else if (boost === "stage" && usable(c.fan_stage)) {
      const on = this._stageBoostOn(c);
      action(`boost-stage-${on ? "off" : "on"}`, this._t(on ? "pal_boost_stop" : "pal_boost_start"), this._t("boost_d_s"), boostWords, "wind", "boost");
    }
    if (this._ok(c.fan_intensive)) action(`intensive-${this._on(c.fan_intensive) ? "off" : "on"}`, this._t(this._on(c.fan_intensive) ? "pal_int_off" : "pal_int_on"), "", words("intensive"), "wind", "intensive");
    if (usable(c.operating_mode)) {
      const m = this._modeState(c);
      if (!m.locked) for (const o of m.opts) if (o !== m.cur) action(`mode-${o}`, this._t("pal_mode", this._t(o)), "", words("mode", o), "overview", "mode", o);
    }
    if (usable(c.filter_changed)) action("filter", this._t("f_btn"), this._t("filter_device"), words("f_btn", "filter_device"), "filter", "filterchg");
    for (const t of d.twwp) {
      const l = this._twLeg(t), id = l && t.ents[l.run ? "twwp_legionella_cancel" : "twwp_legionella_start"];
      if (!usable(id) || (l.dry && !l.run)) continue; // a dry run refuses the start
      const key = l.run ? "tw_l_pal_cancel" : "tw_l_pal_start";
      action(`legionella-${l.run ? "cancel" : "start"}-${t.id}`, this._t(key), d.twwp.length > 1 ? rawName(t.id, t.name) : this._t("tab_warm"), [...legionella, ...words(key)], "warm", "twleg", id);
    }
    return out;
  }

  set narrow(v) {
    this.toggleAttribute("narrow", !!v);
  }

  // ---- rooms tab --------------------------------------------------------

  _roomInfo(r) {
    const s = this._state(r.climate) || { attributes: {}, state: "unavailable" };
    const a = s.attributes, cur = a.current_temperature, tgt = this._tgt(r.climate, a);
    const down = s.state === "unavailable", none = down || cur == null || tgt == null; // nothing to compare: neither fine nor off
    const dev = none ? 0 : cur - tgt, grey = "var(--secondary-text-color)";
    const heats = this._on(r.ents.ptc_active); // rooms are not heated or cooled individually, only by the PTC element
    const col = none ? grey : Math.abs(dev) <= 0.3 ? GREEN : dev < 0 ? BLUE : CORAL;
    const st = none ? [this._t("st_none"), "mdi:minus-circle-outline", grey] : heats ? [this._t("st_heat"), "mdi:fire", CORAL] : Math.abs(dev) <= 0.3 ? [this._t("st_ok"), "mdi:check", GREEN]
      : dev < 0 ? [this._t("st_cool"), "mdi:arrow-down", BLUE] : [this._t("st_warm"), "mdi:arrow-up", CORAL];
    return { r, s, a, cur, tgt, dev, heats, col, st, down, none, co2: this._num(r.co2), rf: this._num(r.rf),
      ptcA: this._on(r.ents.ptc_active), ptcE: r.ents.ptc_enable };
  }

  // The ring spans the room's settable range.
  _ringScale(a) {
    const lo = a && a.min_temp, hi = a && a.max_temp;
    return lo != null && hi != null && hi > lo ? [lo, hi] : [16, 28];
  }

  _ring(n, i) {
    const R0 = 62, C = 2 * Math.PI * R0, arc = C * 0.75, [lo, hi] = this._ringScale(i.a), f = (v) => Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
    const rot = "rotate(135 75 75)";
    const rad = ((i.tgt == null ? 0 : f(i.tgt)) * 270 + 135) * Math.PI / 180;
    const kx = 75 + R0 * Math.cos(rad), ky = 75 + R0 * Math.sin(rad);
    const mark = i.tgt == null ? "" : `<circle cx="${kx}" cy="${ky}" r="7" fill="var(--card-background-color)" stroke="var(--primary-text-color)" stroke-width="2.5"/>`;
    // The open bottom of the ring is cropped (viewBox height 128); the knob is a larger touch target to drag the target temperature.
    const knob = i.tgt == null || i.down ? "" : `<div class="knob" data-act="noop" data-ring="${n}" role="slider" tabindex="0" aria-label="${this._t("target")}" aria-valuemin="${lo}" aria-valuemax="${hi}" aria-valuenow="${i.tgt}" aria-valuetext="${this._fmt(i.tgt, i.tgt % 1 ? 1 : 0)}°" style="left:${(kx / 150 * 100).toFixed(2)}%;top:${(ky / 128 * 100).toFixed(2)}%"></div>`;
    return `<div class="ring"><svg viewBox="0 0 150 128" aria-hidden="true">
      <circle cx="75" cy="75" r="${R0}" fill="none" stroke="var(--card-background-color)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${arc} ${C}" transform="${rot}"/>
      ${i.cur == null ? "" : `<circle cx="75" cy="75" r="${R0}" fill="none" stroke="${i.col}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${Math.max(0.1, arc * f(i.cur))} ${C}" transform="${rot}"/>`}${mark}</svg>
      <div class="c"><div class="lk" role="button" tabindex="0" data-act="more" data-v="${esc(i.r.climate)}"><b>${i.cur == null ? "–" : this._fmt(i.cur) + "°"}</b><small>${this._t("actual")}</small></div></div>${knob}</div>`;
  }

  _stepper(n, i) {
    return `<div class="stp">${this._btn(`data-act="rstep" data-v="${n}|-1" aria-label="−"`, "round", this._icon("mdi:minus"), i.down)}
      <div class="t"><small>${this._t("target")}</small><b>${i.tgt == null ? "–" : this._fmt(i.tgt, i.tgt % 1 ? 1 : 0) + "°"}</b></div>
      ${this._btn(`data-act="rstep" data-v="${n}|1" aria-label="+"`, "round", this._icon("mdi:plus"), i.down)}</div>`;
  }

  // Each value opens the more-info dialog of its entity (not in the list view, where the whole row opens the details).
  _roomChips(i, link = true) {
    const c = (v) => (v > 1000 ? "r" : v > 800 ? "w" : "g");
    const chip = (cls, id, inner) => (link && id ? `<span class="chip ${cls} lk" role="button" tabindex="0" data-act="more" data-v="${esc(id)}">${inner}</span>` : `<span class="chip ${cls}">${inner}</span>`);
    return `${i.co2 != null ? chip(c(i.co2), i.r.co2, `${this._icon("mdi:molecule-co2")}${Math.round(i.co2)}`) : ""}${i.rf != null ? chip("", i.r.rf, `${this._icon("mdi:water-percent")}${Math.round(i.rf)} %`) : ""}${i.ptcA ? chip("w", i.r.ents.ptc_active, `${this._icon("mdi:radiator")}PTC`) : ""}`;
  }

  // 24 h room temperature with target line, loaded on demand from the recorder history of the climate entity.
  _roomSpark(i) {
    const id = i.r.climate;
    const data = this._hget(`rt|${id}`, async () => {
      const end = new Date(), start = new Date(end.getTime() - 864e5);
      const res = await this._hass.callWS({ type: "history/history_during_period", start_time: start.toISOString(), end_time: end.toISOString(),
        entity_ids: [id], include_start_time_state: true, significant_changes_only: false });
      const pts = [], tg = [];
      for (const p of res[id] || []) {
        const t = p.lu ?? Date.parse(p.last_updated) / 1000, at = p.a || p.attributes || {};
        if (isNaN(t)) continue;
        if (at.current_temperature != null) pts.push([t, Number(at.current_temperature)]);
        if (at.temperature != null) tg.push([t, Number(at.temperature)]);
      }
      return { pts: ProxonFwtBase._down(pts, 120), tg, t0: start.getTime() / 1000, t1: end.getTime() / 1000 };
    });
    if (data === undefined) return this._skel(84);
    if (!data || data.pts.length < 2) return `<div class="note">${this._t("r_noh")}</div>`;
    const W = 300, H = 70, vals = data.pts.map((p) => p[1]).concat(i.tgt == null ? [] : [i.tgt]);
    const lo = Math.min(...vals) - 0.4, hi = Math.max(...vals) + 0.4, y = (v) => H - ((v - lo) / (hi - lo)) * H;
    const x = (t) => ((t - data.t0) / (data.t1 - data.t0)) * W;
    const line = data.pts.map((p) => `${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(" ");
    const last = data.pts[data.pts.length - 1];
    const lang = this._hass.language, sw = W / data.pts.length;
    const hits = data.pts.map((p) => `<rect x="${(x(p[0]) - sw / 2).toFixed(1)}" y="0" width="${sw.toFixed(1)}" height="${H}" fill="transparent" data-tip="${new Date(p[0] * 1000).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" })}|${this._fmt(p[1])} °C"/>`).join("");
    return `<div class="chw"><svg viewBox="0 0 ${W} ${H + 14}" style="width:100%;height:auto" role="img" aria-label="${this._t("r_t24")}">
      ${i.tgt == null ? "" : `<line x1="0" x2="${W}" y1="${y(i.tgt)}" y2="${y(i.tgt)}" stroke="var(--secondary-text-color)" stroke-width="1" stroke-dasharray="4 4" vector-effect="non-scaling-stroke" opacity=".6"/><text x="${W}" y="${Math.max(10, y(i.tgt) - 4)}" text-anchor="end" font-size="10" fill="var(--secondary-text-color)">${this._t("r_set", this._fmt(i.tgt, 0))}</text>`}
      <polyline fill="none" stroke="${i.col}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" points="${line}"/>
      <circle cx="${x(last[0])}" cy="${y(last[1])}" r="3" fill="${i.col}"/>
      <text x="0" y="${H + 12}" font-size="10" fill="var(--secondary-text-color)">${this._t("r_ago")}</text><text x="${W}" y="${H + 12}" text-anchor="end" font-size="10" fill="var(--secondary-text-color)">${this._t("r_now")}</text>${hits}</svg><div class="tip" style="display:none"></div></div>`;
  }

  _roomFacts(n, i) {
    const a = i.a;
    return `<div class="rows">      ${a.min_temp != null ? `<div class="f"><span>${this._t("adjustable")}</span><b>${this._fmt(a.min_temp, 0)}–${this._fmt(a.max_temp, 0)} °C</b></div>` : ""}
      ${i.r.ents.ptc_active ? `<div class="f"><span>${this._t("ptc")}</span><b>${i.ptcA ? this._t("ptc_active") : this._t("ptc_off")}</b></div>` : ""}
      ${i.ptcE ? `<div class="f"><span>${this._t("ptc_enabled")}</span><ha-switch aria-label="${this._t('ptc_enabled')}" data-act="rptc" data-v="${esc(n)}" ${this._on(i.ptcE) ? "checked" : ""} ${this._ok(i.ptcE) ? "" : "disabled"}></ha-switch></div>` : ""}</div>`;
  }

  // Bar from the room temperature over the room's settable range, the handle of the slider is the target.
  _roomBar(n, i) {
    const [lo, hi] = this._ringScale(i.a);
    const f = i.cur == null ? 0 : Math.max(0, Math.min(1, (i.cur - lo) / (hi - lo)));
    return `<input type="range" class="soll" data-room="${n}" data-act="noop" min="${lo}" max="${hi}" step="${i.a.target_temp_step || 1}"${i.tgt == null ? "" : ` value="${i.tgt}"`} aria-label="${this._t("target")} ${i.r.name}" style="--f:${f.toFixed(3)};--c:${i.col}"${i.down || i.tgt == null ? " disabled" : ""}>`;
  }

  _roomCard(n, i) {
    // The whole card opens the details; chips, the room temperature, the steps and the slider keep their own action (the innermost one wins).
    const now = i.cur == null ? "–" : this._fmt(i.cur);
    const enabled = !i.ptcA && i.ptcE && this._on(i.ptcE) ? `<span class="chip">${this._t("ptc_enabled")}</span>` : "";
    return `<div class="rc" data-act="rtoggle" data-v="${n}"><div class="rh" role="button" tabindex="0" aria-haspopup="dialog" data-act="rtoggle" data-v="${n}">
      <span class="ri">${this._icon(this._roomIcon(i.r.name))}</span><b>${i.r.name}</b>
      <span class="st" style="--c:${i.st[2]}">${this._icon(i.st[1])}${i.st[0]}</span></div>
      <div class="rmid"><span class="rnow lk" role="button" tabindex="0" data-act="more" data-v="${esc(i.r.climate)}" aria-label="${this._t("actual")} ${now} °C"><b>${now}</b><small>°C</small></span>${this._stepper(n, i)}</div>
      ${this._roomBar(n, i)}<div class="mp">${this._roomChips(i)}${enabled}</div></div>`;
  }

  // Details open in a dialog (bottom sheet on phones), so the room grid never reflows.
  _roomDialog(all) {
    const id = this._ropen && [...this._ropen][0];
    const hit = id && all.find(([, i]) => i.r.climate === id);
    if (!hit) return "";
    const [n, i] = hit;
    return `<div class="rdlg" data-act="rclose"><div class="rsheet" role="dialog" aria-modal="true" aria-label="${i.r.name}" data-act="noop">
      <div class="grab"></div>
      <div class="dh"><div><h3>${i.r.name}</h3><div class="ds" style="--c:${i.st[2]}">${this._icon(i.st[1])}${i.st[0]}</div></div>
        <button class="x" data-act="rclose" aria-label="${this._t("close")}">${this._icon("mdi:close")}</button></div>
      <div class="dring">${this._ring(n, i)}${this._stepper(n, i)}<div class="mp">${this._roomChips(i)}</div></div>
      <div class="dsec"><h4>${this._t("r_t24")}</h4>${this._roomSpark(i)}</div>
      <div class="dsec"><h4>${this._t("r_details")}</h4>${this._roomFacts(n, i)}</div></div></div>`;
  }

  _roomCmp(rows) {
    return `<div class="rcmp"><div class="cscale"><div></div><div><span>−2 °C</span><span>${this._t("target")}</span><span>+2 °C</span></div><div></div></div>
      ${rows.map(([n, i], k) => {
        const pct = Math.max(-1, Math.min(1, i.dev / 2)) * 50;
        return `<div class="crow ${k === 0 ? "first" : ""}" style="--c:${i.col}" role="button" tabindex="0" aria-haspopup="dialog" data-act="rtoggle" data-v="${n}">
          <div class="n">${this._icon(this._roomIcon(i.r.name))}<span>${i.r.name}</span></div>
          ${i.none ? `<div class="nod">${i.st[0]}</div>` : `<div class="axis"><div class="zero"></div><div class="bar" style="left:${pct < 0 ? 50 + pct : 50}%;width:${Math.abs(pct)}%"></div><div class="dot" style="left:${50 + pct}%"></div></div>`}
          <div class="v"><b>${i.cur == null ? "–" : this._fmt(i.cur) + "°"}</b><small>→ ${i.tgt == null ? "–" : this._fmt(i.tgt, 0) + "°"}</small></div></div>
`;
      }).join("")}</div>`;
  }

  _roomList(rows) {
    return rows.map(([n, i]) => {
      return `<div class="lcard"><div class="rh lrow" role="button" tabindex="0" aria-haspopup="dialog" data-act="rtoggle" data-v="${n}"><span class="ri">${this._icon(this._roomIcon(i.r.name))}</span><b>${i.r.name}</b>
        <span class="t2">${this._roomChips(i, false)}${i.none ? `<span class="lb">${i.st[0]}</span>` : ""}<b style="color:${ink(i.col)}">${i.cur == null ? "–" : this._fmt(i.cur) + "°"}</b><span class="lb">→ ${i.tgt == null ? "–" : this._fmt(i.tgt, 0) + "°"}</span></span></div></div>`;
    }).join("");
  }

  // A new target changes the deviation at once: without this, the card would leave the filter or move under the finger,
  // and the next tap at the same place would set another room. Starts with the first input and ends ROOM_HOLD_MS after
  // the last one or its write, whichever is later.
  _holdRooms(start) {
    if (start && !this._hold && this._shownRooms) this._hold = this._shownRooms;
    if (!this._hold) return;
    clearTimeout(this._holdTimer);
    this._holdTimer = setTimeout(() => {
      if (Object.keys(this._pend || {}).length) return; // the end of the write starts the time again
      this._releaseRooms();
      this._sig = ""; this._update();
    }, ROOM_HOLD_MS);
  }

  _releaseRooms() {
    clearTimeout(this._holdTimer);
    this._hold = null;
  }

  _sec_rooms(d) {
    if (!d.rooms.length) return `<ha-card>${this._header("mdi:home-outline", this._t("rooms"))}<div class="note">${this._t("no_rooms")}</div></ha-card>`;
    this._ropen = this._ropen || new Set();
    const view = ["cards", "cmp", "list"].includes(this._rview) ? this._rview : "cards";
    const filter = ["all", "heat", "ena", "dev", "co2"].includes(this._rfilter) ? this._rfilter : "all";
    const all = d.rooms.map((r, n) => [n, this._roomInfo(r)]);
    const temps = all.filter(([, i]) => i.cur != null), rfs = all.filter(([, i]) => i.rf != null), cos = all.filter(([, i]) => i.co2 != null);
    const avg = temps.length ? temps.reduce((a, [, i]) => a + i.cur, 0) / temps.length : null;
    const top = cos.sort((a, b) => b[1].co2 - a[1].co2)[0];
    const rfv = rfs.map(([, i]) => i.rf), arf = rfv.length ? rfv.reduce((a, v) => a + v, 0) / rfv.length : null;
    const pw = this._opt("ptc_power_entity") ? this._watts(this._opt("ptc_power_entity")) : null;
    const pe = this._opt("ptc_energy_entity") ? this._kwh(this._opt("ptc_energy_entity")) : null;
    // the filters, each with the number of rooms it shows
    const tests = { all: () => true, co2: (i) => i.co2 != null && i.co2 > 800, dev: (i) => Math.abs(i.dev) > 0.3, heat: (i) => i.heats, ena: (i) => i.ptcE && this._on(i.ptcE) };
    const count = (k) => all.filter(([, i]) => tests[k](i)).length;
    const sum = (ic, c, label, val, unit, note = "", id = "", cls = "") => `<div class="rs${cls}${id ? " lk" : ""}" style="--c:${c}" ${id ? `role="button" tabindex="0" data-act="more" data-v="${esc(id)}"` : ""}><small>${label}</small><span class="ic">${this._icon(ic)}</span><b>${val}<span>${unit}</span></b>${note ? `<span class="sub">${note}</span>` : ""}</div>`;
    const summary = `<div class="rsum">${avg === null ? "" : sum("mdi:thermometer", BLUE, this._t("rs_avg"), this._fmt(avg), " °C", temps.length === 1 ? this._t("rs_room") : this._t("rs_rooms", temps.length))}
      ${sum("mdi:fire", CORAL, this._t("rs_heat"), count("heat"), ` ${this._t("rs_active")}`, this._t("ptc_rooms_en", count("ena"), all.filter(([, i]) => i.ptcE).length))}
      ${pw === null ? "" : sum("mdi:radiator", CORAL, this._t("rs_ptcw"), pw >= 1000 ? this._fmt(pw / 1000, 2) : Math.round(pw), pw >= 1000 ? " kW" : " W", "", this._opt("ptc_power_entity"))}
      ${pe === null ? "" : sum("mdi:lightning-bolt", AMBER, this._t("rs_ptce"), this._fmt(pe, pe < 100 ? 2 : 0), " kWh", "", this._opt("ptc_energy_entity"))}
      ${top ? sum("mdi:molecule-co2", AMBER, this._t("rs_co2"), Math.round(top[1].co2), " ppm", top[1].r.name, top[1].r.co2, top[1].co2 > 800 ? " top hi" : " top") : ""}
      ${arf === null ? "" : sum("mdi:water-percent", "var(--primary-color)", this._t("rs_rf"), Math.round(arf), " %", rfv.length > 1 ? this._t("rs_range", Math.round(Math.min(...rfv)), Math.round(Math.max(...rfv))) : "")}</div>`;
    let rows = all.filter(([, i]) => tests[filter](i));
    if (filter === "dev") rows = rows.sort((a, b) => Math.abs(b[1].dev) - Math.abs(a[1].dev));
    const key = `${view}|${filter}`;
    if (this._hold && this._hold.key !== key) this._releaseRooms(); // chosen anew
    if (this._hold) rows = this._hold.ids.map((id) => all.find(([, i]) => i.r.climate === id)).filter(Boolean);
    this._shownRooms = { key, ids: rows.map(([, i]) => i.r.climate) };
    const seg = [["cards", "mdi:view-grid-outline"], ["cmp", "mdi:chart-bar"], ["list", "mdi:format-list-bulleted"]]
      .map(([k, ic]) => `<button class="${k === view ? "a" : ""}" data-act="rview" data-v="${k}" aria-pressed="${k === view}">${this._icon(ic)}<span class="rl">${this._t(`rv_${k}`)}</span></button>`).join("");
    const chips = Object.keys(tests)
      .map((k) => `<button class="fchip ${k === filter ? "a" : ""}" data-act="rfilter" data-v="${k}" aria-pressed="${k === filter}">${this._t(`rf_${k}`)} <span class="n">${count(k)}</span></button>`).join("");
    const body = !rows.length ? `<div class="note" style="text-align:center;padding:18px">${this._t("rs_none")}</div>`
      : view === "cards" ? `<div class="rgrid">${rows.map(([n, i]) => this._roomCard(n, i)).join("")}</div>`
      : view === "cmp" ? this._roomCmp(rows) : this._roomList(rows);
    const legend = view === "cards" ? `<span>${this._t("r_legend")}</span>`
      : `<span style="color:${ink(BLUE)}">${this._icon("mdi:arrow-down")}${this._t("legend_cool")}</span><span style="color:${ink(GREEN)}">${this._icon("mdi:check")}${this._t("legend_ok")}</span><span style="color:${ink(CORAL)}">${this._icon("mdi:arrow-up")}${this._t("legend_warm")}</span><span>${this._icon("mdi:gesture-tap")}${this._t("r_tapnote")}</span>`;
    return `<div class="rooms">${summary}<div class="rbar"><div class="rfil">${chips}</div><div class="rseg" role="group">${seg}</div></div>
      ${body}<div class="rlegend">${legend}</div>${this._roomDialog(all)}</div>`;
  }

  // The tab a hint belongs to: a dot marks it, the bell counts.
  _badgeTab(insight) {
    return insight.tab || "overview";
  }

  // One row: menu (narrow), logo and name with the state, the tabs, the bell, search and settings. On phones the tabs are fixed at the bottom.
  _head(d, tab, hasTw) {
    const bad = d ? this._insights(d).filter((i) => i.lvl === "r" || i.lvl === "w") : [];
    const warn = (k) => bad.some((i) => this._badgeTab(i) === k);
    const settings = tab === "settings"; // no tab is selected then: the first one keeps the tab list reachable
    const tabs = ["overview", "rooms"].concat(hasTw ? ["warm"] : [], ["history", "diag"])
      .map((k) => `<button class="tabbtn ${k === tab ? "a" : ""}" role="tab" aria-selected="${k === tab}" tabindex="${k === tab || (settings && k === "overview") ? 0 : -1}" data-act="tab" data-v="${k}">${lineIcon(k)}${this._t(`tab_${k}`)}${warn(k) ? `<span class="tdot" role="img" aria-label="${this._t("hint_here")}"></span>` : ""}</button>`).join("");
    const act = (name, icon, label, title) => `<button class="hbtn${name === "settings" && settings ? " a" : ""}"${name === "settings" && settings ? ' aria-current="page"' : ""} data-act="${name}"${name === "palopen" ? ' aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K"' : ""} aria-label="${label}" title="${title}">${lineIcon(icon)}</button>`;
    // five labelled tabs need about 940 px next to the name, more with large text; below that they get a row of their own
    const two = this.clientWidth > 0 && this.clientWidth < (this._look?.size === "large" ? 980 : 940);
    return `<header class="bar-top${two ? " two" : ""}">
      <button class="hbtn menu" data-act="menu" aria-label="Menu">${lineIcon("menu")}</button>
      <div class="brand"><span class="logo"><img src="/proxon_modbus/icon.png" alt="" width="30" height="30"></span><div class="bn"><h1>Proxon FWT</h1>${this._headState(d)}</div></div>
      <nav class="tabs" role="tablist">${tabs}</nav>
      <div class="hacts">${d ? this._hintsBell(d) : ""}${act("palopen", "search", this._t("search"), this._t("search_key"))}${act("settings", "settings", this._t("settings"), this._t("settings"))}</div>
    </header>`;
  }

  _render() {
    const d = this._d;
    const hasTw = !!(d && d.twwp && d.twwp.length);
    const tab = ["overview", "rooms", "history", "diag", "settings"].concat(hasTw ? ["warm"] : []).includes(this._tab) ? this._tab : "overview";
    if (tab !== "rooms") { this._releaseRooms(); this._shownRooms = null; }
    const head = this._head(d, tab, hasTw);
    let body;
    if (!d) {
      body = `<ha-card><div class="empty">${this._t("none")}</div></ha-card>`;
    } else if (tab === "settings") {
      body = this._settingsView(d);
    } else if (tab === "overview") {
      // one grid, so that phones can put the controls first (CSS order)
      const area = (cls, html) => (html ? `<div class="${cls}">${html}</div>` : "");
      body = `<div class="stack">${this._sec_alerts(d)}
        <div class="ovx">${this._sec_tiles(d)}${area("ov-schema", this._schemaFull ? "" : this._sec_schema(d))}${area("ov-air", this._sec_airphone(d))}${area("ov-op", this._sec_operation(d))}</div></div>${this._schemaFull ? this._schemaDialog(d) : ""}`;
    } else if (tab === "rooms") {
      body = `<div class="stack">${this._sec_rooms(d)}</div>`;
    } else if (tab === "warm") {
      body = this._twTab(d);
    } else if (tab === "history") {
      body = `<div class="stack"><div class="hsurf">${this._sec_history(d)}${this._sec_runtime(d)}${this._sec_energy(d)}${this._sec_ptc(d)}</div></div>`;
    } else {
      body = `<div class="stack dstack">${this._diagTab(d)}</div>`;
    }
    this._paint(`${this._styleTag()}<div class="panel"><div class="palhost">${this._palView()}</div>${head}${body}</div>`);
  }
}

mixin(ProxonFwtPanel, PanelOverviewMethods);
mixin(ProxonFwtPanel, SettingsMethods);

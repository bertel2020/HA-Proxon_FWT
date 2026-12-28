import { ROOM_ICONS, SETTINGS_TTL, BAD, PREHEAT_MIN_RISE, PREHEAT_RISE_FACTOR, DEFROST_MAX_FRESH, esc } from "./constants.js";
import { TEXT } from "./text.js";
import { CSS as CARD_CSS, sharedSheet } from "./styles.js";

// CSS.escape of the browser (the name CSS is the stylesheet text in this project); without it, text is used as it is.
const cssEscape = (v) => (typeof globalThis.CSS !== "undefined" && globalThis.CSS.escape ? globalThis.CSS.escape(v) : v);
import { patchDom } from "./morph.js";

export class ProxonFwtBase extends HTMLElement {
  // Overridden by the side panel; the shared code shows panel-only parts based on it.
  get _isPanel() {
    return false;
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._view = "tiles";
    this._room = 0;
    this._sig = "";
    this._config = {};
    this._boost = ProxonFwtBase._loadBoost(); // stage boost: the card and the panel share it
    this.shadowRoot.addEventListener("pointerdown", (ev) => {
      this._pd = ev.composedPath()[0];
      this._pressed(ev);
      if (this._isSlider(this._pd)) { if (!this._pd.disabled && ev.button === 0) this._slideStart(this._pd); return; }
      const knob = this._pd.closest && this._pd.closest(".knob");
      if (knob && this._d && ev.button === 0) {
        this._drag = { el: knob, n: Number(knob.dataset.ring) };
        if (knob.setPointerCapture) knob.setPointerCapture(ev.pointerId);
        ev.preventDefault();
        return;
      }
      // Phone bottom sheet: drag the handle / header down to dismiss it.
      const sheet = this._pd.closest && this._pd.closest(".rsheet");
      if (sheet && this._pd.closest(".grab, .dh") && !this._pd.closest("button") && window.matchMedia && window.matchMedia("(max-width: 640px)").matches) {
        this._sheetDrag = { el: sheet, y0: ev.clientY, dy: 0, t0: ev.timeStamp, id: ev.pointerId };
        if (sheet.setPointerCapture) { try { sheet.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ } }
        sheet.style.transition = "none";
      }
    });
    this.shadowRoot.addEventListener("pointermove", (ev) => {
      if (this._drag) this._dragRing(ev);
      const sd = this._sheetDrag;
      if (sd && ev.pointerId === sd.id) { sd.dy = Math.max(0, ev.clientY - sd.y0); sd.el.style.transform = `translateY(${sd.dy}px)`; }
    });
    for (const t of ["pointerup", "pointercancel"]) this.shadowRoot.addEventListener(t, (ev) => {
      this._drag = null;
      if (this._slide) {
        // cancel: the browser took the gesture over to scroll; up: "change" still follows, so release a moment later
        if (t === "pointercancel") this._slideCancel();
        else this._slideTimer = setTimeout(() => this._slideRelease(), 50);
      }
      const sd = this._sheetDrag;
      if (!sd || ev.pointerId !== sd.id) return;
      this._sheetDrag = null;
      const fast = sd.dy / Math.max(1, ev.timeStamp - sd.t0) > 0.5; // px/ms
      sd.el.style.transition = "transform .18s ease-out";
      if (t === "pointerup" && (sd.dy > 100 || (fast && sd.dy > 30))) {
        sd.el.style.transform = "translateY(100%)";
        const act = sd.el.closest && sd.el.closest(".sdlg") ? "schemaclose" : sd.el.classList.contains("nbox") ? "hintsclose" : "rclose";
        setTimeout(() => this._click({ composedPath: () => [{ dataset: { act } }] }), 160);
      } else sd.el.style.transform = "";
    });
    this.shadowRoot.addEventListener("click", (ev) => { if (!this._swapped(ev)) this._click(ev); });
    // Target slider of the room cards.
    this.shadowRoot.addEventListener("input", (ev) => { if (this._isSlider(ev.target)) this._slideInput(ev.target); });
    this.shadowRoot.addEventListener("change", (ev) => { if (this._isSlider(ev.target)) this._slideChange(ev.target); });
    this.shadowRoot.addEventListener("keydown", (ev) => {
      // a held Enter clicks again and again: it must not cancel the legionella run it has started
      if (ev.key === "Enter" && ev.repeat && ev.target?.closest?.('[data-act="twleg"]')) { ev.preventDefault(); return; }
      const sheet = ev.key === "Tab" && this.shadowRoot.querySelector(".rsheet");
      if (sheet) { // an open dialog keeps the focus inside: Tab from the last control goes to the first, Shift+Tab the other way
        const items = [...sheet.querySelectorAll('button, [role="button"], input, select, textarea, ha-switch, [tabindex]:not([tabindex="-1"])')].filter((e) => !e.disabled && !e.hasAttribute("disabled"));
        const active = this.shadowRoot.activeElement;
        if (items.length && (!sheet.contains(active) || (ev.shiftKey && active === items[0]) || (!ev.shiftKey && active === items[items.length - 1]))) {
          ev.preventDefault();
          (ev.shiftKey ? items[items.length - 1] : items[0]).focus();
          return;
        }
      }
      // Tabs (card and panel): arrow keys, Home and End move to the next tab and open it, the focus follows.
      const tab = ev.target && ev.target.closest && ev.target.closest('[role="tab"]');
      const step = tab && { ArrowRight: 1, ArrowLeft: -1, Home: "first", End: "last" }[ev.key];
      if (step) {
        const all = [...tab.closest('[role="tablist"]').querySelectorAll('[role="tab"]')];
        const i = all.indexOf(tab), next = step === "first" ? all[0] : step === "last" ? all[all.length - 1] : all[(i + step + all.length) % all.length];
        ev.preventDefault();
        const v = next.dataset.v, act = next.dataset.act;
        next.click();
        const now = this.shadowRoot.querySelector(`[role="tab"][data-act="${act}"][data-v="${v}"]`);
        if (now) now.focus();
        return;
      }
      const knob = ev.target && ev.target.closest && ev.target.closest(".knob");
      const dir = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[ev.key];
      if (knob && dir && this._d) { ev.preventDefault(); this._bump(this._d.rooms[Number(knob.dataset.ring)].climate, dir); return; }
      if ((ev.key === "Enter" || ev.key === " ") && ev.target && ev.target.getAttribute && ev.target.getAttribute("role") === "button") {
        ev.preventDefault();
        this._click(ev);
      }
    });
  }

  set hass(hass) {
    this._hass = hass;
    // The history tab redraws every chart: live values from the unit (power, every few seconds) need not do that more than every 3 s.
    if (this._showsHistory() && this._lastDraw && Date.now() - this._lastDraw < 3000) {
      if (!this._drawTimer) this._drawTimer = setTimeout(() => { this._drawTimer = null; this._update(); }, 3000 - (Date.now() - this._lastDraw));
      return;
    }
    this._update();
  }

  // Whether the charts of the history are on screen (panel tab, card tab or a stacked card with the history section).
  _showsHistory() {
    if (this._isPanel) return this._tab === "history";
    const c = this._config || {};
    if (c.layout === "tabs") return this._curTab === "history";
    return Array.isArray(c.sections) && c.sections.some((s) => s === "history" || s === "runtime" || s === "energy");
  }

  connectedCallback() {
    if (typeof ResizeObserver === "undefined" || this._ro) return;
    this._ro = new ResizeObserver(() => {
      const b = Math.round(this.clientWidth / 40);
      if (b !== this._wb) { this._wb = b; this._update(); }
    });
    this._ro.observe(this);
    if (typeof document !== "undefined") {
      this._esc = (ev) => {
        // a key from a dialog of Home Assistant above the panel is not meant for the panel's own dialog
        const act = ev.key !== "Escape" || (this._onScreen && !this._onScreen(ev)) ? null : this._hintsOpen ? "hintsclose" : this._schemaFull ? "schemaclose" : this._ropen && this._ropen.size ? "rclose" : null;
        if (act) this._click({ composedPath: () => [{ dataset: { act } }] });
      };
      document.addEventListener("keydown", this._esc);
    }
  }

  disconnectedCallback() {
    if (this._ro) { this._ro.disconnect(); this._ro = null; }
    if (this._drawTimer) { clearTimeout(this._drawTimer); this._drawTimer = null; }
    this._slide = this._drag = null;
    clearTimeout(this._slideTimer);
    if (this._esc && typeof document !== "undefined") { document.removeEventListener("keydown", this._esc); this._esc = null; }
  }

  // ---- entity discovery -------------------------------------------------

  // Discovery walks the whole entity and device registry; HA hands out new registry objects only when
  // something changed, so the result is reused until then (never while a needed state is still missing).
  _discover() {
    const h = this._hass, k = this._dk;
    if (k && k.r !== undefined && k.e === h.entities && k.d === h.devices && k.c === this._config && k.s === this._settings) return k.r;
    this._dmiss = false;
    const r = this._discoverNow();
    this._dk = { e: h.entities, d: h.devices, c: this._config, s: this._settings, r: this._dmiss ? undefined : r };
    return r;
  }

  _discoverNow() {
    const h = this._hass;
    const entities = Object.values(h.entities || {}).filter((e) => e.platform === "proxon_modbus");
    let centralId = this._config.device_id;
    if (!centralId) {
      const mode = entities.find((e) => e.entity_id.startsWith("select.") && e.translation_key === "operating_mode");
      centralId = mode && mode.device_id;
    }
    if (!centralId) return null;
    const central = {};
    for (const e of entities) {
      if (e.device_id === centralId && e.translation_key) central[e.translation_key] = e.entity_id;
    }
    if (!Object.keys(central).length) return null; // a device_id that is not a unit of the integration: "not found", not an empty unit
    const roomIds = new Set(
      Object.values(h.devices || {}).filter((d) => d.via_device_id === centralId).map((d) => d.id)
    );
    const rooms = [];
    for (const [id, dev] of Object.entries(h.devices || {})) {
      if (!roomIds.has(id)) continue;
      const room = { name: esc(dev.name_by_user || dev.name), ents: {} };
      // room number from the device identifier "<entry>_room_<n>": the configured order, not the registry's
      for (const ident of dev.identifiers || []) {
        const m = ident && ident[0] === "proxon_modbus" && /_room_(\d+)$/.exec(String(ident[1]));
        if (m) room.idx = Number(m[1]);
      }
      for (const e of entities) {
        if (e.device_id !== id) continue;
        if (e.entity_id.startsWith("climate.")) room.climate = e.entity_id;
        else if (e.translation_key) room.ents[e.translation_key] = e.entity_id;
        else {
          if (!h.states[e.entity_id]) this._dmiss = true;
          const dc = (h.states[e.entity_id] || { attributes: {} }).attributes.device_class;
          if (dc === "carbon_dioxide" || dc === "co2") room.co2 = e.entity_id;
          if (dc === "humidity") room.rf = e.entity_id;
        }
      }
      // own sensors chosen per room in the integration options win over the unit's inputs
      const own = ((this._settings && this._settings.room_sensors) || []).filter((x) => x.device_id === id);
      // (ownCo2 / ownRf: the settings page names what was chosen)
      for (const x of own) { if (x.co2) room.co2 = room.ownCo2 = x.co2; if (x.rf) room.rf = room.ownRf = x.rf; }
      if (room.climate) rooms.push(room);
    }
    if (rooms.length && rooms.every((r) => r.idx !== undefined)) rooms.sort((a, b) => a.idx - b.idx);
    // Hot water heat pumps (TWWP): devices below the central one whose identifier is "<entry>_twwp_<subentry>".
    const twwp = [];
    for (const [id, dev] of Object.entries(h.devices || {})) {
      if (dev.via_device_id !== centralId) continue;
      const own = (dev.identifiers || []).some((ident) => ident && ident[0] === "proxon_modbus" && /_twwp_[^_]+$/.test(String(ident[1])));
      if (!own) continue;
      const t = { id, name: esc(dev.name_by_user || dev.name), ents: {} };
      for (const e of entities) {
        if (e.device_id !== id) continue;
        if (e.entity_id.startsWith("water_heater.")) t.heater = e.entity_id;
        else if (e.translation_key) t.ents[e.translation_key] = e.entity_id;
      }
      if (t.heater) twwp.push(t);
    }
    return { central, rooms, twwp };
  }

  // Further view state that must redraw (overridden by the side panel).
  _uiSig() {
    return "";
  }

  _update() {
    const h = this._hass;
    if (!h) return;
    const d = this._discover();
    this._d = d;
    const centralId = d && this._config.device_id ? this._config.device_id : d && d.central && Object.keys(d.central).length ? (h.entities[d.central.operating_mode] || {}).device_id : null;
    if (d && centralId && (this._settingsFor !== centralId || (!this._settingsBusy && Date.now() - (this._settingsAt || 0) > SETTINGS_TTL))) this._loadSettings(centralId);
    const ids = d
      ? [...Object.values(d.central), ...(d.allRooms || d.rooms).flatMap((r) => [r.climate, r.co2, r.rf, ...Object.values(r.ents)]),
        ...d.twwp.flatMap((t) => this._twIds(t)), this._opt("power_entity"), this._opt("outdoor_entity"), this._opt("ptc_power_entity"), this._opt("ptc_energy_entity")]
      : [];
    const sig = ids.filter(Boolean).map((i) => {
      const s = h.states[i];
      return s ? `${s.state}|${s.attributes.temperature}|${s.attributes.current_temperature}|${s.attributes.preferred_stage}|${s.attributes.last_restore}|${s.attributes.until}|${s.attributes.last_run}` : "-";
    }).join(",") + `|${this._view}|${this._room}|${h.language}|${this._flip()}|${this._hver || 0}|${this._histRange || "24h"}|${this._hcmp ? 1 : 0}|${this._metric || ""}|${this._twMetric || ""}|${this._twHystOpen ? 1 : 0}|${this._twRefs === false ? 0 : 1}|${this._tab || ""}|${this._rview || ""}|${this._rfilter || ""}|${[...(this._ropen || [])].join("+")}|${this._boost ? 1 : 0}|${this._wb || 0}|${this._settingsStamp || 0}|${Object.keys(this._dismissed || {}).join("+")}|${this._uiSig()}`;
    if (sig === this._sig || this._slide) return; // no redraw under a dragged slider, it is made up for on release
    this._sig = sig;
    this._lastDraw = Date.now();
    const keep = this._keepUi();
    this._cms = [];
    this._render();
    this._bindChart();
    this._bindTips();
    this._restoreUi(keep);
  }

  // Replace the shadow DOM's content, touching only the nodes that changed.
  _paint(html) {
    patchDom(this.shadowRoot, html);
  }

  _styleTag() {
    const sh = sharedSheet(), root = this.shadowRoot;
    if (sh && "adoptedStyleSheets" in root) {
      if (!this._adopted) { root.adoptedStyleSheets = [sh]; this._adopted = true; }
      return "";
    }
    return `<style>${CARD_CSS}</style>`;
  }

  // A full re-render replaces the DOM: keep the dialog's scroll position and the focused control,
  // and move focus into the dialog when it opens / back to the room card when it closes.
  _keepUi() {
    const root = this.shadowRoot, sheet = root.querySelector && root.querySelector(".rsheet"), a = root.activeElement;
    const k = { top: sheet ? sheet.scrollTop : 0, act: a && a.dataset ? a.dataset.act : null, v: a && a.dataset ? a.dataset.v : null, room: this._isSlider(a) ? a.dataset.room : null, inDlg: !!(a && a.closest && a.closest(".rsheet")) };
    if (k.act === "twleg") { k.device = this._deviceOf(k.v); k.v = null; } // Start becomes Cancel: the focus stays with the same heat pump
    k.nth = k.act ? this._sameAct(k, sheet).indexOf(a) : 0; // several controls can lead to the same place
    return k;
  }

  // All controls with the action and value of the focused one, within its dialog if it is in one.
  _sameAct(k, sheet) {
    const sel = `[data-act="${k.act}"]${k.v != null ? `[data-v="${cssEscape(String(k.v))}"]` : ""}`;
    const all = [...(k.inDlg && sheet ? sheet : this.shadowRoot).querySelectorAll(sel)];
    return k.act === "twleg" ? all.filter((e) => this._deviceOf(e.dataset.v) === k.device) : all;
  }

  _deviceOf(id) {
    return this._hass?.entities?.[id]?.device_id;
  }

  _restoreUi(k) {
    const root = this.shadowRoot;
    if (!root.querySelector) return;
    const sheet = root.querySelector(".rsheet"), want = this._focusReq;
    this._focusReq = null;
    if (sheet) sheet.scrollTop = k.top;
    let el = null;
    if (want === "open" && sheet) el = sheet.querySelector(".x");
    else if (want && want.startsWith("sel:")) el = root.querySelector(want.slice(4));
    else if (want === "schema") el = root.querySelector(`[data-act="schema"]`);
    else if (want && want.startsWith("close:")) el = root.querySelector(`.rh[data-act="rtoggle"][data-v="${cssEscape(want.slice(6))}"], .crow[data-v="${cssEscape(want.slice(6))}"], .tile[data-act="rtoggle"][data-v="${cssEscape(want.slice(6))}"], .rw[data-act="rtoggle"][data-v="${cssEscape(want.slice(6))}"]`);
    else if (k.room != null) {
      // cards are patched by position: after a re-sort the focused node may belong to another room
      el = root.querySelector(`.soll[data-room="${cssEscape(String(k.room))}"]`);
      const a = root.activeElement;
      if (!el && this._isSlider(a)) a.blur(); // its room left the filter
    }
    else if (k.act && k.act !== "rclose" && k.act !== "noop") {
      const same = this._sameAct(k, sheet);
      el = same[Math.max(0, Math.min(k.nth, same.length - 1))];
      const a = root.activeElement;
      if (!el && k.act === "twleg" && a?.dataset?.act === "twleg") a.blur(); // patched by position: now the button of another heat pump
    }
    if (el && el.focus) el.focus({ preventScroll: true });
  }

  _days(n) {
    return n === 1 ? this._t("d_one") : this._t("d_n", String(n));
  }

  // Device filter: age in days (since the last change), message and forced-shutdown countdown.
  _filterInfo(c) {
    const iv = Number(this._opt("filter_interval", 180)) || 180;
    const age = this._num(c.filter_age_days), left = this._num(c.filter_shutdown_days);
    return { iv, age, left, due: this._on(c.filter_device), known: age !== null };
  }

  _recirc() {
    return !!this._opt("recirc_filter", false);
  }

  _flip() {
    return this._opt("outdoor_side", "left") === "right";
  }

  // Effective option: card/panel config wins, then the integration's options
  // (loaded once over websocket), then the default.
  _opt(key, def) {
    const v = this._config[key];
    if (v !== undefined && v !== null && v !== "") return v;
    const o = this._settings && this._settings[key];
    return o !== undefined && o !== null && o !== "" ? o : def;
  }

  async _loadSettings(centralId) {
    if (this._settingsFor !== centralId) { this._settings = undefined; this._settingsFor = centralId; }
    this._settingsBusy = true;
    this._settingsAt = Date.now();
    let next;
    try {
      const all = await this._hass.callWS({ type: "proxon_modbus/settings" });
      next = all.find((e) => e.device_id === centralId) || (all.length === 1 ? all[0] : {});
    } catch (err) {
      next = this._settings || {};
    }
    if (this._settingsFor !== centralId) return; // the unit changed while the request was running
    this._settingsBusy = false;
    // Only re-render (and invalidate dependent history) when the options actually changed.
    if (JSON.stringify(next) !== JSON.stringify(this._settings)) {
      this._settings = next;
      this._settingsStamp = Date.now();
    }
    if (!this._dismissedLoaded) this._loadDismissed();
    this._update();
  }

  // ---- helpers ----------------------------------------------------------

  _t(key, ...args) {
    const lang = ((this._hass && this._hass.language) || "en").split("-")[0];
    const txt = (TEXT[lang] || TEXT.en)[key] ?? TEXT.en[key] ?? esc(key); // unknown keys are raw entity states or options
    return args.length ? txt.replace(/\{(\d)\}/g, (m, i) => (args[i] !== undefined ? args[i] : m)) : txt;
  }

  _state(id) {
    return id ? this._hass.states[id] : undefined;
  }

  _ok(id) {
    const s = this._state(id);
    return !!s && !BAD.includes(s.state);
  }

  _num(id) {
    return this._ok(id) && !isNaN(Number(this._state(id).state)) ? Number(this._state(id).state) : null;
  }

  // Value of a power / energy entity in W / kWh, whatever unit it reports.
  _wscale(id) {
    const u = String(((this._state(id) || { attributes: {} }).attributes.unit_of_measurement) || "W").trim();
    return u === "kW" ? 1e3 : u === "MW" ? 1e6 : 1;
  }

  _kscale(id) {
    const u = String(((this._state(id) || { attributes: {} }).attributes.unit_of_measurement) || "kWh").trim();
    return u === "Wh" ? 1e-3 : u === "MWh" ? 1e3 : 1;
  }

  _watts(id) {
    const v = this._num(id);
    return v === null ? null : v * this._wscale(id);
  }

  _kwh(id) {
    const v = this._num(id);
    return v === null ? null : v * this._kscale(id);
  }

  // The optional PTC sensors of the options (all PTC elements together).
  _ptcP() {
    return this._opt("ptc_power_entity") || null;
  }

  _ptcE() {
    return this._opt("ptc_energy_entity") || null;
  }

  // [rooms whose PTC element runs, rooms with a PTC element, rooms with it enabled]
  _ptcRooms(d) {
    const rs = (d.allRooms || d.rooms).filter((r) => r.ents && r.ents.ptc_active);
    return [rs.filter((r) => this._on(r.ents.ptc_active)).length, rs.length, rs.filter((r) => r.ents.ptc_enable && this._on(r.ents.ptc_enable)).length];
  }

  // Wraps a value so that a click opens the more-info dialog of its entity (tag "g" inside an SVG).
  _lk(id, inner, tag = "span") {
    return id ? `<${tag} class="lk" role="button" tabindex="0" data-act="more" data-v="${esc(id)}">${inner}</${tag}>` : inner;
  }

  _on(id) {
    const s = this._state(id);
    return !!s && s.state === "on";
  }

  _fmt(v, digits = 1) {
    if (v === null || v === undefined) return "–";
    const lang = (this._hass && this._hass.language) || "en";
    return v.toLocaleString(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  _temp(id, digits = 1) {
    const v = this._num(id);
    return v === null ? null : `${this._fmt(v, digits)}°`;
  }

  _icon(name, extra = "") {
    return `<ha-icon ${extra} icon="${name}"></ha-icon>`;
  }

  _btn(attrs, cls, inner, disabled = false, style = "") {
    return `<button class="${cls}" ${attrs} ${style ? `style="${style}"` : ""} ${disabled ? "disabled" : ""}>${inner}</button>`;
  }

  _header(icon, title, right = "") {
    return `<div class="h">${this._icon(icon)}${title}<span class="r">${right}</span></div>`;
  }

  _roomIcon(name) {
    const hit = ROOM_ICONS.find(([re]) => re.test(name));
    return hit ? hit[1] : "mdi:door";
  }

  _outdoorId() {
    return this._opt("outdoor_entity") || this._d.central.temp_outside;
  }

  _powerId() {
    return this._opt("power_entity") || this._d.central.power_consumption;
  }

  // The power entity may report kW or MW; everything in the panel works in W.
  _pscale() {
    const u = String(((this._state(this._powerId()) || { attributes: {} }).attributes.unit_of_measurement) || "W").trim();
    return u === "kW" ? 1e3 : u === "MW" ? 1e6 : 1;
  }

  // The optional energy meter of the options; its statistics replace the estimate from the power.
  _energyId() {
    return this._opt("energy_entity") || null;
  }

  // Factor from the meter's unit to kWh.
  _escale() {
    const u = String(((this._state(this._energyId()) || { attributes: {} }).attributes.unit_of_measurement) || "kWh").trim();
    return u === "Wh" ? 1e-3 : u === "MWh" ? 1e3 : 1;
  }

  _pnum() {
    const v = this._num(this._powerId());
    return v === null ? null : v * this._pscale();
  }

  // The preheater is the heat pump's (solenoid valve, not readable): it shows as the rise after the preheater vs. fresh air.
  // Measured over 24 h the rise is bimodal (about +1 K off, about +15 K on), so 5 K separates the two safely.
  static _validBoost(b) {
    return !!b && ["off", "stage_1", "stage_2", "stage_3", "stage_4"].includes(b.stage);
  }

  static _loadBoost() {
    try { const b = JSON.parse(localStorage.getItem("proxon_fwt_boost") || "null"); return ProxonFwtBase._validBoost(b) ? b : null; } catch (e) { return null; }
  }

  _preheatRise() {
    const c = this._d.central;
    const f = this._num(c.temp_fresh_air), p = this._num(c.temp_post_preheat);
    return f === null || p === null ? null : Math.round((p - f) * 10) / 10 || 0; // "|| 0" avoids a printed "-0"
  }

  _preheatOn() {
    const r = this._preheatRise();
    return r !== null && r >= PREHEAT_MIN_RISE;
  }

  // What the "bypass active" flag means right now: null (closed), "defrost", "summer" or "active" (cannot be told).
  // The defrost valve is not readable and opens the bypass too, so it is derived: bypass open + heat pump heating + cold fresh air.
  // Cooling is never defrosting. Without a heat pump signal or a fresh air temperature the flag stays neutral instead of guessing.
  _bypassKind() {
    const c = this._d.central;
    if (!this._on(c.bypass_active)) return null;
    if (this._on(c.heat_pump_cooling)) return "summer";
    const rpm = this._num(c.compressor_speed);
    const heats = rpm !== null ? rpm > 0 : c.heat_pump_heating && this._ok(c.heat_pump_heating) ? this._on(c.heat_pump_heating) : null;
    const f = this._num(c.temp_fresh_air) ?? this._num(this._outdoorId());
    if (heats === null || f === null) return "active";
    return heats && f < DEFROST_MAX_FRESH ? "defrost" : "summer";
  }

  // Text key for the bypass state (header and chip).
  _bpKey() {
    const k = this._bypassKind();
    return k === "defrost" ? "defrost" : k === "active" ? "bypass_active_t" : k === "summer" ? "bypass_open" : "bypass_closed";
  }

  _efficiency() {
    // Exhaust side after the exchanger (before the evaporator): not influenced by the heat pump.
    const c = this._d.central;
    if (this._on(c.bypass_active)) return null; // summer bypass: the exchanger is bypassed, the value would be meaningless
    if (c.heat_recovery && this._state(c.heat_recovery)) { // the integration's own sensor (same formula, long-term statistics)
      const v = this._num(c.heat_recovery);
      return v === null ? null : Math.round(v);
    }
    const f0 = this._num(c.temp_fresh_air), e = this._num(c.temp_extract_air), x = this._num(c.temp_pre_evaporator);
    if (f0 === null || e === null || x === null) return null;
    const f = this._preheatOn() ? f0 + PREHEAT_RISE_FACTOR * this._preheatRise() : f0; // same inlet correction as the sensor (logic.py)
    if (Math.abs(e - f) < 3) return null;
    return Math.max(0, Math.min(100, Math.round(((e - x) / (e - f)) * 100)));
  }

}

import { LEGIONELLA_PAUSE_MS, UI_ACTS } from "./constants.js";

export class InteractionMethods {
  // ---- interaction ------------------------------------------------------

  // Nodes are patched in place: between press and release a redraw can turn the pressed button into another one
  // (a list that re-sorts, a search entry that vanishes). What the element stood for is kept on the press ...
  _pressed(ev) {
    const el = ev.composedPath().find((n) => n.dataset && n.dataset.act);
    this._press = el ? { el, was: JSON.stringify({ ...el.dataset }) } : null;
  }

  // ... and a click on it is dropped if it stands for something else now. Keys and click() have no press before them (detail 0).
  _swapped(ev) {
    const p = this._press;
    if (!(ev.detail > 0) || !p) return false;
    const el = ev.composedPath().find((n) => n.dataset && n.dataset.act);
    if (el !== p.el || JSON.stringify({ ...el.dataset }) === p.was) return false;
    this._sig = ""; this._update(); // a switch flips itself on click: show the real state again
    return true;
  }

  // Target temperature: a not yet written step wins over the value the unit last reported.
  _tgt(id, a) {
    const p = this._pend && this._pend[id];
    return p ? p.t : a.temperature;
  }

  // Steps of the +/- buttons add up on a pending target and are written once, shortly after the last click.
  _bump(id, dir) {
    const a = (this._state(id) || {}).attributes || {}, step = a.target_temp_step || 1;
    const e = (this._pend || {})[id] || {};
    this._setTgt(id, (e.t ?? a.temperature ?? a.current_temperature ?? 21) + dir * step);
  }

  // Sets a pending target (clamped to the room's range) and writes it once, shortly after the last change.
  _setTgt(id, value) {
    const a = (this._state(id) || {}).attributes || {};
    const pend = (this._pend = this._pend || {}), e = pend[id] || {};
    const t = Math.min(a.max_temp ?? 30, Math.max(a.min_temp ?? 18, value));
    this._holdRooms(true); // also at the end of the range, where nothing changes: the taps go on
    if (e.t === t) return;
    clearTimeout(e.timer);
    const fire = () => {
      if (this._wbusy) { pend[id].timer = setTimeout(fire, 200); return; }
      this._write(() => this._hass.callService("climate", "set_temperature", { entity_id: id, temperature: t }))
        .finally(() => { if (pend[id] && pend[id].t === t) delete pend[id]; this._holdRooms(false); this._sig = ""; this._update(); });
    };
    pend[id] = { t, timer: setTimeout(fire, 500) };
    this._sig = ""; this._update();
  }

  // Keeps the shown rooms in place while a target is being set (the side panel, whose list can be filtered and sorted by it).
  _holdRooms() {}

  // Dragging the knob of a room ring: angle around the ring centre (270 degrees from bottom left, clockwise) -> the room's range.
  _dragRing(ev) {
    const d = this._drag;
    if (!d) return;
    // the dialog closed (Esc) or shows another room, or the button was released outside the window: a detached ring has no size to compute with
    if (!d.el.isConnected || ev.buttons === 0 || Number(d.el.dataset.ring) !== d.n) { this._drag = null; return; }
    const ring = d.el.parentElement, r = ring.getBoundingClientRect();
    const dx = ev.clientX - (r.left + r.width / 2), dy = ev.clientY - (r.top + r.height * 75 / 128);
    let a = (Math.atan2(dy, dx) * 180 / Math.PI - 135 + 360) % 360;
    if (a > 270) a = a > 315 ? 0 : 270; // the open part at the bottom snaps to the nearer end
    const id = this._d.rooms[d.n].climate, at = (this._state(id) || {}).attributes || {}, step = at.target_temp_step || 1;
    const [lo, hi] = this._ringScale(at);
    this._setTgt(id, Math.round((lo + (a / 270) * (hi - lo)) / step) * step);
  }

  _isSlider(el) {
    return !!(el && el.classList && el.classList.contains("soll"));
  }

  // While the finger is on a slider the page is not redrawn (rows could move under it).
  _slideStart(el) {
    clearTimeout(this._slideTimer);
    this._slide = el;
    this._slideDead = null;
  }

  _slideRelease() {
    clearTimeout(this._slideTimer);
    if (!this._slide) return;
    this._slide = null;
    this._sig = ""; this._update();
  }

  // The gesture became a scroll: the thumb goes back and a late "change" is not written.
  _slideCancel() {
    const el = this._slide;
    if (!el) return;
    el.value = el.getAttribute("value");
    this._slideDead = el;
    setTimeout(() => { if (this._slideDead === el) this._slideDead = null; }, 300);
    this._slideRelease();
  }

  // Shows the value under the finger next to the steps.
  _slideInput(el) {
    if (this._slideDead === el) { el.value = el.getAttribute("value"); return; }
    const card = el.closest(".rc"), out = card && card.querySelector(".stp .t b"), v = Number(el.value);
    if (out) out.textContent = `${this._fmt(v, v % 1 ? 1 : 0)}°`;
  }

  _slideChange(el) {
    if (this._slideDead === el) { el.value = el.getAttribute("value"); return; }
    clearTimeout(this._slideTimer);
    this._slide = null;
    const r = this._d && this._d.rooms[Number(el.dataset.room)];
    if (r && this._ok(r.climate)) this._setTgt(r.climate, Number(el.value));
    this._sig = ""; this._update();
  }

  // Runs service calls one after another; while they run, controls are locked and a failure is shown as a toast.
  async _write(fn) {
    if (this._wbusy) return;
    this._wbusy = true;
    this.toggleAttribute("busy", true);
    try {
      await fn();
    } catch (err) {
      const message = `${this._t("write_err")}: ${(err && err.message) || err}`;
      this.dispatchEvent(new CustomEvent("hass-notification", { detail: { message }, bubbles: true, composed: true }));
      this._sig = ""; this._update(); // a toggle flips itself on click: redraw so it shows the real state again
    } finally {
      this._wbusy = false;
      this.toggleAttribute("busy", false);
    }
  }

  _click(ev) {
    const el = ev.composedPath().find((n) => n.dataset && n.dataset.act);
    if (!el || !this._d || el.disabled) return;
    // a slider drag that ended beside the slider is no click on the card
    if (el.classList && el.classList.contains("rc") && this._isSlider(this._pd)) return;
    const act = el.dataset.act, v = el.dataset.v, c = this._d.central, h = this._hass;
    if (this._wbusy && !UI_ACTS.has(act)) return;
    const call = (domain, service, data) => this._write(() => h.callService(domain, service, data));
    switch (act) {
      case "mode": call("select", "select_option", { entity_id: c.operating_mode, option: v }); break;
      case "fan": this._write(async () => {
        await h.callService("select", "select_option", { entity_id: c.fan_stage, option: v });
        if (this._on(c.fan_auto)) await h.callService("switch", "turn_off", { entity_id: c.fan_auto });
      }); break;
      case "fanauto": call("switch", this._on(c.fan_auto) ? "turn_off" : "turn_on", { entity_id: c.fan_auto }); break;
      case "autosw": call("switch", "toggle", { entity_id: c.fan_auto }); break;
      case "hcmp": this._hcmp = !this._hcmp; this._update(); break;
      case "ser": this._hid = this._hid || {}; this._hid[v] = !(v in this._hid ? this._hid[v] : (this._hdef || {})[v]); this._sig = ""; this._update(); break;
      case "hsts": this._hstOpen = this._hstOpen === false; this._sig = ""; this._update(); break;
      case "hrange": this._histRange = v; this._update(); break;
      case "metric": this._metric = v; this._update(); break;
      case "twrefs": this._twRefs = !this._twRefsOn(); try { localStorage.setItem("proxon_fwt_twrefs", this._twRefs ? "1" : "0"); } catch (e) { /* ignore */ } this._sig = ""; this._update(); break;
      case "twhyst": this._twHystOpen = !this._twHystOpen; this._sig = ""; this._update(); break;
      case "twcmp": if (v) { this._twMetric = v; this._hcmp = true; } else this._hcmp = !this._hcmp; this._update(); break;
      case "twmetric": this._twMetric = v; this._update(); break;
      case "dismiss": this._dismissed = this._dismissed || {}; this._dismissed[v] = Date.now(); this._saveDismissed(); this._sig = ""; this._update(); break;
      case "undismiss": this._dismissed = {}; this._saveDismissed(); this._sig = ""; this._update(); break;
      case "kpi": this._schemaFull = false; this._metric = v; this._tab = "history"; this._sig = ""; this._update(); if (this.scrollIntoView) this.scrollIntoView({ block: "start" }); break;
      case "ctab": this._ctab = v; this._sig = ""; this._update(); break;
      case "tab": this._schemaFull = false; this._tab = v; this._sig = ""; this._update(); if (this.scrollIntoView) this.scrollIntoView({ block: "start" }); break;
      case "rview": this._rview = v; this._sig = ""; this._update(); break;
      case "rfilter": this._rfilter = v === this._rfilter ? "all" : v; this._sig = ""; this._update(); break;
      case "rtoggle": {
        const id = this._d.rooms[Number(v)].climate;
        this._room = Number(v);
        this._ropen = this._ropen || new Set();
        const was = this._ropen.has(id);
        this._ropen.clear();
        if (!was) { this._ropen.add(id); this._focusReq = "open"; this._lastRoom = v; } else this._focusReq = `close:${v}`;
        this._sig = ""; this._update(); break;
      }
      case "schema": this._schemaFull = true; this._focusReq = "open"; this._sig = ""; this._update(); break;
      case "schemaclose":
        if (el.classList && el.classList.contains("sdlg") && this._pd !== el) break; // a drag that ended on the backdrop is not a close
        this._schemaFull = false; this._focusReq = "schema"; this._sig = ""; this._update(); break;
      case "rclose":
        if (el.classList && el.classList.contains("rdlg") && this._pd !== el) break; // a drag that ended on the backdrop is not a close
        this._drag = null;
        if (this._ropen) this._ropen.clear();
        if (this._lastRoom != null) this._focusReq = `close:${this._lastRoom}`;
        this._sig = ""; this._update(); break;
      case "more": // value of one entity: open Home Assistant's own dialog (history, settings)
        this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: v }, bubbles: true, composed: true }));
        break;
      case "noop": break;
      case "rstep": {
        const [n, dir] = v.split("|"), id = this._d.rooms[Number(n)].climate;
        this._bump(id, Number(dir));
        break;
      }
      case "twstep": { const [id, dir] = v.split("|"); this._twBump(id, Number(dir)); break; }
      case "twctl": this._write(() => h.callService("switch", "toggle", { entity_id: v })).finally(() => { this._sig = ""; this._update(); }); break;
      case "twleg": this._pressLegionella(v); break;
      case "rptc": call("switch", "toggle", { entity_id: this._d.rooms[Number(v)].ents.ptc_enable }); break;
      case "boost": this._toggleBoost(); break;
      case "boostmin": { const c = this._d.central; if (c.boost) call("proxon_modbus", "start_boost", { entity_id: c.boost, minutes: Number(v) }); break; }
      case "filterchg": if (c.filter_changed && window.confirm(this._t("f_confirm"))) call("button", "press", { entity_id: c.filter_changed }); break;
      case "prefstage": call("select", "select_option", { entity_id: c.fan_stage_preferred, option: v }); break;
      case "ptcfansw": call("switch", "toggle", { entity_id: c.ptc_fan_boost }); break;
      case "restoresw": call("switch", "toggle", { entity_id: c.fan_stage_restore }); break;
      case "intensive": call("switch", "toggle", { entity_id: c.fan_intensive }); break;
      case "coolsw": call("switch", "toggle", { entity_id: c.cooling_enable }); break;
      case "ptc": call("switch", "toggle", { entity_id: this._d.rooms[this._room].ents.ptc_enable }); break;
      case "view": this._view = v; this._sig = ""; this._update(); break;
      case "room": this._room = Number(v); this._sig = ""; this._update(); break;
      case "menu": this.dispatchEvent(new Event("hass-toggle-menu", { bubbles: true, composed: true })); break;
      case "up": case "down": this._bump(this._d.rooms[this._room].climate, act === "up" ? 1 : -1); break;
    }
  }

  // Start and Cancel share one place on the card: right after a press it already is the other button, and a double press
  // would end the run it has just started. So the heat pump takes no further press for a moment; a refused one does not count.
  _pressLegionella(id) {
    const device = this._hass.entities[id]?.device_id, last = (this._legPress = this._legPress || {});
    if (performance.now() - last[device] < LEGIONELLA_PAUSE_MS) return;
    this._write(async () => {
      await this._hass.callService("button", "press", { entity_id: id });
      last[device] = performance.now(); // from the end of the call: until then every press is held back anyway
    });
  }

  // Stage boost: running only while the unit is still on stage 4; the remembered return stage alone may be left over from an earlier boost.
  _stageBoostOn(c) {
    return !!this._boost && this._state(c.fan_stage)?.state === "stage_4";
  }

  _toggleBoost() {
    const c = this._d.central, h = this._hass;
    const mode = this._boostMode(c);
    if (mode === "timer") { this._write(() => h.callService("switch", this._on(c.boost) ? "turn_off" : "turn_on", { entity_id: c.boost })); return; }
    if (mode === "intensive") { this._write(() => h.callService("switch", this._on(c.fan_intensive) ? "turn_off" : "turn_on", { entity_id: c.fan_intensive })); return; }
    if (mode !== "stage") return;
    if (this._wbusy) return;
    // The boost is remembered only once the unit took the change: a failed write must neither lose the return stage nor invent one.
    const done = (boost) => {
      this._boost = boost;
      try { boost ? localStorage.setItem("proxon_fwt_boost", JSON.stringify(boost)) : localStorage.removeItem("proxon_fwt_boost"); } catch (e) { /* ignore */ }
      this._sig = ""; this._update();
    };
    if (this._stageBoostOn(c)) {
      const b = this._boost;
      this._write(async () => {
        await h.callService("select", "select_option", { entity_id: c.fan_stage, option: b.stage });
        if (b.auto) await h.callService("switch", "turn_on", { entity_id: c.fan_auto });
        done(null);
      });
    } else {
      if (this._boost) done(null); // left over: the stage was changed by other means
      const stage = this._state(c.fan_stage).state;
      if (!this.constructor._validBoost({ stage })) return; // unavailable or unknown: there is no stage to return to
      const auto = this._on(c.fan_auto);
      this._write(async () => {
        if (auto) await h.callService("switch", "turn_off", { entity_id: c.fan_auto });
        await h.callService("select", "select_option", { entity_id: c.fan_stage, option: "stage_4" });
        done({ stage, auto });
      });
    }
  }

}

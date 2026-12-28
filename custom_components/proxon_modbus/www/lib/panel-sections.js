import { BLUE, GREEN, BAD, esc } from "./constants.js";

export class PanelSectionsMethods {
  // ---- panel-only sections ---------------------------------------------

  // State line under the name: a dot, what the heat pump does and the operating mode.
  _headState(d) {
    if (!d) return "";
    const c = d.central, mode = this._state(c.operating_mode);
    const line = (col, text) => `<span class="hstate" role="status"><span class="dot" style="--dc:${col}"></span><span class="ht">${text}</span></span>`;
    if (mode && mode.state === "unavailable") return line("#db4437", this._t("live_lost"));
    const cool = this._on(c.heat_pump_cooling), heat = this._on(c.heat_pump_heating);
    const modeKey = mode && !BAD.includes(mode.state) ? mode.state : this._ok(c.operating_mode_state) ? this._state(c.operating_mode_state).state : null;
    return line(cool ? BLUE : heat ? GREEN : "#8a8f98", this._t(cool ? "hd_cool" : heat ? "hd_heat" : "hd_idle") + (modeKey ? ` · ${this._t(modeKey)}` : ""));
  }

  _insightsAll(d) {
    // Several parts of one render ask for them. The devices (d) outlive a render, so the list is kept only for these states.
    if (!d._insAll || d._insFor !== this._hass) { d._insAll = this._computeInsights(d); d._insFor = this._hass; }
    return d._insAll;
  }

  _computeInsights(d) {
    const c = d.central, out = [], f = this._filterInfo(c);
    if (this._on(c.error_system)) out.push({ key: "error", lvl: "r", icon: "mdi:alert-circle-outline", title: this._t("error"), text: this._t("ins_error_d"), tab: "diag", go: "go_diag", ent: c.error_system });
    if (f.due) {
      const near = f.left !== null && f.left <= 7;
      out.push({ key: "filter_now", lvl: near ? "r" : "w", icon: "mdi:air-filter", title: this._t("ins_filter_now", this._t("filter_device")),
        text: f.left !== null ? this._t("ins_shutdown_d", this._days(f.left)) : this._t("ins_filter_now_d"), tab: "diag", go: "go_maint", ent: c.filter_device });
    } else if (f.known && f.age >= f.iv - 14) {
      out.push({ key: "filter_soon", lvl: "w", icon: "mdi:air-filter", title: this._t("ins_filter_soon", this._t("filter_device")),
        text: this._t("ins_filter_soon_d", String(Math.round(f.age)), String(f.iv)), tab: "diag", go: "go_maint", ent: c.filter_age_days });
    }
    if (this._recirc() && this._on(c.filter_recirculation)) {
      out.push({ key: "filter_recirc", lvl: "w", icon: "mdi:air-filter", title: this._t("ins_filter_now", this._t("filter_recirc")), text: this._t("ins_filter_now_d"), tab: "diag", go: "go_maint", ent: c.filter_recirculation });
    }
    const starts = this._num(c.hp_starts_today);
    if (starts !== null && starts >= 8) out.push({ key: "cycle", lvl: "i", icon: "mdi:repeat", title: this._t("ins_cycle_t"), text: this._t("ins_cycle_d", String(Math.round(starts))), tab: "history", go: "go_hist", ent: c.hp_starts_today });
    const eff = this._efficiency();
    if (eff !== null && eff < 75 && !this._on(c.bypass_active)) out.push({ key: "eff", lvl: "w", icon: "mdi:percent-circle-outline", title: this._t("ins_eff_t"), text: this._t("ins_eff_d", String(eff)), tab: "diag", go: "go_diag", ent: c.heat_recovery });
    const hi = d.rooms.map((r) => ({ r, v: this._num(r.co2) })).filter((x) => x.v !== null && x.v > 1000).sort((a, b) => b.v - a.v)[0];
    if (hi) out.push({ key: "co2", lvl: "w", icon: "mdi:molecule-co2", title: this._t("ins_co2_t"), text: this._t("ins_co2_d", hi.r.name, String(Math.round(hi.v))), tab: "rooms", go: "tab_rooms", ent: hi.r.co2 });
    for (const t of d.twwp) {
      const l = this._twLeg(t);
      if (l?.status === "failed") out.push({ key: `legionella_${esc(t.id)}`, lvl: "w", icon: "mdi:shield-alert-outline", title: `${d.twwp.length > 1 ? `${t.name}: ` : ""}${this._t("tw_l_failed")}`,
        text: this._twLegWhy(l), tab: "warm", go: "tab_warm", ent: t.ents.twwp_legionella_status });
    }
    if (!out.length) {
      const bits = [eff !== null ? this._t("ins_ok_eff", String(eff)) : "", this._t("ins_ok_d")].filter(Boolean).join(" ");
      out.push({ lvl: "o", icon: "mdi:check-circle-outline", title: this._t("ins_ok_t"), text: bits });
    }
    const rank = { r: 0, w: 1, i: 2, o: 3 };
    return out.sort((a, b) => rank[a.lvl] - rank[b.lvl]);
  }

}

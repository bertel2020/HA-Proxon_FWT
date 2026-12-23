import { BLUE, CORAL, AMBER, GREEN, esc, ink } from "./constants.js";
import { lineIcon } from "./icons.js";

// The overview tab of the side panel: tiles, the hints with the status chips, and the summary row of the controls.
export class PanelOverviewMethods {
  // One tile per area, each leading there. A tile without a source is left out, a source without a value shows a dash.
  // (The class is "ktile": "tile" belongs to the room tiles of the dashboard card.)
  _sec_tiles(d) {
    const c = d.central, lang = this._hass.language;
    const tile = ({ go, color, icon, label, value, unit = "", title = "", bar = null, spark = "", meta = "", dot = "" }) =>
      `<div class="ktile go" style="--kc:${color}" data-act="${go[0]}" data-v="${go[1]}" role="button" tabindex="0"${title ? ` title="${title}"` : ""}><div class="kh"><span class="kl">${label}</span><span class="ki">${lineIcon(icon)}</span></div>
        <div class="kv"><b>${value}</b>${unit && value !== "–" ? `<small>${unit}</small>` : ""}</div>${bar === null ? "" : `<div class="kbar"><i style="width:${Math.max(0, Math.min(100, Math.round(bar)))}%"></i></div>`}${spark}${meta ? `<div class="km">${dot ? `<span class="dot" style="--dc:${dot}"></span>` : ""}<span>${meta}</span></div>` : ""}</div>`;
    const out = [];

    // heat pump: unit power, compressor speed
    if (this._powerId() || c.compressor_speed) {
      const power = this._pnum(), rpm = this._num(c.compressor_speed);
      const cool = this._on(c.heat_pump_cooling), heat = this._on(c.heat_pump_heating);
      const state = c.heat_pump_heating ? this._t(cool ? "hd_cool" : heat ? "hd_heat" : "hd_idle") : "";
      out.push(tile({ go: ["kpi", this._powerId() ? "power" : "drives"], color: BLUE, icon: "bolt", label: this._t("heatpump"),
        value: power === null ? "–" : this._fmt(power, power % 1 ? 1 : 0), unit: "W",
        bar: rpm === null ? null : (rpm / (this._config.max_compressor_rpm || 6000)) * 100,
        meta: [state, rpm === null ? "" : this._t("kt_comp", rpm.toLocaleString(lang))].filter(Boolean).join(" · "),
        dot: state ? (cool ? BLUE : heat ? "#3fa660" : "#8a8f98") : "" }));
    }

    // supply air with its 24 h curve; the heat recovery is the line below
    if (c.temp_supply_air) {
      const eff = this._efficiency(), kind = this._bypassKind(), outside = this._temp(this._outdoorId());
      const hr = c.heat_recovery || (c.temp_fresh_air && c.temp_extract_air && c.temp_pre_evaporator);
      const wrg = !hr ? "" : kind ? this._t(kind === "defrost" ? "defrost_short" : "bypass_short") : eff === null ? "" : `${this._t("wrg_s")} ${eff} %`;
      const ser = this._hget(`ovsup|${c.temp_supply_air}`, () => this._loadSeries("24h", "temp", [[c.temp_supply_air, this._t("supply_t"), CORAL]]));
      out.push(tile({ go: ["kpi", "temp"], color: "#1b8fa8", icon: "wind", label: this._t("supply"), title: hr ? this._t("eff_info") : "",
        value: this._temp(c.temp_supply_air) || "–", spark: this._sparkSvg(ser && ser[0] ? ser[0].pts : null, "#1b8fa8"),
        meta: [wrg, outside ? `${this._t("outside")} ${outside}` : ""].filter(Boolean).join(" · ") }));
    }

    // rooms: mean temperature, what needs a look
    if (d.rooms.length) {
      const temps = d.rooms.map((r) => (this._state(r.climate) || { attributes: {} }).attributes.current_temperature).filter((v) => v !== null && v !== undefined && !isNaN(v)).map(Number);
      const hasCo2 = d.rooms.some((r) => this._num(r.co2) !== null), high = d.rooms.some((r) => this._num(r.co2) > 1000); // the limit of the CO₂ hint
      const [on, n] = this._ptcRooms(d);
      out.push(tile({ go: ["tab", "rooms"], color: "#7e57c2", icon: "rooms", label: this._t("rooms"),
        value: temps.length ? this._fmt(temps.reduce((a, v) => a + v, 0) / temps.length) : "–", unit: "°C Ø",
        meta: [hasCo2 ? this._t(high ? "kt_co2" : "kt_co2_ok") : "", n ? this._t("kt_ptc", on) : ""].filter(Boolean).join(" · "),
        dot: high ? AMBER : hasCo2 ? "#3fa660" : "" }));
    }

    if (d.twwp.length) out.push(this._twKpi(d));

    // device filter: days left of its interval
    if (c.filter_age_days) {
      const f = this._filterInfo(c);
      const left = f.known ? Math.max(0, Math.round(f.iv - f.age)) : null;
      out.push(tile({ go: ["tab", "diag"], color: f.due ? CORAL : "#b8860b", icon: "filter", label: this._t("filter_device"),
        value: left === null ? "–" : String(left), unit: this._t(left === 1 ? "kt_day" : "kt_days"),
        bar: f.known ? (f.age / f.iv) * 100 : null,
        meta: f.due ? this._t("change_due") : f.known ? this._t("f_day_of", String(Math.round(f.age)), String(f.iv)) : "" }));
    }

    return out.length ? `<div class="ktiles">${out.join("")}</div>` : "";
  }

  // Phones: the four air temperatures as two paths instead of the wide diagram, which opens in a dialog.
  // (Plain HTML, not _sec_air: its 680 wide drawing would scroll sideways or shrink to unreadable text.)
  _sec_airphone(d) {
    const c = d.central, flip = this._flip();
    let air = "";
    if (["temp_fresh_air", "temp_exhaust_air", "temp_extract_air", "temp_supply_air"].some((k) => c[k])) {
      const box = (key, label, color) => {
        const id = c[key], v = this._temp(id);
        return `<div class="apb${id ? " lk" : ""}" style="--c:${color}" ${id ? `role="button" tabindex="0" data-act="more" data-v="${esc(id)}"` : ""}><small>${label}</small><b>${v === null ? "–" : v}</b></div>`;
      };
      const arrow = (color, left) => `<svg class="apar" viewBox="0 0 80 16" style="color:${color}" aria-hidden="true"><path d="${left ? "M79 8H2M9 2L2 8l7 6" : "M1 8h77M71 2l7 6-7 6"}"/></svg>`;
      // one row per path: [outdoor box, arrow, indoor box], mirrored when the unit has its outdoor side on the right
      const row = (outer, col, inward, inner) => {
        const cells = [outer, arrow(col, inward === flip), inner];
        return (flip ? cells.reverse() : cells).join("");
      };
      const kind = this._bypassKind(), eff = this._efficiency();
      const mid = kind ? this._t(kind === "defrost" ? "defrost_short" : "bypass_short") : eff === null ? "–" : `${eff} %`;
      const out = this._temp(this._outdoorId());
      const sides = [`<span>${out === null ? this._t("outdoor_side") : this._lk(this._outdoorId(), `${this._t("outside")} ${out}`)}</span>`, `<span></span>`, `<span>${this._t("room_side")}</span>`];
      const bypass = c.bypass_active && this._ok(c.bypass_active) ? `<span class="apc">${this._t(this._bpKey())}</span>` : "";
      air = `<div class="h">${this._t("air")}<span class="r">${bypass}</span></div>
        <div class="apg">${(flip ? sides.reverse() : sides).join("")}
        ${row(box("temp_fresh_air", this._t("fresh"), BLUE), BLUE, true, box("temp_supply_air", this._t("supply"), CORAL))}
        <div class="apm"${c.heat_recovery ? ` role="button" tabindex="0" data-act="more" data-v="${esc(c.heat_recovery)}"` : ""}><b style="color:${ink(GREEN)}">${mid}</b><small>${this._t("wrg_s")}</small></div>
        ${row(box("temp_exhaust_air", this._t("exhaust"), BLUE), CORAL, false, box("temp_extract_air", this._t("extract"), CORAL))}</div>`;
    }
    return `<ha-card class="apcard">${air}<button class="apfull" data-act="schema" aria-haspopup="dialog">${lineIcon("expand")}${this._t("schema_full")}</button></ha-card>`;
  }

  // The full diagram in a dialog (bottom sheet on phones); it scrolls sideways there.
  _schemaDialog(d) {
    return `<div class="rdlg sdlg" data-act="schemaclose"><div class="rsheet" role="dialog" aria-modal="true" aria-label="${this._t("schema")}" data-act="noop">
      <div class="grab"></div>
      <div class="dh"><div class="ds">↔ ${this._t("swipe_side")}</div><button class="x" data-act="schemaclose" aria-label="${this._t("close")}">${this._icon("mdi:close")}</button></div>
      ${this._sec_schema(d)}</div></div>`;
  }

  // Hints (at most three, each with its way there and a dismiss button), below them the quiet state of the unit.
  _sec_attention(d) {
    const all = this._insights(d).filter((i) => i.lvl !== "o"), hidden = this._hiddenInsights(d), chips = this._statusChips(d);
    const items = all.slice(0, 3).map((i) => `<div class="ins ${i.lvl}">${this._icon(i.icon)}<div class="it${i.ent ? " lk" : ""}" ${i.ent ? `role="button" tabindex="0" data-act="more" data-v="${esc(i.ent)}"` : ""}><b>${i.title}</b><small>${i.text}</small></div>
      ${i.tab ? `<button class="alink" data-act="tab" data-v="${i.tab}">${this._t(i.go)} ›</button>` : ""}
      ${this._dismissable(i) ? `<button class="x" data-act="dismiss" data-v="${i.key}" title="${this._t("dismiss")}" aria-label="${this._t("dismiss")}">${this._icon("mdi:close")}</button>` : ""}</div>`).join("");
    const more = hidden.length
      ? `<div class="hid"><span title="${this._t("hidden_note")}">${this._t("hidden_n", String(hidden.length))}</span> · <button class="lnk" data-act="undismiss">${this._t("show_again")}</button></div>` : "";
    if (!items && !more && !chips) return "";
    return `<ha-card class="att"><div class="h">${this._t("attention")}${all.length ? `<span class="cnt">${all.length}</span>` : ""}</div>${items}${more}${chips}</ha-card>`;
  }

  // System error and filters as small chips; each opens its entity.
  _statusChips(d) {
    const c = d.central, out = [];
    const chip = (color, icon, text, id) => {
      const inner = `${lineIcon(icon)}${text}`;
      return id ? `<button class="schip" style="--c:${color}" data-act="more" data-v="${esc(id)}">${inner}</button>` : `<span class="schip" style="--c:${color}">${inner}</span>`;
    };
    if (this._ok(c.error_system)) {
      const bad = this._on(c.error_system);
      out.push(chip(bad ? "#db4437" : "#3fa660", bad ? "alert" : "check", this._t(bad ? "error" : "st_noerr"), c.error_system));
    }
    const f = this._filterInfo(c), name = this._t("filter_device");
    if (this._ok(c.filter_device) || f.known) {
      out.push(chip(f.due ? "#c98400" : "#3fa660", f.due ? "alert" : "check", this._t(f.due ? "ins_filter_now" : "st_filter_ok", name), c.filter_device || c.filter_age_days));
    }
    if (this._recirc() && this._on(c.filter_recirculation)) out.push(chip("#c98400", "alert", this._t("ins_filter_now", this._t("filter_recirc")), c.filter_recirculation));
    return out.length ? `<div class="schips">${out.join("")}</div>` : "";
  }

  // The one-off settings of the fan as one row: what is set, and the way to the settings.
  _opSummary(c) {
    const lines = [];
    if (c.fan_stage_restore) {
      const { prefLabel } = this._restoreState(c);
      lines.push(!this._ok(c.fan_stage_restore) ? `${this._t("fan_restore")}: –` : !this._on(c.fan_stage_restore) ? this._t("op_back_off")
        : prefLabel ? this._t("op_back", prefLabel) : this._t("op_back_new"));
    }
    if (c.ptc_fan_boost) lines.push(this._t("op_ptc", this._ok(c.ptc_fan_boost) ? this._t(this._on(c.ptc_fan_boost) ? "tw_on" : "tw_off") : "–"));
    if (!lines.length) return "";
    return `<button class="opsum" data-act="settings" data-v="ventilation"><span class="opic">${lineIcon("clock")}</span><span class="ot">${lines[0]}${lines[1] ? `<small>${lines[1]}</small>` : ""}</span>${lineIcon("chevron")}</button>`;
  }
}

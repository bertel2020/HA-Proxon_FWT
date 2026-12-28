import { BLUE, CORAL, AMBER, GREEN, esc, ink } from "./constants.js";
import { lineIcon } from "./icons.js";

// The overview tab of the side panel (tiles, air paths, the summary row of the controls) and the bell with the hints.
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
      const val = (key, label, side) => {
        const id = c[key], v = this._temp(id);
        return `<div class="apv ${side}${id ? " lk" : ""}"${id ? ` role="button" tabindex="0" data-act="more" data-v="${esc(id)}"` : ""}><small>${label}</small><b>${v === null ? "–" : v}</b></div>`;
      };
      // Both paths run downwards through the exchanger: extract → exhaust, fresh → supply. The outdoor side is where the unit has it.
      const [l, r] = flip ? ["in", "out"] : ["out", "in"];
      const color = { in: CORAL, out: BLUE };
      const corner = { in: [["temp_extract_air", "extract"], ["temp_supply_air", "supply"]], out: [["temp_fresh_air", "fresh"], ["temp_exhaust_air", "exhaust"]] };
      const cell = (side, row, cls) => val(corner[side][row][0], this._t(corner[side][row][1]), cls);
      const kind = this._bypassKind(), eff = this._efficiency();
      const mid = kind ? this._t(kind === "defrost" ? "defrost_short" : "bypass_short") : eff === null ? "–" : `${eff} %`;
      const out = this._temp(this._outdoorId());
      const head = { out: out === null ? this._t("outdoor_side") : this._lk(this._outdoorId(), `${this._t("outside")} ${out}`), in: this._t("room_side") };
      const bypass = c.bypass_active && this._ok(c.bypass_active) ? `<span class="apc">${this._t(this._bpKey())}</span>` : "";
      // why the supply air is warmer (or colder) than the exchanger alone could make it
      const hp = this._on(c.heat_pump_cooling) ? "ap_cool" : this._on(c.heat_pump_heating) ? "ap_heat" : "";
      air = `<div class="h">${this._t("air")}<span class="r">${bypass}</span></div>
        <div class="apg"><span class="l">${head[l]}</span><span class="r">${head[r]}</span>
        ${cell(l, 0, "l")}${cell(r, 0, "r")}
        <div class="apx"><svg viewBox="0 0 160 130" aria-hidden="true">
          <g style="color:${color[l]}"><path d="M4 32H24L46 50M46 80L24 98H8"/><path class="ah" d="M15 91L8 98l7 7"/></g>
          <g style="color:${color[r]}"><path d="M156 32H136L114 50M114 80L136 98H152"/><path class="ah" d="M145 91l7 7-7 7"/></g>
          <polygon points="80,25 116,45 116,85 80,105 44,85 44,45"/></svg>
          <div class="apm${kind ? " txt" : ""}"${c.heat_recovery ? ` role="button" tabindex="0" data-act="more" data-v="${esc(c.heat_recovery)}"` : ""}><b style="color:${ink(GREEN)}">${mid}</b><small>${this._t("wrg_s")}</small></div></div>
        ${cell(l, 1, "l")}${cell(r, 1, "r")}
        ${hp && c.temp_supply_air ? `<span class="apn ${l === "in" ? "l" : "r"}">${this._t(hp)}</span>` : ""}</div>`;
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

  // The bell in the header: how many hints there are, in the colour of the most serious one.
  _hintsBell(d) {
    const all = this._insights(d).filter((i) => i.lvl !== "o"), open = !!this._hintsOpen; // sorted, the most serious first
    const label = all.length ? this._t("hints_n", String(all.length)) : this._t("hints_t");
    return `<div class="nwrap"><button class="hbtn${open ? " a" : ""}" data-act="hints" aria-haspopup="dialog" aria-expanded="${open}" aria-label="${label}" title="${label}">${lineIcon("bell")}${all.length ? `<span class="nbadge ${all[0].lvl}" aria-hidden="true">${all.length}</span>` : ""}</button>${open ? this._hintsDialog(d, all) : ""}</div>`;
  }

  // Below the bell, a bottom sheet on phones: the hints, each with its way there and a dismiss button, then the quiet state of the unit.
  _hintsDialog(d, all) {
    const hidden = this._hiddenInsights(d);
    const items = all.map((i) => `<div class="ins ${i.lvl}">${this._icon(i.icon)}<div class="it${i.ent ? " lk" : ""}" ${i.ent ? `role="button" tabindex="0" data-act="more" data-v="${esc(i.ent)}"` : ""}><b>${i.title}</b><small>${i.text}</small></div>
      ${i.tab ? `<button class="alink" data-act="tab" data-v="${i.tab}">${this._t(i.go)} ›</button>` : ""}
      ${this._dismissable(i) ? `<button class="x" data-act="dismiss" data-v="${i.key}" title="${this._t("dismiss")}" aria-label="${this._t("dismiss")}">${this._icon("mdi:close")}</button>` : ""}</div>`).join("");
    const more = hidden.length
      ? `<div class="hid"><span title="${this._t("hidden_note")}">${this._t("hidden_n", String(hidden.length))}</span><button class="lnk" data-act="undismiss">${this._t("show_again")}</button></div>` : "";
    return `<div class="nscrim" data-act="hintsclose"></div><div class="rsheet nbox" role="dialog" aria-modal="true" aria-label="${this._t("hints_t")}" data-act="noop">
      <div class="grab"></div>
      <div class="dh"><h3>${this._t("hints_t")}</h3><button class="x" data-act="hintsclose" aria-label="${this._t("close")}">${lineIcon("close")}</button></div>
      ${items || `<p class="nnone">${this._t("hints_none")}</p>`}${more}${this._statusLine(d)}</div>`;
  }

  // System error and filters: a check while all is well, colour and words only when something is up. Each opens its entity.
  _statusLine(d) {
    const c = d.central, out = [];
    const add = (color, short, full, id) => {
      const inner = `${lineIcon(color ? "alert" : "check")}${short}`, attrs = `class="nst${color ? " bad" : ""}" style="--c:${color || GREEN}" title="${full}"`;
      out.push(id ? `<button ${attrs} aria-label="${full}" data-act="more" data-v="${esc(id)}">${inner}</button>` : `<span ${attrs}>${inner}</span>`);
    };
    if (this._ok(c.error_system)) {
      const bad = this._on(c.error_system), full = this._t(bad ? "error" : "st_noerr");
      add(bad ? "#db4437" : "", bad ? full : this._t("st_sys"), full, c.error_system);
    }
    const f = this._filterInfo(c), name = this._t("filter_device");
    if (this._ok(c.filter_device) || f.known) {
      const full = this._t(f.due ? "ins_filter_now" : "st_filter_ok", name);
      add(f.due ? "#c98400" : "", f.due ? full : name, full, c.filter_device || c.filter_age_days);
    }
    if (this._recirc() && this._on(c.filter_recirculation)) {
      const full = this._t("ins_filter_now", this._t("filter_recirc"));
      add("#c98400", full, full, c.filter_recirculation);
    }
    return out.length ? `<div class="nsts">${out.join("")}</div>` : "";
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

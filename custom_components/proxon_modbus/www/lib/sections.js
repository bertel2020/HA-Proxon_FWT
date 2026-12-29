import { MODE_META, FAN_STAGES, BLUE, CORAL, GREEN, WRITE_ERROR_SHOWN_MS, BAD, DEFROST_MAX_FRESH, shows, esc, ink } from "./constants.js";
import { lineIcon } from "./icons.js";

export class SectionsMethods {
  // ---- sections ---------------------------------------------------------

  // Operating mode state shared by the dashboard card and the panel: what is selected, whether it can be changed, what to offer.
  _modeState(c) {
    const sel = this._state(c.operating_mode);
    const cur = sel && !BAD.includes(sel.state) ? sel.state : null;
    const detail = this._ok(c.operating_mode_state) ? this._state(c.operating_mode_state).state : null;
    const readonly = !cur && detail && !Object.keys(MODE_META).includes(detail);
    const unavail = !!sel && sel.state === "unavailable";
    const changeOk = c.mode_change_possible ? this._on(c.mode_change_possible) || !this._ok(c.mode_change_possible) : true;
    const locked = readonly || unavail || !changeOk;
    const opts = (sel && sel.attributes.options) || Object.keys(MODE_META);
    const banner = readonly
      ? `<div class="banner ${detail === "emergency" ? "r" : "w"}" style="margin-bottom:10px">${this._icon("mdi:alert-outline")}${this._t(detail)} – ${this._t("locked")}</div>`
      : "";
    const desc = readonly ? this._t("readonly") : cur ? this._t(`d_${cur}`) : "";
    return { cur, detail, readonly, locked, opts, banner, desc };
  }

  // One button per selectable mode; `inner(option, meta)` is the card's or the panel's button content.
  _modeButtons(m, inner) {
    return m.opts.map((o) => {
      const meta = MODE_META[o] || { icon: "mdi:cog", color: "#8a8f98" };
      return this._btn(`data-act="mode" data-v="${esc(o)}"`, m.cur === o && !m.locked ? "a" : "", inner(o, meta), m.locked, `--mc:${meta.color}`);
    }).join("");
  }

  // Fan stage state shared by the card and the panel.
  _fanState(c) {
    const sel = this._state(c.fan_stage);
    const stageOk = !!sel && !BAD.includes(sel.state);
    const autoOn = this._on(c.fan_auto);
    const selectable = (n) => {
      const k = n === 0 ? "fan_off_selectable" : `fan_stage_${n}_selectable`;
      return !c[k] || !this._ok(c[k]) || this._on(c[k]);
    };
    const label = stageOk ? FAN_STAGES.find(([o]) => o === sel.state)?.[2] ?? "" : null;
    return { sel, stageOk, autoOn, selectable, current: autoOn ? this._t("auto") : stageOk ? `${this._t("stage")} ${label}` : "" };
  }

  // Stage buttons plus the auto button; `inner(icon, label)` is the card's or the panel's button content.
  _fanButtons(c, f, inner) {
    return FAN_STAGES.map(([opt, icon, label], i) =>
      this._btn(`data-act="fan" data-v="${esc(opt)}"`, f.stageOk && !f.autoOn && f.sel.state === opt ? "a" : "", inner(icon, label), !f.stageOk || !f.selectable(i), `--mc:${BLUE}`)).join("")
      + this._btn(`data-act="fanauto"`, f.autoOn ? "a" : "", inner("mdi:fan-auto", this._t("auto")), !this._ok(c.fan_auto), `--mc:${GREEN}`);
  }

  // The remembered ("Wunschstufe") stage of the restore switch.
  _restoreState(c) {
    const rs = this._state(c.fan_stage_restore), pref = rs?.attributes?.preferred_stage;
    return { rs, pref, prefLabel: FAN_STAGES.find(([o]) => o === pref)?.[2] };
  }

  // The connection is gone: the mode and every air temperature the unit has are unavailable.
  _unreachable(d) {
    const c = d.central;
    const ids = [c.operating_mode, c.temp_fresh_air, c.temp_extract_air, c.temp_supply_air, c.temp_exhaust_air].filter(Boolean);
    return ids.length > 1 && ids.every((id) => this._state(id)?.state === "unavailable");
  }

  _sec_alerts(d) {
    const c = d.central;
    const out = [];
    if (this._unreachable(d)) out.push(["r", "mdi:lan-disconnect", this._t("unreachable")]);
    if (this._on(c.error_system)) out.push(["r", "mdi:alert-circle-outline", this._t("error")]);
    if (!this._drawerMode && this._on(c.filter_device)) {
      const f = this._filterInfo(c);
      out.push([f.left !== null && f.left <= 7 ? "r" : "w", "mdi:air-filter", `${this._t("filter_device")}: ${this._t("change_due")}${f.left !== null ? ` · ${this._t("f_shutdown", this._days(f.left))}` : ""}`]);
    }
    if (!this._drawerMode && this._recirc() && this._on(c.filter_recirculation)) out.push(["w", "mdi:air-filter", `${this._t("filter_recirc")}: ${this._t("change_due")}`]);
    const det = this._ok(c.operating_mode_state) ? this._state(c.operating_mode_state).state : null;
    if (det === "emergency" || det === "frost_protection") out.push([det === "emergency" ? "r" : "w", "mdi:alert-outline", this._t(det)]);
    const we = this._ok(c.last_write_error) ? this._state(c.last_write_error) : null;
    // The sensor keeps the last error for diagnostics; only a recent one is worth a warning banner.
    const weAt = we && we.attributes && Date.parse(we.attributes.occurred_at);
    if (we && we.state !== "none" && weAt && Date.now() - weAt < WRITE_ERROR_SHOWN_MS) {
      out.push(["w", "mdi:pencil-off", `${this._t("write_error")}: ${esc(we.state)}`]);
    }
    if (this._isPanel) out.push(...this._twAlerts(d));
    if (!out.length) return "";
    // A banner with a fourth entry opens that tab when clicked.
    return `<div class="alerts">${out.map(([k, i, t, go]) => `<div class="banner ${k}${go ? " go" : ""}" ${go ? `data-act="tab" data-v="${go}" role="button" tabindex="0"` : ""}>${this._icon(i)}${t}${go ? `<span class="bgo">${this._t("tw_open")}${this._icon("mdi:chevron-right")}</span>` : ""}</div>`).join("")}</div>`;
  }

  // Small 24 h curve for an overview tile (panel only). pts: [[time, value]]; o: { lo, hi } to widen the scale, step for a staircase.
  // Without enough data an empty placeholder of the same height keeps all tiles equally tall.
  _sparkSvg(pts, color, o = {}) {
    if (!this._isPanel) return "";
    if (!pts || pts.length < 3) return `<div class="spk"></div>`;
    const t1 = Date.now() / 1000, t0 = t1 - 86400, W = 100, H = 22;
    const vs = pts.map((p) => p[1]);
    const lo = Math.min(...vs, o.lo ?? Infinity);
    let hi = Math.max(...vs, o.hi ?? -Infinity);
    if (hi - lo < 1e-9) hi = lo + 1;
    const line = (o.step ? this.constructor._stairs(pts) : pts).map(([t, v]) => `${(((t - t0) / (t1 - t0)) * W).toFixed(1)},${(H - ((v - lo) / (hi - lo)) * (H - 2) - 1).toFixed(1)}`).join(" ");
    return `<svg class="spk" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="${color}" stroke-width="1.2" stroke-linejoin="round" vector-effect="non-scaling-stroke" points="${line}"/></svg>`;
  }

  // The simple view (narrow cards, or schema_view: simple): the air paths and, as tiles, everything else the diagram shows.
  _sec_air(d) {
    const paths = this._airPaths(d, (bypass) => this._header("mdi:sitemap-outline", this._t("schema"), bypass), false);
    const tiles = this._airTiles(d);
    if (!paths && !tiles) return "";
    return `<ha-card class="apcard">${paths || this._header("mdi:sitemap-outline", this._t("schema"))}${tiles}</ha-card>`;
  }

  _airTiles(d) {
    const c = d.central, lang = this._hass.language;
    const tile = (label, value, id, sub = "", color = "") => `<div class="k${id ? " lk" : ""}"${id ? ` role="button" tabindex="0" data-act="more" data-v="${esc(id)}"` : ""}><div class="lb">${label}</div><div class="v small"${color ? ` style="color:${ink(color)}"` : ""}>${value}</div>${sub ? `<div class="lb">${sub}</div>` : ""}</div>`;
    const out = [];
    const cool = this._on(c.heat_pump_cooling);
    const rpm = this._num(c.compressor_speed);
    const speed = (id) => (this._num(id) === null ? "–" : `${this._num(id).toLocaleString(lang)} rpm`);
    if (c.heat_pump_heating) out.push(tile(this._t("heatpump"), cool ? this._t("hd_cool") : !this._ok(c.heat_pump_heating) ? "–" : this._on(c.heat_pump_heating) ? this._t("hd_heat") : this._t("off_s"), c.heat_pump_heating));
    if (c.compressor_speed || c.temp_compressor) out.push(tile(this._t("compressor"), c.compressor_speed ? (rpm === 0 ? this._t("off_s") : speed(c.compressor_speed)) : this._temp(c.temp_compressor) || "–",
      c.compressor_speed || c.temp_compressor, c.compressor_speed ? this._temp(c.temp_compressor) || "" : ""));
    if (c.fan_speed_supply) out.push(tile(this._t("fan_supply"), speed(c.fan_speed_supply), c.fan_speed_supply));
    if (c.fan_speed_extract) out.push(tile(this._t("fan_extract"), speed(c.fan_speed_extract), c.fan_speed_extract));
    const rise = this._preheatRise();
    if (c.temp_post_preheat) out.push(tile(this._t("preheat"), this._temp(c.temp_post_preheat) || "–", c.temp_post_preheat,
      this._preheatOn() ? `+${rise.toLocaleString(lang, { maximumFractionDigits: 1 })} K` : ""));
    const fs = this._filterState(c);
    if (fs) out.push(tile(this._t("filter_device"), fs.value, this._ok(c.filter_device) ? c.filter_device : c.filter_age_days, "", fs.change || fs.soon ? fs.col : ""));
    const coil = (label, id, pre) => id && out.push(tile(this._t(label), this._temp(id) || "–", id, this._temp(pre) ? `${this._t(`pre_${label}`)} ${this._temp(pre)}` : ""));
    coil("evaporator", c.temp_evaporator, c.temp_pre_evaporator);
    coil("condenser", c.temp_condenser, c.temp_pre_condenser);
    return out.length ? `<div class="kgrid apk">${out.join("")}</div>` : "";
  }

  // The four air temperatures as two paths through the exchanger. Plain HTML: a drawing wide enough for its text would
  // scroll sideways on a phone or in a narrow card. `header(bypassBadge)` draws the title line.
  _airPaths(d, header, note = true) {
    const c = d.central, flip = this._flip();
    if (!["temp_fresh_air", "temp_exhaust_air", "temp_extract_air", "temp_supply_air"].some((k) => c[k])) return "";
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
    // an open bypass takes the extract air around the exchanger (defrost: the air still runs through it)
    const around = kind !== null && kind !== "defrost";
    const mid = kind ? this._t(kind === "defrost" ? "defrost_short" : "bypass_short") : eff === null ? "–" : `${eff} %`;
    const out = this._temp(this._outdoorId());
    const head = { out: out === null ? this._t("outdoor_side") : this._lk(this._outdoorId(), `${this._t("outside")} ${out}`), in: this._t("room_side") };
    const bypass = c.bypass_active && this._ok(c.bypass_active) ? `<span class="apc">${this._t(this._bpKey())}</span>` : "";
    // why the supply air is warmer (or colder) than the exchanger alone could make it
    const hp = this._on(c.heat_pump_cooling) ? "ap_cool" : this._on(c.heat_pump_heating) ? "ap_heat" : "";
    return `${header(bypass)}
      <div class="apg"><span class="l">${head[l]}</span><span class="r">${head[r]}</span>
      ${cell(l, 0, "l")}${cell(r, 0, "r")}
      <div class="apx"><svg viewBox="0 0 160 130" aria-hidden="true">
        <g style="color:${color[l]}"><path d="M4 32H24${around && l === "in" ? "" : "L46 50"}M46 80L24 98H8"/><path class="ah" d="M15 91L8 98l7 7"/></g>
        <g style="color:${color[r]}"><path d="M156 32H136${around && r === "in" ? "" : "L114 50"}M114 80L136 98H152"/><path class="ah" d="M145 91l7 7-7 7"/></g>
        <polygon points="80,25 116,45 116,85 80,105 44,85 44,45"/>
        ${around ? `<path class="apbp" style="color:${CORAL}" d="${l === "in" ? "M24 32L50 14H98L122 38V70L114 80" : "M136 32L110 14H62L38 38V70L46 80"}"/>` : ""}</svg>
        <div class="apm${kind ? " txt" : ""}"${c.heat_recovery ? ` role="button" tabindex="0" data-act="more" data-v="${esc(c.heat_recovery)}"` : ""}><b style="color:${ink(GREEN)}">${mid}</b><small>${this._t("wrg_s")}</small></div></div>
      ${cell(l, 1, "l")}${cell(r, 1, "r")}
      ${note && hp && c.temp_supply_air ? `<span class="apn ${l === "in" ? "l" : "r"}">${this._t(hp)}</span>` : ""}</div>`;
  }

  // Rounded polyline path (corner radius r) through the given points.
  _rpath(pts, r = 10) {
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
      const l1 = Math.hypot(x1 - x0, y1 - y0), l2 = Math.hypot(x2 - x1, y2 - y1), a = Math.min(r, l1 / 2, l2 / 2);
      d += `L${(x1 - ((x1 - x0) / l1) * a).toFixed(1)} ${(y1 - ((y1 - y0) / l1) * a).toFixed(1)}Q${x1} ${y1} ${(x1 + ((x2 - x1) / l2) * a).toFixed(1)} ${(y1 + ((y2 - y1) / l2) * a).toFixed(1)}`;
    }
    const e = pts[pts.length - 1];
    return `${d}L${e[0]} ${e[1]}`;
  }

  // What the device filter looks like right now: colour, short label and tooltip; null without a filter signal.
  _filterState(c) {
    const fi = this._filterInfo(c);
    if (!this._ok(c.filter_device) && !fi.known) return null;
    const pct = fi.known ? (fi.age / fi.iv) * 100 : 0;
    const shut = fi.due && fi.left !== null && fi.left <= 7, over = !fi.due && pct >= 100;
    const change = fi.due || over, soon = !change && pct >= 90;
    const col = shut || over ? "#db4437" : fi.due || soon ? "#f2a516" : GREEN;
    const label = shut ? this._t("sch_f_left", String(fi.left)) : change ? this._t("sch_f_change") : fi.known ? this._t("sch_f_days", String(Math.max(0, Math.round(fi.iv - fi.age)))) : "";
    const sub = fi.due && fi.left !== null ? this._t("f_shutdown", this._days(fi.left))
      : change ? this._t("change_due") : fi.known ? this._t("f_age_text", String(Math.round(fi.age)), String(fi.iv), String(Math.max(0, Math.round(fi.iv - fi.age)))) : this._t("ok");
    // for the value of a tile: the days left until the change, or what has to happen
    const n = Math.max(0, Math.round(fi.iv - fi.age));
    const value = change ? this._t("sch_f_change") : fi.known ? `${n} ${this._t(n === 1 ? "kt_day" : "kt_days")}` : this._t("ok");
    return { col, change, soon, label, value, tip: `${this._t("filter_device")}: ${sub}` };
  }

  _sec_schema(d) {
    // The diagram needs 560 px inside the card: below 620 px the air paths alone are shown (schema_view: simple or full fixes the choice).
    const view = this._config && this._config.schema_view;
    if (!this._isPanel && (view === "simple" || (view !== "full" && this.clientWidth && this.clientWidth < 620))) return this._sec_air(d);
    const c = d.central;
    const flip = this._flip();
    const X = (x) => (flip ? 680 - x : x);
    const run = !(this._ok(c.operating_mode_state) && this._state(c.operating_mode_state).state === "off");
    const kind = this._bypassKind(), defrost = kind === "defrost";
    const bypass = kind !== null && !defrost; // defrost: the air still runs through the exchanger
    const cool = this._on(c.heat_pump_cooling);
    const T = (id) => this._temp(id);
    const rpm = this._num(c.compressor_speed);
    const hp = run && (rpm !== null ? rpm > 0 : this._on(c.heat_pump_heating) || cool);
    const rpmS = this._num(c.fan_speed_supply), rpmE = this._num(c.fan_speed_extract);
    const eff = this._efficiency();
    const MILD = "var(--secondary-text-color)";
    const tone = (id) => { const v = this._num(id); return v === null ? MILD : v <= 16 ? BLUE : v >= 26 ? CORAL : MILD; };
    const P = (pts) => pts.map(([x, y]) => [X(x), y]);
    // Air path: soft duct + thin core + flowing dots. All three share one path, the dots loop by exactly one dash period.
    const air = (pts, stroke, on, dim) => { const p = this._rpath(P(pts));
      return `<g ${dim ? 'class="dim"' : ""}><path class="duct" d="${p}" stroke="${stroke}"/><path class="core" d="${p}" stroke="${stroke}"/><path class="dots ${on ? "go" : ""}" d="${p}" stroke="${stroke}"/></g>`; };
    const refr = (pts, col, on) => { const p = this._rpath(P(pts), 14);
      return `<path class="pipe" d="${p}" stroke="${col}"/><path class="refr ${on ? "rgo" : ""}" d="${p}" stroke="${col}"/>`; };
    const stops = (a) => a.map(([o, col]) => `<stop offset="${o}" stop-color="${col}"/>`).join("");
    const pill = (cx, cy, label, id) => { const col = tone(id), x = X(cx) - 44;
      return this._lk(id, `<rect class="lift" x="${x}" y="${cy - 25}" width="88" height="50" rx="15" fill="var(--card-background-color)"/>
      <rect x="${x}" y="${cy - 25}" width="88" height="50" rx="15" fill="color-mix(in srgb, ${col} 11%, transparent)" stroke="color-mix(in srgb, ${col} 45%, transparent)"/>
      <text class="lb" x="${X(cx)}" y="${cy - 7}" text-anchor="middle">${label}</text><text class="vl" x="${X(cx)}" y="${cy + 15}" text-anchor="middle">${T(id) || "–"}</text>`, "g"); };
    // Coils are drawn as finned registers.
    const coil = (cx, col, label, id) => this._lk(id, `<rect x="${X(cx) - 10}" y="121" width="20" height="48" rx="7" fill="color-mix(in srgb, ${col} 22%, var(--card-background-color))" stroke="${col}" stroke-width="1.4"/>
      <path d="${[129, 137, 145, 153, 161].map((y) => `M${X(cx) - 6} ${y}h12`).join("")}" stroke="${col}" stroke-width="1.2" stroke-linecap="round" opacity=".65"/>
      <text class="st" x="${X(cx)}" y="112" text-anchor="middle">${label}${T(id) ? " " + T(id) : ""}</text>`, "g");
    // Both fans sit upstream of the exchanger: behind their filter, and on the fresh-air side ahead of the preheater.
    const fan = (cx, rp, id) => {
      const sp = rp ? Math.max(0.35, 1.5 - rp / 1600) : 1;
      const blades = [0, 72, 144, 216, 288].map((a) => `<path transform="rotate(${a})" d="M0 -3C5 -4 9 -9 6 -14C1 -14 -3 -9 0 -3Z" fill="var(--secondary-text-color)"/>`).join("");
      return this._lk(id, `<circle class="lift" cx="${X(cx)}" cy="75" r="19" fill="var(--card-background-color)" stroke="var(--pbd)"/>
        <g transform="translate(${X(cx)} 75)"><g class="${run && rp ? "rot" : ""}" style="--fan:${sp.toFixed(2)}s">${blades}</g><circle r="3.4" fill="var(--card-background-color)" stroke="var(--secondary-text-color)" stroke-width="1.4"/></g>
        <text class="st" x="${X(cx)}" y="48" text-anchor="middle">${rp === null ? "" : rp.toLocaleString(this._hass.language) + " rpm"}</text>`, "g"); };
    const probe = (cx, cy, ty, txt, id, col, tx = cx) => T(id) ? this._lk(id, `<circle cx="${X(cx)}" cy="${cy}" r="4" fill="${col}" stroke="var(--card-background-color)" stroke-width="1.8"/>
      <text class="st" x="${X(tx)}" y="${ty}" text-anchor="middle">${txt} ${T(id)}</text>`, "g") : "";
    // Preheater (heat pump, valve not readable): lit while the air after it is clearly warmer than the fresh air, otherwise idle.
    const phOn = this._preheatOn() && run;
    const phRise = this._preheatRise();
    const phCol = phOn ? CORAL : "var(--secondary-text-color)";
    const hasPh = c.temp_post_preheat && this._ok(c.temp_post_preheat);
    const phTip = phRise === null ? this._t("tip_ph_unk") : this._t(phOn ? "tip_ph_on" : "tip_ph_off", phRise.toLocaleString(this._hass.language, { maximumFractionDigits: 1 }));
    // Heat supply of the preheater, drawn from the compressor: where the unit really branches off is not known.
    const phPath = this._rpath(P([[340, 222], [226, 222], [226, 89]]), 14);
    const phValve = [[261, 216], [275, 228], [275, 216], [261, 228]].map(([x, y]) => `${X(x)},${y}`).join(" ");
    const phFeed = hasPh
      ? `<g class="phf ${phOn ? "on" : ""}"><title>${phTip} ${this._t("tip_ph_line")}</title>
         ${phOn ? `<path class="pipe" d="${phPath}" stroke="${CORAL}"/><path class="refr rgo" d="${phPath}" stroke="${CORAL}"/>` : `<path class="refr" d="${phPath}" stroke="${phCol}" opacity=".45"/>`}
         <polygon points="${phValve}" fill="var(--card-background-color)" stroke="${phCol}" stroke-width="1.3" stroke-linejoin="round" ${phOn ? "" : 'opacity=".7"'}/></g>` : "";
    const preheat = hasPh
      ? `<g><title>${phTip}</title>
         <rect x="${X(226) - 8}" y="61" width="16" height="28" rx="5" fill="color-mix(in srgb, ${phCol} ${phOn ? 25 : 8}%, var(--card-background-color))" stroke="${phCol}" stroke-width="${phOn ? 1.6 : 1.1}" ${phOn ? "" : 'stroke-dasharray="3 3" opacity=".7"'}/>
         <path d="M${X(226) - 4} 66L${X(226) + 4} 71L${X(226) - 4} 76L${X(226) + 4} 81" fill="none" stroke="${phCol}" stroke-width="1.2" ${phOn ? "" : 'opacity=".7"'}/>
         ${phOn && phRise !== null ? `<text class="st" x="${X(228)}" y="54" text-anchor="middle" style="fill:${ink(CORAL)}">+${phRise.toLocaleString(this._hass.language, { maximumFractionDigits: 1 })} K</text>` : ""}</g>` : "";
    // Device filter at the start of both intakes; colour and short text follow the maintenance tile of the diagnostics.
    const fs = this._filterState(c);
    let filter = () => "";
    if (fs) {
      const { col, change, soon, label, tip } = fs;
      const act = this._isPanel ? ["tab", "diag"] : ["more", this._ok(c.filter_device) ? c.filter_device : c.filter_age_days];
      filter = (cx) => `<g class="hot" data-act="${act[0]}" data-v="${esc(act[1])}" role="button" tabindex="0" aria-label="${tip}"><title>${tip}</title>
        <rect x="${X(cx) - 9}" y="56" width="18" height="38" rx="4" fill="var(--card-background-color)" stroke="${col}" stroke-width="${change ? 2.2 : 1.5}"/>
        <rect ${change ? 'class="pulse"' : ""} x="${X(cx) - 9}" y="56" width="18" height="38" rx="4" fill="${col}" opacity=".18"/>
        <path d="M${X(cx) - 4} 60l8 5l-8 5l8 5l-8 5l8 5l-8 5" fill="none" stroke="${col}" stroke-width="1.4" stroke-linejoin="round"/>
        ${change ? `<circle cx="${X(cx) + 9}" cy="56" r="8" fill="${col}"/><text class="nh" x="${X(cx) + 9}" y="60" text-anchor="middle" style="fill:#fff;font-weight:700">!</text>` : ""}
        <text class="st" x="${X(cx)}" y="108" text-anchor="middle" ${change || soon ? `style="font-weight:600;fill:${ink(col)}"` : ""}>${label}</text></g>`;
    }
    const WARMISH = `color-mix(in srgb, ${CORAL} 55%, ${BLUE})`;
    const freshN = [[92, 75], [292, 75], [388, 145], [588, 145]];
    // The bypass takes the extract air around the exchanger (approval Z-51.3-342); the fresh air always runs through it.
    const exhN = [[588, 75], [388, 75], [292, 145], [92, 145]];
    const exh = bypass ? [[588, 75], [418, 75], [418, 48], [262, 48], [262, 145], [92, 145]] : exhN;
    const gF = bypass ? [[0, BLUE], [1, BLUE]] : cool ? [[0, CORAL], [0.4, CORAL], [0.6, BLUE], [1, BLUE]] : hp ? [[0, BLUE], [0.4, BLUE], [0.6, CORAL], [1, CORAL]] : [[0, BLUE], [0.4, BLUE], [0.6, WARMISH], [1, WARMISH]]; // heat pump off: only the exchanger warms the air
    const gE = bypass ? [[0, CORAL], [1, CORAL]] : cool ? [[0, BLUE], [0.4, BLUE], [0.6, CORAL], [1, CORAL]] : [[0, CORAL], [0.4, CORAL], [0.6, BLUE], [1, BLUE]];
    const spdA = run && rpmS ? Math.max(0.6, 2.2 - rpmS / 1100) : 1.2;
    const spdR = hp && rpm ? Math.max(0.5, 1.6 - rpm / 3500) : 1;
    const IDLE = "var(--pbd)", hc = hp ? CORAL : IDLE, cc = hp ? BLUE : IDLE;
    const loop = cool
      ? refr([[314, 245], [180, 245], [180, 169]], hc, hp) + refr([[200, 169], [200, 305], [326, 305]], hc, hp) + refr([[354, 305], [480, 305], [480, 169]], cc, hp) + refr([[500, 169], [500, 245], [366, 245]], cc, hp)
      : refr([[366, 245], [500, 245], [500, 169]], hc, hp) + refr([[480, 169], [480, 305], [354, 305]], hc, hp) + refr([[326, 305], [200, 305], [200, 169]], cc, hp) + refr([[180, 169], [180, 245], [314, 245]], cc, hp);
    const ring = hp ? (cool ? BLUE : CORAL) : IDLE, circ = 2 * Math.PI * 31, frac = Math.min(1, (rpm || 0) / (this._config.max_compressor_rpm || 6000));
    const outdoor = T(this._outdoorId());
    // Cross-counterflow core: hexagon with plates, the recovery rate as a ring in its middle.
    const hex = (k) => [[340, 40], [406, 70], [406, 150], [340, 180], [274, 150], [274, 70]].map(([x, y]) => `${X(340 + (x - 340) * k)},${110 + (y - 110) * k}`).join(" ");
    const plates = [78, 86, 94, 102, 110, 118, 126, 134, 142].map((y) => `M${X(283)} ${y}L${X(397)} ${y}`).join("");
    const effArc = eff !== null && run && !bypass && !defrost ? Math.max(0, Math.min(1, eff / 100)) : 0, effCirc = 2 * Math.PI * 27;
    const svg = `<svg width="100%" viewBox="0 0 680 340" role="img" aria-label="${this._t("schema")}" class="sch ${run ? "" : "off"}" style="--spd:${spdA.toFixed(2)}s;--rsp:${spdR.toFixed(2)}s">
      <defs>
        <linearGradient id="gF" gradientUnits="userSpaceOnUse" x1="${X(92)}" y1="0" x2="${X(588)}" y2="0">${stops(gF)}</linearGradient>
        <linearGradient id="gE" gradientUnits="userSpaceOnUse" x1="${X(588)}" y1="0" x2="${X(92)}" y2="0">${stops(gE)}</linearGradient>
        <linearGradient id="gX" gradientUnits="userSpaceOnUse" x1="${X(274)}" y1="0" x2="${X(406)}" y2="0"><stop offset="0" stop-color="${BLUE}" stop-opacity=".22"/><stop offset=".5" stop-color="${BLUE}" stop-opacity=".03"/><stop offset=".5" stop-color="${CORAL}" stop-opacity=".03"/><stop offset="1" stop-color="${CORAL}" stop-opacity=".22"/></linearGradient>
        <radialGradient id="gK"><stop offset=".55" stop-color="${ring}" stop-opacity=".3"/><stop offset="1" stop-color="${ring}" stop-opacity="0"/></radialGradient>
      </defs>
      <rect x="100" y="12" width="480" height="316" rx="28" fill="var(--secondary-background-color)" stroke="var(--pbd)" stroke-opacity=".6"/>
      <g><title>${this._t(defrost ? "tip_defrost" : "tip_hx", eff === null ? "–" : eff + " %", DEFROST_MAX_FRESH)}</title>
        <polygon class="lift" points="${hex(1)}" fill="var(--card-background-color)" stroke="var(--pbd)" stroke-width="1.5" stroke-linejoin="round"/>
        <polygon points="${hex(1)}" fill="url(#gX)"/><path d="${plates}" stroke="var(--pbd)" opacity=".55"/>
        <polygon points="${hex(0.9)}" fill="none" stroke="var(--pbd)" stroke-opacity=".5" stroke-linejoin="round"/></g>
      ${air(freshN, "url(#gF)", run)}${air(exhN, "url(#gE)", run && !bypass, bypass)}${bypass ? air(exh, "url(#gE)", run) : ""}
      <g opacity="${hp ? 1 : 0.35}">${loop}</g>
      ${phFeed}
      <polygon points="${[[327, 297], [353, 313], [353, 297], [327, 313]].map(([x, y]) => `${X(x)},${y}`).join(" ")}" fill="var(--card-background-color)" stroke="${hp ? ring : IDLE}" stroke-width="1.6" stroke-linejoin="round"/>
      ${cool ? coil(190, CORAL, this._t("cond_s"), c.temp_condenser) + coil(490, BLUE, this._t("evap_s"), c.temp_evaporator)
        : coil(190, hp ? BLUE : MILD, this._t("evap_s"), c.temp_evaporator) + coil(490, hp ? CORAL : MILD, this._t("cond_s"), c.temp_condenser)}
      ${filter(120)}${filter(559)}${fan(170, rpmS, c.fan_speed_supply)}${preheat}${fan(500, rpmE, c.fan_speed_extract)}
      ${probe(256, 75, 32, this._t("post_preheat_s"), c.temp_post_preheat, BLUE)}${cool
        ? probe(432, 145, 172, this._t("pre_evap_s"), c.temp_pre_evaporator, BLUE) + probe(260, 145, 174, this._t("pre_cond_s"), c.temp_pre_condenser, CORAL, 267)
        : probe(260, 145, 174, this._t("pre_evap_s"), c.temp_pre_evaporator, BLUE, 267) + probe(432, 145, 172, this._t("pre_cond_s"), c.temp_pre_condenser, CORAL)}
      ${this._lk(c.heat_recovery, `<circle class="lift" cx="${X(340)}" cy="110" r="27" fill="var(--card-background-color)" stroke="var(--pbd)" stroke-width="3"/>
      ${effArc ? `<circle cx="${X(340)}" cy="110" r="27" fill="none" stroke="${GREEN}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${(effCirc * effArc).toFixed(1)} ${effCirc.toFixed(1)}" transform="rotate(-90 ${X(340)} 110)"/>` : ""}
      <text class="sh" x="${X(340)}" y="${bypass || defrost ? 111 : 112}" text-anchor="middle" style="font-size:${bypass || defrost ? 13 : 16}px;font-weight:600">${bypass ? this._t("bypass_short") : defrost ? this._t("defrost_short") : eff !== null && run ? eff + " %" : "–"}</text>
      <text class="st nh" x="${X(340)}" y="125" text-anchor="middle" style="font-size:10px">${bypass ? this._t(kind === "active" ? "active_s" : "open_s") : defrost ? "" : this._t("wrg_s")}</text>`, "g")}
      <g class="hot" data-act="${this._isPanel ? "tab" : "more"}" data-v="${esc(this._isPanel ? "diag" : c.compressor_speed)}" role="button" tabindex="0" aria-label="${this._t("tip_comp")}"><title>${this._t("tip_comp")}</title>
        ${hp ? `<circle cx="${X(340)}" cy="245" r="48" fill="url(#gK)"/><circle class="ripple" cx="${X(340)}" cy="245" r="31" fill="none" stroke="${ring}" stroke-width="2"/>` : ""}
        <circle class="lift" cx="${X(340)}" cy="245" r="31" fill="var(--card-background-color)" stroke="var(--pbd)" stroke-width="5"/>
        ${hp && frac > 0 ? `<circle cx="${X(340)}" cy="245" r="31" fill="none" stroke="${ring}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(circ * frac).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 ${X(340)} 245)"/>` : ""}
        <text class="sh" x="${X(340)}" y="243" text-anchor="middle">${!hp ? (rpm !== null || this._ok(c.heat_pump_heating) || !run ? this._t("off_s") : "–") : rpm === null ? "–" : rpm.toLocaleString(this._hass.language)}</text>${hp ? `<text class="st nh" x="${X(340)}" y="258" text-anchor="middle">rpm</text>` : ""}</g>
      ${this._lk(c.temp_compressor, `<text class="st" x="${X(340)}" y="291" text-anchor="middle">${this._t("compressor")}${T(c.temp_compressor) ? " " + T(c.temp_compressor) : ""}</text>`, "g")}
      ${pill(48, 75, this._t("fresh"), c.temp_fresh_air)}${pill(48, 145, this._t("exhaust"), c.temp_exhaust_air)}
      ${pill(632, 75, this._t("extract"), c.temp_extract_air)}${pill(632, 145, this._t("supply"), c.temp_supply_air)}
      ${outdoor ? this._lk(this._outdoorId(), `<text class="sh nh" x="${X(48)}" y="38" text-anchor="middle">${this._t("outside")} ${outdoor}</text>`, "g") : ""}</svg>`;
    const heating = this._on(c.heat_pump_heating) || cool;
    const chips = `${c.bypass_active && this._ok(c.bypass_active) ? `<span class="chip ${kind ? "a" : ""}" ${defrost ? `title="${this._t("tip_defrost_chip", DEFROST_MAX_FRESH)}"` : ""}>${this._icon(defrost ? "mdi:snowflake-melt" : "mdi:routes")}${this._t(this._bpKey())}</span>` : ""}
      ${this._ok(c.heat_pump_heating) || cool ? `<span class="chip ${cool ? "a" : heating ? "g" : ""}">${this._icon(cool ? "mdi:snowflake" : heating ? "mdi:fire" : "mdi:pause")}${this._t(cool ? "hp_cooling" : heating ? "hp_heating" : "hp_idle")}</span>` : ""}`;
    return `<ha-card>${this._header("mdi:sitemap-outline", this._t("schema"), chips)}<div class="svgs">${svg}</div><div class="note">${this._t("probes")}</div></ha-card>`;
  }

  // The wish stage is a quiet small switch (neutral, numbers only), so it is not mistaken for the operating stage above it.
  _prefSeg(c, pref) {
    const rs = c.fan_stage_preferred, ok = rs && this._ok(rs);
    return `<div class="rseg pseg" role="group">${FAN_STAGES.filter(([o]) => o !== "off").map(([opt, , label]) =>
      this._btn(`data-act="prefstage" data-v="${esc(opt)}" aria-label="${this._t("stage")} ${label}"`, pref === opt ? "a" : "", label, !ok)).join("")}</div>`;
  }

  // Panel only: operating mode and fan stages in one card (the dashboard card keeps them as separate sections).
  _sec_operation(d, o = {}) {
    const c0 = d.central, panel = this._isPanel;
    if (!c0.operating_mode && !c0.fan_stage && !c0.fan_auto && !c0.fan_intensive) return "";
    // operation_items: the parts the card config chose (all by default); a part left out is drawn as if its entity were missing.
    const on = (k) => shows(this._config, "operation_items", k);
    const drop = { mode: ["operating_mode"], fan: ["fan_stage", "fan_auto"], rpm: ["fan_speed_supply", "fan_speed_extract"], intensive: ["fan_intensive"],
      restore: ["fan_stage_restore"], ptc_fan: ["ptc_fan_boost"], cooling: ["cooling_enable"] };
    const c = { ...c0 };
    for (const [k, ids] of Object.entries(drop)) if (!on(k)) for (const id of ids) delete c[id];
    // operating mode
    let modeHtml = "", desc = "", change = "";
    if (c.operating_mode) {
      const m = this._modeState(c);
      // the panel says next to the title whether the mode can be changed, instead of describing the mode
      desc = panel ? (m.readonly ? m.desc : "") : m.desc;
      if (panel && c.mode_change_possible && this._ok(c.mode_change_possible)) change = `<span class="lr">${this._t(this._on(c.mode_change_possible) ? "chg_ok" : "chg_no")}</span>`;
      const buttons = this._modeButtons(m, (o, meta) => `${this._icon(meta.icon)}<span class="lf">${this._t(o)}</span><span class="ls">${this._t(`ms_${o}`)}</span>`);
      modeHtml = `${m.banner}<div class="seg cmp mo" style="grid-template-columns:repeat(${m.opts.length},1fr)">${buttons}</div>`;
    }
    const rpm = (id, ic) => this._num(id) === null ? "" : this._lk(id, `${this._icon(ic, 'class="info"')} ${this._num(id).toLocaleString(this._hass.language)}`);
    const rp = rpm(c.fan_speed_supply, "mdi:arrow-top-right") + rpm(c.fan_speed_extract, "mdi:arrow-bottom-left");
    const speeds = rp ? `<span class="rp">${rp}<span>rpm</span></span>` : "";
    // fan stages
    let fanHtml = "", current = "";
    if (c.fan_stage || c.fan_auto) {
      const f = this._fanState(c);
      const buttons = this._fanButtons(c, f, (icon, label) => label);
      current = f.current;
      fanHtml = `<div class="lbl2">${this._t("fan_stage_l")}${!f.stageOk && c.fan_stage && (this._ok(c.operating_mode) || this._ok(c.operating_mode_state)) ? `<span class="tag">${this._t("fan_note")}</span>` : ""}${panel && speeds ? `<span class="lr">${speeds}</span>` : ""}</div>
        <div class="seg cmp fs" style="grid-template-columns:repeat(6,1fr)">${buttons}</div>`;
    }
    const sw = c.fan_intensive ? `<ha-switch aria-label="${this._t('intensive')}" data-act="intensive" ${this._on(c.fan_intensive) ? "checked" : ""} ${this._ok(c.fan_intensive) ? "" : "disabled"}></ha-switch>` : "";
    // the card keeps speeds and switch in one line; the panel has the speeds beside the stages and the switch as a row
    const inline = panel
      ? `${speeds && !fanHtml ? `<div class="oinline">${speeds}</div>` : ""}${sw ? `<div class="row oprow"><span class="opic">${lineIcon("wind")}</span>${this._t("intensive")}<span class="sp">${sw}</span></div>` : ""}`
      : speeds || sw ? `<div class="oinline">${speeds}${sw ? `<span class="tg">${this._t("intensive")}${sw}</span>` : ""}</div>` : "";
    let restore = "";
    if (c.fan_stage_restore && !panel) {
      const { pref, prefLabel } = this._restoreState(c);
      restore = `<div class="row">${this._icon("mdi:fan-clock")}${this._t("fan_restore")}<span class="sp"><ha-switch aria-label="${this._t('fan_restore')}" data-act="restoresw" ${this._on(c.fan_stage_restore) ? "checked" : ""} ${this._ok(c.fan_stage_restore) ? "" : "disabled"}></ha-switch></span></div>
        <div class="note rsub prefrow"><span>${this._t("fan_pref")}${prefLabel ? "" : `: ${this._t("fan_pref_none")}`}</span>${this._prefSeg(c, pref)}</div>`;
    }
    const ptcFan = c.ptc_fan_boost && !panel
      ? `<div class="row">${this._icon("mdi:fan-plus")}${this._t("ptc_fan")}<span class="sp"><ha-switch aria-label="${this._t('ptc_fan')}" data-act="ptcfansw" ${this._on(c.ptc_fan_boost) ? "checked" : ""} ${this._ok(c.ptc_fan_boost) ? "" : "disabled"}></ha-switch></span></div>` : "";
    const hp = this._on(c.heat_pump_cooling) ? this._t("hp_cooling") : this._on(c.heat_pump_heating) ? this._t("hp_heating") : this._t("hp_idle");
    const right = [this._ok(c.heat_pump_heating) ? hp : "", current].filter(Boolean).join(" · ");
    const cool = !panel && c.cooling_enable
      ? `<div class="row">${this._icon("mdi:snowflake")}${this._t("cooling_enable")}<span class="sp"><ha-switch aria-label="${this._t('cooling_enable')}" data-act="coolsw" ${this._on(c.cooling_enable) ? "checked" : ""} ${this._ok(c.cooling_enable) ? "" : "disabled"}></ha-switch></span></div>` : "";
    // one-off settings: the panel only says how they stand and leads to the settings page
    const once = panel ? this._opSummary(c) : "";
    const body = `${c.operating_mode ? `<div class="lbl2">${this._t("mode")}${change}</div>` : ""}${modeHtml}${fanHtml}${inline}
      ${desc ? `<div class="note">${desc}</div>` : ""}${restore}${ptcFan}${once}${on("boost") ? this._boostBlock(c0, true) : ""}${cool}`;
    if (!body.trim()) return ""; // every chosen part is missing
    const inner = `${o.bare ? "" : this._header("mdi:tune-variant", this._t("operation"), panel ? "" : right)}${body}`;
    return o.bare ? `<div class="opw bare">${inner}</div>` : `<ha-card class="opw">${inner}</ha-card>`;
  }

  // The one-glance block of the card: state of the unit, the four figures that matter, optional PTC; `extra` (the controls) sits below.
  _overviewParts(d) {
    const c = d.central;
    const m = c.operating_mode ? this._modeState(c) : null, f = this._fanState(c);
    const off = this._ok(c.operating_mode_state) && this._state(c.operating_mode_state).state === "off";
    const cool = this._on(c.heat_pump_cooling), heat = this._on(c.heat_pump_heating);
    let state = null;
    if (this._unreachable(d)) state = [this._t("unreachable_s"), "#db4437"];
    else if (m && m.readonly) state = [this._t(m.detail), "#c98400"];
    else if (off) state = [this._t("off_s"), "var(--secondary-text-color)"];
    else if (cool) state = [this._t("hp_cooling"), BLUE];
    else if (heat) state = [this._t("hp_heating"), GREEN];
    else if (this._ok(c.heat_pump_heating) || this._num(c.compressor_speed) !== null) state = [this._t("hp_idle"), "var(--secondary-text-color)"];
    const sub = [m && m.cur ? this._t(m.cur) : "", f.current].filter(Boolean).join(" · ");
    const mini = (label, value, id) => `<div class="mini ${id ? "lk" : ""}" ${id ? `role="button" tabindex="0" data-act="more" data-v="${esc(id)}"` : ""}><small>${label}</small><b>${value}</b></div>`;
    const fresh = c.temp_fresh_air || this._outdoorId(), power = this._pnum(), ptcId = this._ptcP(), ptcW = ptcId ? this._watts(ptcId) : null;
    const all = {
      supply: () => (c.temp_supply_air ? mini(this._t("supply"), this._temp(c.temp_supply_air) || "–", c.temp_supply_air) : ""),
      extract: () => (c.temp_extract_air ? mini(this._t("extract"), this._temp(c.temp_extract_air) || "–", c.temp_extract_air) : ""),
      fresh: () => (fresh ? mini(this._t("fresh"), this._temp(fresh) || "–", fresh) : ""),
      power: () => (this._powerId() ? mini(this._t("power"), power === null ? "–" : `${this._fmt(power, power % 1 ? 1 : 0)} W`, this._powerId()) : ""),
      ptc: () => (ptcId ? mini(this._t("ptc_short"), ptcW === null ? "–" : ptcW >= 1000 ? `${this._fmt(ptcW / 1000, 2)} kW` : `${this._fmt(ptcW, 0)} W`, ptcId) : ""),
    };
    // overview_tiles (card option): which figures, in which order; all of them by default
    const tiles = (this._config.overview_tiles || Object.keys(all)).filter((k) => all[k]).map((k) => all[k]()).join("");
    const chip = (id, icon, label) => id && this._ok(id) && this._on(id) ? `<span class="chip lk a" role="button" tabindex="0" data-act="more" data-v="${esc(id)}">${this._icon(icon)}${label}</span>` : "";
    const chips = chip(c.heat_pump_continuous, "mdi:autorenew", this._t("hp_continuous")) + chip(c.cooling_available, "mdi:snowflake-check", this._t("cooling_available"));
    if (!state && !tiles && !sub) return null;
    if (this._config.show_state === false) { // card option: the title alone, without state pill, mode line and chips
      return { head: `<div class="ovh"><b>${esc(this._config.title || "Proxon FWT")}</b></div>`, body: tiles ? `<div class="ovt">${tiles}</div>` : "" };
    }
    const head = `<div class="ovh"><b>${esc(this._config.title || "Proxon FWT")}</b>${state ? this._lk(cool ? c.heat_pump_cooling : c.heat_pump_heating, `<span class="spill" style="--c:${state[1]}">${state[0]}</span>`) : ""}</div>
      ${sub ? `<div class="ovs">${sub}</div>` : ""}`;
    return { head, body: `${tiles ? `<div class="ovt">${tiles}</div>` : ""}${chips ? `<div class="chips" style="margin:8px 0 0">${chips}</div>` : ""}` };
  }

  _sec_overview(d, extra = "") {
    const o = this._overviewParts(d);
    return o ? `<ha-card class="ovw">${o.head}${o.body}${extra}</ha-card>` : "";
  }

  // Refrigerant circuit and drives: the circuit temperatures as tiles, the compressor speed beside them, the supply points as rows.
  _sec_refrigerant(d) {
    const c = d.central, lang = this._hass.language;
    const lk = (id) => `role="button" tabindex="0" data-act="more" data-v="${esc(id)}"`;
    const tile = (label, id) => this._ok(id)
      ? `<div class="k lk" ${lk(id)}><div class="lb">${label}</div><div class="v">${this._temp(id)}</div></div>` : "";
    const rtile = (label, id) => this._num(id) === null ? ""
      : `<div class="k lk" ${lk(id)}><div class="lb">${label}</div><div class="v">${this._num(id).toLocaleString(lang)} <small>rpm</small></div></div>`;
    const row = (label, id) => this._ok(id) ? `<div class="row lk" ${lk(id)}><span class="lb">${label}</span><b>${this._temp(id)}</b></div>` : "";
    const rrow = (label, id) => this._num(id) === null ? "" : `<div class="row lk" ${lk(id)}><span class="lb">${label}</span><b>${this._num(id).toLocaleString(lang)} rpm</b></div>`;
    const tiles = tile(this._t("evaporator"), c.temp_evaporator) + tile(this._t("condenser"), c.temp_condenser) +
      tile(this._t("compressor"), c.temp_compressor) + rtile(`${this._t("compressor")} ${this._t("drive_speed")}`, c.compressor_speed);
    const rows = row(this._t("pre_evaporator"), c.temp_pre_evaporator) + row(this._t("pre_condenser"), c.temp_pre_condenser) +
      rrow(this._t("supply_fan"), c.fan_speed_supply) + rrow(this._t("extract_fan"), c.fan_speed_extract);
    if (!tiles && !rows) return "";
    return `<ha-card>${this._header("mdi:thermometer-lines", this._t("refrigerant"))}
      <div class="kgrid">${tiles}</div><div style="margin-top:10px">${rows}</div></ha-card>`;
  }

  // Filter age and forced-shutdown deadline as extra lines under the filter row of the status section.
  _filterDetail(c) {
    const f = this._filterInfo(c);
    if (!f.known && f.left === null) return "";
    const age = f.known ? `<div class="row${c.filter_age_days ? " lk" : ""}" ${c.filter_age_days ? `role="button" tabindex="0" data-act="more" data-v="${esc(c.filter_age_days)}"` : ""}>${this._icon("mdi:calendar-clock")}${this._t("f_age")}<b>${this._t("f_day_of", String(Math.round(f.age)), String(f.iv))}</b></div>` : "";
    const left = f.left !== null ? `<div class="row${c.filter_shutdown_days ? " lk" : ""}" ${c.filter_shutdown_days ? `role="button" tabindex="0" data-act="more" data-v="${esc(c.filter_shutdown_days)}"` : ""}>${this._icon("mdi:timer-alert-outline")}${this._t("f_shutdown", this._days(f.left))}</div>` : "";
    const btn = c.filter_changed && (f.due || f.known) ? `<div class="row"><button class="vbtn" data-act="filterchg">${this._icon("mdi:check")}${this._t("f_btn")}</button></div>` : "";
    return age + left + btn;
  }

  _sec_status(d) {
    const c = d.central;
    const lost = this._unreachable(d); // the card keeps its rows then, without a verdict
    const prob = (id, label, okText, badText, icon) => lost && id ? `<div class="row">${this._icon(icon)}${label}<b>–</b></div>` : this._ok(id)
      ? `<div class="row lk" role="button" tabindex="0" data-act="more" data-v="${esc(id)}">${this._icon(icon)}${label}<b style="color:${ink(this._on(id) ? "#c98400" : GREEN)}">${this._on(id) ? badText : okText}</b></div>` : "";
    const change = c.mode_change_possible && this._ok(c.mode_change_possible)
      ? `<div class="row lk" role="button" tabindex="0" data-act="more" data-v="${esc(c.mode_change_possible)}">${this._icon("mdi:shuffle-variant")}${this._t("mode_change")}<b>${this._on(c.mode_change_possible) ? this._t("possible") : this._t("not_possible")}</b></div>` : "";
    const html = prob(c.error_system, this._t("error"), this._t("no_error"), this._t("has_error"), "mdi:check-circle-outline") +
      prob(c.filter_device, this._t("filter_device"), this._t("ok"), this._t("change_due"), "mdi:air-filter") + this._filterDetail(c) +
      (this._recirc() ? prob(c.filter_recirculation, this._t("filter_recirc"), this._t("ok"), this._t("change_due"), "mdi:air-filter") : "") + change;
    if (!html) return "";
    return `<ha-card>${this._header("mdi:shield-check-outline", this._t("status"))}${html.replace('class="row', 'class="row first')}</ha-card>`;
  }

  _open(r) {
    return !!this._ropen && this._ropen.has(r.climate);
  }

  // The details of one room as a popup (a bottom sheet on phones): the same controls as before, no longer pushed under the list.
  _roomPopup(info) {
    const sel = info.find((i) => this._open(i.r));
    if (!sel) return "";
    this._room = info.indexOf(sel); // the plus/minus buttons act on the selected room
    const st = sel.heats ? [this._t("st_heat"), "mdi:fire", CORAL] : sel.none ? [this._t("st_none"), "mdi:minus-circle-outline", "var(--secondary-text-color)"] : Math.abs(sel.dev) <= 0.3 ? [this._t("st_ok"), "mdi:check", GREEN]
      : sel.dev < 0 ? [this._t("st_cool"), "mdi:arrow-down", BLUE] : [this._t("st_warm"), "mdi:arrow-up", CORAL];
    return `<div class="rdlg" data-act="rclose"><div class="rsheet" role="dialog" aria-modal="true" aria-label="${sel.r.name}" data-act="noop">
      <div class="grab"></div>
      <div class="dh"><div><h3>${sel.r.name}</h3><div class="ds" style="--c:${st[2]}">${this._icon(st[1])}${st[0]}</div></div>
        <button class="x" data-act="rclose" aria-label="${this._t("close")}">${this._icon("mdi:close")}</button></div>
      ${this._roomDetail(sel)}</div></div>`;
  }

  _roomDetail(sel) {
    const a = sel.s.attributes;
    const unavailable = sel.s.state === "unavailable";
    return `<div class="det"><div class="dtop"><div class="cur lk" role="button" tabindex="0" data-act="more" data-v="${esc(sel.r.climate)}"><div class="lb" style="font-weight:400">${sel.r.name} · ${this._t("actual")}</div>${sel.cur == null ? "–" : this._fmt(sel.cur) + "°"}</div>
      <div class="adj">${this._btn('data-act="down"', "round", this._icon("mdi:minus"), unavailable)}
      <div style="text-align:center"><div class="lb">${this._t("target")}</div><div style="font-size:22px;font-weight:500">${sel.tgt == null ? "–" : this._fmt(sel.tgt, 0) + "°"}</div></div>
      ${this._btn('data-act="up"', "round", this._icon("mdi:plus"), unavailable)}</div></div>
      ${a.min_temp != null ? `<div class="note">${this._t("adjustable")} ${this._fmt(a.min_temp, 0)}–${this._fmt(a.max_temp, 0)} °C</div>` : ""}
      <div class="dgrid">
        ${sel.co2 != null ? `<div class="k lk" role="button" tabindex="0" data-act="more" data-v="${esc(sel.r.co2)}"><div class="lb">${this._t("co2")}</div><div class="v small">${Math.round(sel.co2)} ppm</div></div>` : ""}
        ${sel.rf != null ? `<div class="k lk" role="button" tabindex="0" data-act="more" data-v="${esc(sel.r.rf)}"><div class="lb">${this._t("humidity")}</div><div class="v small">${Math.round(sel.rf)} %</div></div>` : ""}
        ${sel.r.ents.ptc_active ? `<div class="k lk" role="button" tabindex="0" data-act="more" data-v="${esc(sel.r.ents.ptc_active)}"><div class="lb">${this._t("ptc")}</div><div class="v small">${sel.ptcA ? this._t("ptc_active") : this._t("ptc_off")}</div></div>` : ""}
        ${sel.ptcE ? `<div class="k" style="display:flex;align-items:center;gap:8px"><div><div class="lb">${this._t("ptc_enabled")}</div><div class="v small">${this._on(sel.ptcE) ? this._t("yes") : this._t("no")}</div></div>
          <span class="sp" style="margin-left:auto"><ha-switch aria-label="${this._t('ptc_enabled')}" data-act="ptc" ${this._on(sel.ptcE) ? "checked" : ""} ${this._ok(sel.ptcE) ? "" : "disabled"}></ha-switch></span></div>` : ""}
      </div></div>`;
  }

  // PTC of all rooms in one line: running, enabled, and the power when a sensor is chosen.
  _ptcLine(d) {
    const [on, n, ena] = this._ptcRooms(d);
    if (!n) return "";
    const id = this._ptcP(), w = id ? this._watts(id) : null;
    const pw = w === null ? "" : ` · ${this._lk(id, w >= 1000 ? `${this._fmt(w / 1000, 2)} kW` : `${this._fmt(w, 0)} W`)}`;
    return `<div class="row" style="margin-top:10px">${this._icon("mdi:radiator")}${this._t("ptc")}<b style="margin-left:auto;color:${on ? "#c98400" : "var(--primary-text-color)"}">${on} ${this._t("rs_active")} · ${ena} ${this._t("rs_enabled")}${pw}</b></div>`;
  }

  _sec_rooms(d) {
    const rooms = d.rooms;
    if (!rooms.length) return `<ha-card>${this._header("mdi:home-outline", this._t("rooms"))}<div class="note">${this._t(d.roomsFiltered && d.allRooms.length ? "no_rooms_match" : "no_rooms")}</div></ha-card>`;
    if (this._room >= rooms.length) this._room = 0;
    const info = rooms.map((r) => {
      const s = this._state(r.climate) || { attributes: {}, state: "unavailable" };
      const cur = s.attributes.current_temperature, tgt = this._tgt(r.climate, s.attributes);
      const none = s.state === "unavailable" || cur == null || tgt == null; // nothing to compare: neither fine nor off
      const dev = none ? 0 : cur - tgt;
      const heats = this._on(r.ents.ptc_active); // rooms are not heated or cooled individually, only by the PTC element
      return { r, s, cur, tgt, dev, none, heats, co2: this._num(r.co2), rf: this._num(r.rf), ptcA: this._on(r.ents.ptc_active), ptcE: r.ents.ptc_enable };
    });
    const heating = info.filter((i) => i.heats).length;
    const co2c = (v) => (v > 1000 ? "r" : v > 800 ? "w" : "");
    const tint = (i) => {
      const a = Math.min(Math.abs(i.dev) / 1.5, 1) * 14;
      if (i.heats) return `--hc:${CORAL};--ha:14%`; // the PTC element runs: coral, whatever the deviation
      if (i.none) return "--hc:var(--secondary-text-color);--ha:4%";
      return Math.abs(i.dev) <= 0.3 ? `--hc:${GREEN};--ha:6%` : `--hc:${i.dev < 0 ? BLUE : CORAL};--ha:${Math.max(7, Math.round(a))}%`;
    };
    // [icon, text] of the state; same 0.3 K band as the colour
    const state = (i) => i.heats ? ["mdi:fire", "st_heat"] : i.none ? ["mdi:minus-circle-outline", "st_none"] : Math.abs(i.dev) <= 0.3 ? ["mdi:check", "st_ok"]
      : i.dev < 0 ? ["mdi:arrow-down", "st_cool"] : ["mdi:arrow-up", "st_warm"];
    const badge = (i) => `<span class="rst">${this._icon(state(i)[0])}${this._t(state(i)[1])}</span>`;
    const temps = (i) => `<span class="rt"><b>${i.cur == null ? "–" : this._fmt(i.cur) + "°"}</b><small>→ ${i.tgt == null ? "–" : this._fmt(i.tgt, 0) + "°"}</small></span>`;
    // CO₂ turns amber above 800 ppm and red above 1000
    const air = (i) => `<span class="ra">${[i.co2 != null ? `<span class="${co2c(i.co2)}">${this._icon("mdi:molecule-co2")}${Math.round(i.co2)} ppm</span>` : "",
      i.rf != null ? `<span>${this._icon("mdi:water-percent")}${Math.round(i.rf)} %</span>` : ""].join("")}</span>`;
    const name = (i) => `<span class="n">${this._icon(this._roomIcon(i.r.name))}<span>${i.r.name}</span></span>`;
    const attrs = (i, n) => `style="${tint(i)}" data-act="rtoggle" data-v="${n}" aria-haspopup="dialog"`;
    const list = this._view === "tiles"
      ? `<div class="tiles">${info.map((i, n) => `<button class="tile ${this._open(i.r) ? "s" : ""}" ${attrs(i, n)}>${name(i)}${temps(i)}${badge(i)}${air(i)}</button>`).join("")}</div>`
      : `<div class="rlist">${info.map((i, n) => `<div class="rw ${this._open(i.r) ? "s" : ""}" role="button" tabindex="0" ${attrs(i, n)}>${name(i)}${air(i)}${badge(i)}${temps(i)}</div>`).join("")}</div>`;
    return `<ha-card><div class="h">${this._icon("mdi:home-outline")}${this._t("rooms")}<span class="lb" style="margin-left:6px">${heating} ${this._t("of")} ${rooms.length} ${this._t("heating_n")}</span>
      <span class="r vsw"><button class="vbtn ${this._view === "tiles" ? "a" : ""}" data-act="view" data-v="tiles" aria-pressed="${this._view === "tiles"}">${this._icon("mdi:view-grid-outline")}${this._t("tiles")}</button>
      <button class="vbtn ${this._view === "list" ? "a" : ""}" data-act="view" data-v="list" aria-pressed="${this._view === "list"}">${this._icon("mdi:format-list-bulleted")}${this._t("list")}</button></span></div>${list}${this._ptcLine(d)}<div class="rlegend"><span>${this._icon("mdi:gesture-tap")}${this._t("r_tapnote")}</span></div>${this._drawerMode ? "" : this._roomPopup(info)}</ha-card>`;
  }

  // Merge the "on" periods of one or more binary sensors into [start, end] intervals (seconds).
  _intervals(res, ids, t1) {
    const all = [];
    for (const id of ids) {
      let on = null;
      for (const p of res[id] || []) {
        const t = p.lu ?? Date.parse(p.last_updated) / 1000, st = p.s ?? p.state;
        if (isNaN(t)) continue;
        if (st === "on" && on === null) on = t;
        else if (st !== "on" && on !== null) { all.push([on, t]); on = null; }
      }
      if (on !== null) all.push([on, t1]);
    }
    all.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const iv of all) {
      const last = merged[merged.length - 1];
      if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
      else merged.push([iv[0], iv[1]]);
    }
    return merged;
  }

}

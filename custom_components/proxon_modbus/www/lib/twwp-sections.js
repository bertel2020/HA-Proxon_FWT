import { lineIcon } from "./icons.js";
import { BLUE, CORAL, AMBER, GREEN, RANGE_MS, shows, esc, ink } from "./constants.js";

const LEGIONELLA = "#c2477f";
const PHASE_COLOR = { pv: GREEN, normal: AMBER, minimum: CORAL, night: BLUE, legionella: LEGIONELLA };
const TARGETS = [["twwp_target_normal", "tw_t_normal"], ["twwp_target_pv", "tw_t_pv"], ["twwp_target_min", "tw_t_min"]];
const HYSTS = [["twwp_hyst_low", "tw_h_low"], ["twwp_hyst_high", "tw_h_high"]];
const MIN_BAND = 2; // K: below this the heat pump may switch on and off in short intervals
const NIGHT = "#7F77DD";
const TW_H = 420; // height of the hot water charts (taller than the other history charts)
const S_LO = 30, S_HI = 65; // the target scale; the targets can be set from 30 to 60, the scale shows 5 K more for the hysteresis

// The "Warmwasser" tab: hot water heat pump (TWWP) with tank, targets, program and the controller's last decision.
export class TwwpSectionsMethods {
  // Per-TWWP options the integration sends over the settings websocket (matched by the TWWP device id).
  _twCfg(t) {
    const list = (this._settings && this._settings.twwp) || [];
    return list.find((x) => x.device_id === t.id) || {};
  }

  // Every entity the tab shows, so a change in any of them redraws the panel.
  _twIds(t) {
    const c = this._twCfg(t);
    return [t.heater, ...Object.values(t.ents), c.water_temp, c.outer_temp, c.pv_power, c.power_entity, c.energy_entity, c.enable_switch, c.enable_pv_switch].filter(Boolean);
  }

  _twWater(t) {
    const c = this._twCfg(t), v = c.water_temp ? this._num(c.water_temp) : null;
    if (v !== null) return v;
    const a = (this._state(t.heater) || { attributes: {} }).attributes;
    return a.current_temperature != null && !isNaN(Number(a.current_temperature)) ? Number(a.current_temperature) : null;
  }

  // A power sensor may report kW or MW; the tab shows W.
  _twPowerW(id) {
    const v = this._num(id);
    if (v === null) return null;
    const u = String(((this._state(id) || { attributes: {} }).attributes.unit_of_measurement) || "W").trim();
    return v * (u === "kW" ? 1e3 : u === "MW" ? 1e6 : 1);
  }

  // A target not yet written wins over the value the controller last reported.
  _twTarget(id) {
    const p = this._twp && this._twp[id];
    return p ? p.t : this._num(id);
  }

  // The +/- steps add up on a pending target that is written once, shortly after the last click.
  _twBump(id, dir) {
    const a = (this._state(id) || {}).attributes || {}, step = Number(a.step) || 1;
    const pend = (this._twp = this._twp || {}), e = pend[id] || {};
    const cur = e.t ?? this._num(id);
    if (cur === null) return;
    const t = Math.min(a.max ?? 60, Math.max(a.min ?? 30, Math.round((cur + dir * step) / step) * step));
    if (e.t === t) return;
    clearTimeout(e.timer);
    const fire = () => {
      if (this._wbusy) { pend[id].timer = setTimeout(fire, 200); return; }
      this._write(() => this._hass.callService("number", "set_value", { entity_id: id, value: t }))
        .finally(() => { if (pend[id] && pend[id].t === t) delete pend[id]; this._sig = ""; this._update(); });
    };
    pend[id] = { t, timer: setTimeout(fire, 500) };
    this._sig = ""; this._update();
  }

  // 24 h curve of the water temperature for the overview tile (shares its data with the history when it shows 24 h).
  _twSpark(t) {
    const m = this._twMetrics(t).find((x) => x.k === "water");
    if (!m) return this._sparkSvg(null, BLUE);
    const ser = this._hget(`tws|${m.id}|${m.attr ? "a" : "s"}|24h`, () => this._twLoadSeries(m, "24h"));
    return this._sparkSvg(ser && ser[0] ? ser[0].pts : null, BLUE);
  }

  // Overview tile (panel only): water temperature and program of each heat pump; a click opens the Hot water tab.
  _twKpi(d) {
    const many = d.twwp.length > 1;
    return d.twwp.map((t) => {
      const w = this._twWater(t), prog = this._ok(t.ents.twwp_program) ? this._state(t.ents.twwp_program).state : null;
      const bad = this._on(t.ents.twwp_sensor_problem), state = this._twChipText(t);
      const col = bad ? "#db4437" : PHASE_COLOR[prog] || "var(--secondary-text-color)";
      return `<div class="ktile go" style="--kc:${bad ? col : "#1d9e8f"}" data-act="tab" data-v="warm" role="button" tabindex="0"><div class="kh"><span class="kl">${many ? t.name : this._t("tab_warm")}</span><span class="ki">${lineIcon(bad ? "alert" : "warm")}</span></div>
        <div class="kv"><b>${w === null ? "–" : `${this._fmt(w)}°`}</b></div>${this._twSpark(t)}${state[0] ? `<div class="km" title="${esc(state[2])}"><span class="dot" style="--dc:${col}"></span><span>${esc(state[0])}</span></div>` : ""}</div>`;
    }).join("");
  }

  // Banners for the overview (panel only): a failed sensor, a controller in dry run that would act differently, a failed legionella run.
  _twAlerts(d) {
    const out = [], many = d.twwp.length > 1;
    for (const t of d.twwp) {
      const name = many ? t.name : this._t("tab_warm"), ctl = t.ents.twwp_control;
      if (this._on(t.ents.twwp_sensor_problem)) {
        out.push(["r", "mdi:alert-outline", `${name}: ${this._t("tw_alert_problem")}`, "warm"]);
      } else if (ctl && this._state(ctl) && this._state(ctl).state === "off") {
        const n = this._num(t.ents.twwp_planned);
        if (n !== null && n > 0) out.push(["i", "mdi:eye-outline", `${name}: ${this._t(n === 1 ? "tw_alert_obs_1" : "tw_alert_obs_n", String(n))}`, "warm"]);
      }
      if (this._twLeg(t)?.status === "failed") out.push(["w", "mdi:shield-alert-outline", `${name}: ${this._t("tw_l_failed")}`, "warm"]);
    }
    return out;
  }

  _twAge(iso) {
    const s = iso ? Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000)) : NaN;
    if (isNaN(s)) return "–";
    return s < 90 ? this._t("tw_ago_s", String(s)) : this._t("tw_ago_m", String(Math.round(s / 60)));
  }

  _twRow(label, value, extra = "") {
    return `<div class="f"><span>${label}</span><b ${extra}>${value}</b></div>`;
  }

  // Heating runs in a power curve: the total time above 100 W and, if it is heating at the end, since when.
  _twRuns(pts, end) {
    let heat = 0, run = null, since = null;
    pts.forEach(([t, v], i) => {
      const next = i + 1 < pts.length ? pts[i + 1][0] : end;
      if (v > 100) { if (run === null) run = t; heat += next - t; } else run = null;
    });
    if (run !== null) since = run;
    return { heat, since };
  }

  // Today (calendar day) of one heat pump: heating time, energy and the current heating run, for the main picture.
  async _twLoadToday(t) {
    const c = this._twCfg(t), now = new Date(), start = new Date(now.getFullYear(), now.getMonth(), now.getDate()), t0 = start.getTime() / 1000, t1 = now.getTime() / 1000;
    const wid = c.power_entity, eid = c.energy_entity, ids = [wid].filter(Boolean);
    const out = { t0, t1, heat: null, since: null, kwh: null };
    if (ids.length) {
      const res = await this._hass.callWS({ type: "history/history_during_period", start_time: start.toISOString(), end_time: now.toISOString(),
        entity_ids: ids, minimal_response: true, no_attributes: true, significant_changes_only: false });
      // the state at midnight carries into the day; points before it are cut off
      const clip = (rows) => { let carry = null; const keep = []; for (const r of rows) { if (r[0] < t0) carry = r; else keep.push(r); } return carry ? [[t0, carry[1]], ...keep] : keep; };
      const rows = (id) => clip((res[id] || []).map((p) => [p.lu ?? Date.parse(p.last_updated) / 1000, p.s ?? p.state]).filter(([x]) => !isNaN(x)));
      if (wid) {
        const u = String(((this._state(wid) || { attributes: {} }).attributes.unit_of_measurement) || "W").trim(), k = u === "kW" ? 1e3 : u === "MW" ? 1e6 : 1;
        const pts = rows(wid).map(([x, v]) => [x, Number(v) * k]).filter(([, v]) => !isNaN(v));
        if (pts.length) {
          const r = this._twRuns(pts, t1);
          out.heat = r.heat; out.since = r.since;
          if (!eid) { let wh = 0; pts.forEach(([x, v], i) => { wh += (v * ((i + 1 < pts.length ? pts[i + 1][0] : t1) - x)) / 3600; }); out.kwh = wh / 1000; }
        }
      }
    }
    if (eid) {
      const res = await this._hass.callWS({ type: "recorder/statistics_during_period", start_time: start.toISOString(), end_time: now.toISOString(),
        statistic_ids: [eid], period: "hour", types: ["change"] });
      const u = String(((this._state(eid) || { attributes: {} }).attributes.unit_of_measurement) || "kWh").trim(), k = u === "Wh" ? 1e-3 : u === "MWh" ? 1e3 : 1;
      const ch = (res[eid] || []).map((r) => Number(r.change)).filter((v) => !isNaN(v));
      out.kwh = ch.length ? ch.reduce((x, y) => x + y, 0) * k : null;
    }
    return out;
  }

  _twToday(t) {
    return this._hget(`twt|${t.id}|${new Date().toDateString()}`, () => this._twLoadToday(t));
  }

  // Main picture: the sun with the PV power, the flow into the unit, the unit as one housing and the status beside it.
  // The tank is filled evenly (one sensor in the middle cannot tell the layers apart).
  _twHero(t, i) {
    const c = this._twCfg(t), w = this._twWater(t), today = this._twToday(t);
    const tn = this._num(t.ents.twwp_target_normal), tm = this._num(t.ents.twwp_target_min);
    const pw = c.power_entity ? this._twPowerW(c.power_entity) : null, pv = c.pv_power ? this._twPowerW(c.pv_power) : null;
    const heats = pw !== null && pw > 100, prog = this._ok(t.ents.twwp_program) ? this._state(t.ents.twwp_program).state : null, night = prog === "night";
    const bad = this._on(t.ents.twwp_sensor_problem), outer = c.outer_temp ? this._num(c.outer_temp) : null;
    const col = w === null ? "var(--divider-color)" : tn !== null && w >= tn ? CORAL : tm !== null && w >= tm ? AMBER : BLUE;
    // Fill level: the water temperature on the 30 to 65 degree scale, drawn into the water part of the tank (y 72 to 250).
    const yv = (v) => 72 + (1 - (Math.max(S_LO, Math.min(S_HI, v)) - S_LO) / (S_HI - S_LO)) * 178;
    const lvl = w === null ? 250 : yv(w);
    // The targets as quiet ticks beside the tank: strong once the water has reached them, muted until then.
    let lastY = -1e9;
    const marks = [[tm, "tw_ref_min"], [tn, "tw_ref_n"], [t.ents.twwp_target_pv ? this._num(t.ents.twwp_target_pv) : null, "tw_pv_line"]]
      .filter(([v]) => v !== null).sort((a, b) => b[0] - a[0]).map(([v, k]) => {
        const y = yv(v), ty = Math.max(y + 4, lastY + 14); lastY = ty;
        const hit = w !== null && w >= v, color = hit ? "var(--primary-text-color)" : "var(--secondary-text-color)";
        return `<line x1="117" x2="125" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${color}" stroke-width="2" stroke-linecap="round"/><text x="131" y="${ty.toFixed(1)}" font-size="11" font-weight="${hit ? 600 : 400}" fill="${color}">${this._t(k, this._fmt(v, 0))}</text>`;
      }).join("");
    // Sun or moon sits below the display beside the status lamp: lit while PV power is there, a moon at night.
    const sunOn = pv !== null && pv > 200;
    const scene = night
      ? `<path transform="translate(66,43) scale(.6)" d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" fill="${NIGHT}"/>`
      : `<g opacity="${sunOn ? 1 : 0.4}"><circle cx="73" cy="50" r="3.6" fill="${AMBER}"/><g stroke="${AMBER}" stroke-width="1.5" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map((r) => `<line x1="73" y1="44" x2="73" y2="43" transform="rotate(${r} 73 50)"/>`).join("")}</g></g>`;
    const water = `<rect x="0" y="${lvl.toFixed(1)}" width="112" height="${(250 - lvl).toFixed(1)}"/>`;
    // The value stands on the water without a box: written once in the text colour and once in white, cut to the water.
    // It sits at half height, where the sensor is: the probe beside it marks the measuring point.
    const reading = (color, extra = "") => `<g ${extra}><path d="M0 153 H12" stroke="${color}" stroke-width="3" stroke-linecap="round" fill="none"/><circle cx="16" cy="153" r="5" fill="none" stroke="${color}" stroke-width="2"/><circle cx="16" cy="153" r="1.8" style="fill:${color}"/><text x="62" y="161" text-anchor="middle" font-size="23" font-weight="700" style="fill:${color}">${w === null ? "–" : this._fmt(w) + "°"}</text></g>`;
    const svg = `<svg class="twhsvg ${heats ? "heat" : ""}" viewBox="0 0 300 276" role="img" aria-label="${this._t("tw_tank")} ${w === null ? "" : this._fmt(w) + "°"}">
      <title>${this._t("tw_tank_note")}</title><defs><clipPath id="twc${i}"><rect x="0" y="0" width="112" height="250" rx="22"/></clipPath><clipPath id="tww${i}">${water}</clipPath>
        <linearGradient id="twg${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${col};stop-opacity:.62"/><stop offset="1" style="stop-color:${col};stop-opacity:.95"/></linearGradient>
        <linearGradient id="twr${i}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" style="stop-color:#000;stop-opacity:.1"/><stop offset=".22" style="stop-color:#fff;stop-opacity:.22"/><stop offset=".55" style="stop-color:#fff;stop-opacity:0"/><stop offset="1" style="stop-color:#000;stop-opacity:.16"/></linearGradient>
        <linearGradient id="twh${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--card-background-color)"/><stop offset="1" style="stop-color:color-mix(in srgb, var(--primary-text-color) 13%, var(--card-background-color))"/></linearGradient></defs>
      <g transform="translate(30,18)">
        <ellipse cx="56" cy="254" rx="50" ry="3.5" fill="var(--primary-text-color)" opacity=".1"/>
        <path d="M22 248 h16 l-2 6 h-12 z M74 248 h16 l-2 6 h-12 z" fill="var(--primary-text-color)" opacity=".4"/>
        ${[22, 64].map((x) => `<rect x="${x}" y="-13" width="26" height="18" rx="3" fill="url(#twh${i})" stroke="var(--primary-text-color)" stroke-opacity=".35" stroke-width="1.4"/><rect x="${x - 2}" y="-15" width="30" height="5" rx="2.5" fill="color-mix(in srgb, var(--primary-text-color) 28%, var(--card-background-color))"/>`).join("")}
        ${[[84, CORAL], [222, BLUE]].map(([y, color]) => `<rect x="-11" y="${y}" width="13" height="9" rx="2" fill="${color}"/><rect x="-14" y="${y - 2}" width="5" height="13" rx="1.5" fill="${color}"/>`).join("")}
        <rect width="112" height="250" rx="22" fill="var(--card-background-color)"/>
        <g clip-path="url(#twc${i})">
          <rect x="0" y="66" width="112" height="184" fill="${col}" opacity=".1"/>
          <rect x="0" y="${lvl.toFixed(1)}" width="112" height="${(250 - lvl).toFixed(1)}" fill="url(#twg${i})"/>
          ${heats && lvl < 220 ? [22, 48, 74, 96].map((x, k) => `<circle class="bub" cx="${x}" cy="242" r="${k % 2 ? 2 : 3}" fill="#fff" style="animation-delay:${k * 0.7}s"/>`).join("") : ""}
          <rect x="0" y="0" width="112" height="66" fill="url(#twh${i})"/>
          <rect x="0" y="0" width="112" height="250" fill="url(#twr${i})"/>
        </g>
        <rect width="112" height="250" rx="22" fill="none" stroke="var(--primary-text-color)" stroke-opacity=".3" stroke-width="1.6"/>
        <rect x="-3" y="62" width="118" height="9" rx="3" fill="color-mix(in srgb, var(--primary-text-color) 30%, var(--card-background-color))"/>
        <circle cx="32" cy="33" r="24" fill="color-mix(in srgb, var(--primary-text-color) 82%, var(--card-background-color))"/>
        <g class="fan" fill="var(--card-background-color)" opacity=".75">${[0, 72, 144, 216, 288].map((r) => `<path d="M31 30 C24 26 23 16 31 13 C39 12 40 23 34 30 Z" transform="rotate(${r} 32 33)"/>`).join("")}<circle cx="32" cy="33" r="5"/></g>
        <g fill="none" stroke="var(--card-background-color)" stroke-opacity=".35"><circle cx="32" cy="33" r="21"/><circle cx="32" cy="33" r="14"/><path d="M11 33 H53 M32 12 V54"/></g>
        <rect x="63" y="13" width="41" height="23" rx="4" fill="color-mix(in srgb, var(--primary-text-color) 82%, var(--card-background-color))"/>
        ${this._lk(c.outer_temp, `<text x="83.5" y="29" font-size="12" font-weight="600" text-anchor="middle" style="fill:var(--card-background-color)">${outer === null ? "–" : this._fmt(outer) + "°"}</text>`, "g")}
        ${heats ? `<circle cx="95" cy="50" r="7" fill="${GREEN}" opacity=".22"/>` : ""}<circle cx="95" cy="50" r="3.4" fill="${heats ? GREEN : "var(--divider-color)"}" stroke="var(--primary-text-color)" stroke-opacity=".3"/>
        ${scene}
        ${this._lk(c.water_temp || t.heater, `${reading("var(--primary-text-color)")}${reading("#fff", `clip-path="url(#tww${i})" style="paint-order:stroke" stroke="#000" stroke-opacity=".22" stroke-width="1.6"`)}`, "g")}
        ${marks}
      </g></svg>`;
    // One row per value; a value with an entity opens its dialog and shows a chevron.
    const row = (icon, color, label, value, id) => `<div class="twrw${id ? " lk" : ""}" style="--kc:${color}" ${id ? `role="button" tabindex="0" data-act="more" data-v="${esc(id)}"` : ""}><span class="ic">${this._icon(icon)}</span><span class="l">${label}</span><b>${value}</b><span class="go">${id ? lineIcon("chevron") : ""}</span></div>`;
    const since = heats && today && today.since != null ? this._twFmtDur(Math.max(0, Date.now() / 1000 - today.since)) : null;
    const hpCol = night ? NIGHT : heats ? (prog === "pv" ? GREEN : AMBER) : "#8a8f98";
    // the heating run is only listed once its start is known
    const rows = [
      pw !== null && (!heats || since) ? row(night ? "mdi:weather-night" : "mdi:fan", hpCol, this._t(heats ? "tw_since" : "tw_hp"), heats ? since : this._t("tw_idle")) : "",
      pw !== null ? row("mdi:flash", "#7e57c2", this._t("power"), `${this._fmt(pw, 0)} W`, c.power_entity) : "",
      pv !== null ? row(night ? "mdi:weather-night" : "mdi:weather-sunny", night ? NIGHT : AMBER, this._t("tw_pv_power"), `${this._fmt(pv / 1000)} kW`, c.pv_power) : "",
      today && today.kwh != null ? row("mdi:counter", GREEN, this._t("tw_today_e"), `${this._fmt(today.kwh)} kWh`, c.energy_entity) : "",
      today && today.heat != null ? row("mdi:clock-outline", BLUE, this._t("tw_today_h"), this._twFmtDur(today.heat)) : "",
      outer !== null ? row("mdi:thermometer", "#1d9e8f", this._t("tw_outer_short"), `${this._fmt(outer)} °C`, c.outer_temp) : "",
    ].join("");
    return `<ha-card><div class="h">${this._t("tw_tank")}</div><div class="twhero">${svg}<div class="twside">${rows}</div></div></ha-card>`;
  }

  _twStepper(id, label, unit = "°") {
    const down = !this._ok(id), v = this._twTarget(id);
    return `<div class="f"><span>${label}</span><span class="twstp">
      ${this._btn(`data-act="twstep" data-v="${esc(id)}|-1" aria-label="${esc(this._t("tw_dec", label))}"`, "round", this._icon("mdi:minus"), down)}
      <b>${v === null ? "–" : this._fmt(v, v % 1 ? 1 : 0) + unit}</b>
      ${this._btn(`data-act="twstep" data-v="${esc(id)}|1" aria-label="${esc(this._t("tw_inc", label))}"`, "round", this._icon("mdi:plus"), down)}</span></div>`;
  }

  // The target of one setting as a small tile with its own - and + buttons (the clicks add up in _twBump).
  _twTile(id, label) {
    const down = !this._ok(id), v = this._twTarget(id);
    return `<div class="twt"><small>${label}</small><div class="twstp">
      ${this._btn(`data-act="twstep" data-v="${esc(id)}|-1" aria-label="${esc(this._t("tw_dec", label))}"`, "round", this._icon("mdi:minus"), down)}
      <b>${v === null ? "–" : this._fmt(v, v % 1 ? 1 : 0) + "°"}</b>
      ${this._btn(`data-act="twstep" data-v="${esc(id)}|1" aria-label="${esc(this._t("tw_inc", label))}"`, "round", this._icon("mdi:plus"), down)}</div></div>`;
  }

  // One target as a row: name, -, the value, + (the panel; the card uses the tiles).
  // `compact` (side panel): the bar with the pointer only, the targets stand in the tiles below and the zones are named by tooltips.
  _twScale(t, water, compact = false) {
    const g = (k) => this._num(t.ents[k]), tn = g("twwp_target_normal"), tp = g("twwp_target_pv"), tm = g("twwp_target_min");
    const lo = g("twwp_hyst_low"), hi = g("twwp_hyst_high"), w = water === undefined ? this._twWater(t) : water; // water: null hides the pointer
    if (tn === null || tp === null || tm === null || lo === null || hi === null) return "";
    const pos = (v) => ((Math.max(S_LO, Math.min(S_HI, v)) - S_LO) / (S_HI - S_LO)) * 100;
    const f = (v) => this._fmt(v, v % 1 ? 1 : 0);
    const bounds = [S_LO, tm, tn - lo, tn + hi, S_HI].reduce((o, v) => (o.push(Math.max(o.length ? o[o.length - 1] : S_LO, Math.min(S_HI, v))), o), []);
    const zones = [["tw_z_min", BLUE, .55], ["tw_z_heat", AMBER, .7], ["tw_z_hold", "#8a8f98", .45], ["tw_z_done", GREEN, .55]];
    const bar = zones.map(([key, c, op], k) => (bounds[k + 1] > bounds[k] ? `<i ${compact ? `title="${this._t(key)}" ` : ""}style="width:${(pos(bounds[k + 1]) - pos(bounds[k])).toFixed(2)}%;background:${c};opacity:${op}"></i>` : "")).join("");
    const pw = w === null ? null : pos(w);
    if (compact) {
      const label = [[tm, "tw_m_min"], [tn, "tw_m_n"], [tp, "tw_m_pv"]].map(([v, k]) => this._t(k, f(v))).concat(w === null ? [] : [this._t("tw_nowv", f(w))]).join(", ");
      const ticks = [tm, tn, tp].map((v) => `<i class="tk" style="left:${pos(v).toFixed(2)}%"></i>`).join("");
      const shift = pw === null ? "" : pw > 80 ? "transform:translateX(-90%)" : pw < 20 ? "transform:translateX(-10%)" : "";
      const now = w === null ? "" : `<i class="twpt" style="left:${pw.toFixed(2)}%"></i><span class="twpl" style="left:${pw.toFixed(2)}%;${shift}">${this._t("tw_nowv", f(w))}</span>`;
      // an end of the axis gives way to the current value
      const ends = [[S_LO, "lo", pw !== null && pw < 20], [S_HI, "hi", pw !== null && pw > 80]].filter((e) => !e[2]).map(([v, c]) => `<span class="${c}">${v}°</span>`).join("");
      return `<div class="twsc2 mini" role="img" aria-label="${this._t("tw_reg")}: ${label}"><div class="twbar">${bar}</div>${ticks}${now}<div class="twax">${ends}</div></div>`;
    }
    let prev = -1e9, level = 0;
    const marks = [[tm, "tw_m_min"], [tn, "tw_m_n"], [tp, "tw_m_pv"]].sort((m, n) => m[0] - n[0]).map(([v, k]) => {
      const p = pos(v);
      level = p - prev < 24 ? 1 - level : 0; prev = p;
      return `<i class="tk l${level}" style="left:${p.toFixed(2)}%"></i><span class="lbl l${level}" style="left:${p.toFixed(2)}%">${this._t(k, f(v))}</span>`;
    }).join("");
    const align = pw === null ? "" : pw > 82 ? "transform:translateX(-85%)" : pw < 14 ? "transform:translateX(-15%)" : "";
    const pointer = w === null ? "" : `<i class="twpt" style="left:${pw.toFixed(2)}%"></i><span class="twpl" style="left:${pw.toFixed(2)}%;${align}">${this._t("tw_nowv", f(w))}</span>`;
    const axis = [30, 40, 50, 60, 65].map((v) => `<span style="left:${pos(v).toFixed(2)}%">${v}</span>`).join("");
    const legend = zones.map(([k, c, op]) => `<span><i style="background:${c};opacity:${op + 0.15}"></i>${this._t(k)}</span>`).join("");
    return `<div class="twsc2" role="img" aria-label="${this._t("tw_reg")}"><div class="twbar">${bar}</div>${marks}${pointer}<div class="twax">${axis}</div></div><div class="twlg">${legend}</div>`;
  }

  // What the controller decided, in plain words: [headline, detail, tone, icon]. The numbers come from the targets and the hysteresis.
  _twStatus(t) {
    const r = t.ents.twwp_reason, rs = this._state(r);
    if (!r || !this._ok(r)) return null;
    const g = (k) => this._num(t.ents[k]), tm = g("twwp_target_min"), tn = g("twwp_target_normal"), tp = g("twwp_target_pv"), lo = g("twwp_hyst_low"), hi = g("twwp_hyst_high");
    const f = (v) => (v === null ? "–" : this._fmt(v, v % 1 ? 1 : 0));
    const d = (a, b, sign) => (a === null || b === null ? null : a + sign * b);
    const args = [f(tm), f(tn), f(tp), f(d(tn, lo, -1)), f(d(tn, hi, 1)), f(d(tp, lo, -1)), f(d(tp, hi, 1))];
    // a lock during a run that has begun does not change what the run does
    const leg = this._twLeg(t), state = rs.state === "locked" && leg?.run && !leg.waits ? "legionella" : rs.state;
    let look = { pv: [GREEN, "mdi:white-balance-sunny"], normal: [AMBER, "mdi:fire"], pv_end: [AMBER, "mdi:fire"], minimum: [AMBER, "mdi:snowflake-alert"],
      night: ["#7F77DD", "mdi:weather-night"], target_reached: [GREEN, "mdi:check-circle-outline"], pv_target_reached: [GREEN, "mdi:check-circle-outline"],
      legionella: [LEGIONELLA, "mdi:shield-check-outline"], legionella_end: [LEGIONELLA, "mdi:shield-check-outline"],
      locked: [AMBER, "mdi:timer-sand"], sensor_unavailable: ["#db4437", "mdi:alert-circle-outline"] }[state] || ["#8a8f98", "mdi:pause-circle-outline"];
    // "None" only means that no rule fires inside the hysteresis band: say whether the heat pump is running through it.
    let key = state, detail = args;
    if (key === "none") {
      const c = this._twCfg(t), pw = c.power_entity ? this._twPowerW(c.power_entity) : null;
      const on = pw !== null ? pw > 100 : c.enable_switch && this._state(c.enable_switch) ? this._on(c.enable_switch) : null;
      const prog = this._ok(t.ents.twwp_program) ? this._state(t.ents.twwp_program).state : null, pv = prog === "pv";
      if (on !== null) {
        key = on ? "none_run" : "none_idle";
        detail = [on ? (pv ? args[6] : args[4]) : (pv ? args[5] : args[3])];
        if (on) look = [AMBER, "mdi:fire"];
      }
    }
    if (key === "legionella") return [...this._twLegHead(t, leg), ...look, key];
    if (key === "locked" && leg?.waits) {
      [key, look] = ["legionella_wait", [LEGIONELLA, "mdi:timer-sand"]];
      if (leg.dry) return [this._t("tw_s_legionella_wait"), this._t("tw_l_dry"), ...look, key];
    }
    return [this._t(`tw_s_${key}`), this._t(`tw_x_${key}`, ...detail), look[0], look[1], key];
  }

  // Short state for chips: [label, chip tone, tooltip]. Which program is active is a different question, so the program is added by the caller.
  _twShort(t) {
    if (this._on(t.ents.twwp_sensor_problem)) return [this._t("tw_problem"), "r", this._t("tw_alert_problem")];
    const st = this._twStatus(t);
    if (!st) return null;
    const prog = this._ok(t.ents.twwp_program) ? this._state(t.ents.twwp_program).state : null;
    const k = st[4], text = `${st[0]}. ${st[1]}`;
    if (k === "legionella" && !this._on(t.ents.twwp_control)) return [this._t("tw_dry"), "w", text];
    const [c, tone] = ["pv", "normal", "pv_end", "minimum", "none_run", "legionella"].includes(k) ? ["heats", prog === "pv" ? "g" : k === "minimum" ? "w" : "a"]
      : ["target_reached", "pv_target_reached"].includes(k) ? ["reached", ""]
      : k === "locked" || k === "legionella_wait" ? ["wait", "w"] : k === "night" ? ["night", ""] : k === "sensor_unavailable" ? ["problem", "r"] : ["idle", ""];
    return [this._t(`tw_c_${c}`), tone, text];
  }

  // Chip text "State · Program" (the program alone when it says the same or the state is unknown).
  _twChipText(t) {
    const sh = this._twShort(t), prog = this._ok(t.ents.twwp_program) ? this._state(t.ents.twwp_program).state : null;
    const pt = prog ? this._t(`tw_p_${prog}`) : "";
    if (!sh) return [pt, "", ""];
    return [!pt || prog === "night" || prog === "off" ? sh[0] : `${sh[0]} · ${pt}`, sh[1], sh[2]];
  }

  // Day strip: the program phases of the last 24 hours as one bar, "now" at the right end. The same phase history the chart uses.
  _twDay(t) {
    const pid = t.ents.twwp_program;
    if (!pid) return "";
    const ph = this._hget(`twp|${pid}|24h`, () => this._twLoadPhases(pid, "24h"));
    if (!Array.isArray(ph)) return "";
    const t1 = Date.now() / 1000, t0 = t1 - 86400, pct = (x) => (((Math.max(t0, Math.min(t1, x)) - t0) / 86400) * 100).toFixed(2);
    const bar = ph.flatMap((p) => p.iv.map(([a, b]) => ({ a, b, c: p.color }))).filter((s) => s.b > t0).sort((x, y) => x.a - y.a)
      .map((s) => `<i style="left:${pct(s.a)}%;width:${(pct(s.b) - pct(s.a)).toFixed(2)}%;background:${s.c}"></i>`).join("");
    const hm = (x) => new Date(x * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const ticks = [0, 6, 12, 18].map((h) => `<span style="left:${(h / 24) * 100}%">${hm(t0 + h * 3600)}</span>`).join("") + `<span class="r">${this._t("tw_end")}</span>`;
    const legend = ph.filter((p) => p.iv.some(([a, b]) => b > t0 && b - a > 60)).map((p) => `<span><i style="background:${p.color}"></i>${p.label}</span>`).join("");
    return `<div class="twday" role="img" aria-label="${this._t("tw_day")}"><div class="twdb">${bar}<i class="nowm"></i></div><div class="twdt">${ticks}</div><div class="twlg">${legend}</div></div>`;
  }

  // Head card over the whole width: what the controller decided and why, the releases, and the programs of the last 24 hours.
  _twHead(t) {
    const c = this._twCfg(t), ctl = t.ents.twwp_control, bad = this._on(t.ents.twwp_sensor_problem);
    const pvs = this._ok(t.ents.twwp_pv_status) ? this._state(t.ents.twwp_pv_status).state : null;
    const rs = this._state(t.ents.twwp_reason), at = (rs && rs.attributes) || {}, st = this._twStatus(t);
    const [title, detail, col, icon] = st || [this._twChipText(t)[0] || this._t("tab_warm"), "", "#8a8f98", "mdi:water-boiler"];
    const text = [detail, at.last_run ? `${this._t("tw_checked", this._twAge(at.last_run))}.` : ""].filter(Boolean).join(" ");
    const chip = (tone, inner, tip = "") => `<span class="chip${tone ? ` ${tone}` : ""}"${tip ? ` title="${esc(tip)}"` : ""}>${inner}</span>`;
    const release = (id, key) => (id && this._state(id) ? chip("", this._t(key, this._t(this._on(id) ? "tw_on" : "tw_off"))) : "");
    const chips = [
      bad ? chip("r", this._t("tw_problem"), this._t("tw_alert_problem")) : "",
      ctl && !this._on(ctl) ? chip("w", `${this._icon("mdi:information-outline")}${this._t("tw_ctl_off")}`) : "",
      release(c.enable_switch, "tw_en_normal"),
      release(c.enable_pv_switch, "tw_en_pv"),
      pvs ? chip(pvs === "too_cold" ? "w" : "", this._t(`tw_pv_${pvs}`)) : "",
    ].join("");
    return `<div class="twhead" style="--c:${col}"><div class="twst">${this._icon(icon)}<div><b>${title}</b>${text ? `<span>${text}</span>` : ""}${chips ? `<div class="twchips">${chips}</div>` : ""}</div></div>${this._twDay(t)}</div>`;
  }

  // ---- legionella protection ---------------------------------------------

  // The readings of the legionella protection, null while the function is off (or missing: an older integration).
  _twLeg(t) {
    const e = t.ents, s = this._state(e.twwp_legionella_status);
    if (!this._on(e.twwp_legionella) || !this._ok(e.twwp_legionella_status) || s.state === "off") return null;
    const at = (name) => { const ms = Date.parse(s.attributes[name]); return isNaN(ms) ? null : ms; }; // ms, null when unknown
    const status = s.state, run = status === "heating" || status === "holding", since = at("hold_since"), hold = this._num(e.twwp_legionella_hold);
    const locked = run && this._state(e.twwp_reason)?.state === "locked" && !this._on(this._twCfg(t).enable_switch);
    return {
      status, run, at, dry: !this._on(e.twwp_control),
      // Held back by the minimum pause: nothing heats, and run_since is empty until the run has begun.
      // Water that is hot already counts as held meanwhile; once the program is active, that is an ordinary run.
      waits: locked && (status === "heating" || this._state(e.twwp_program)?.state !== "legionella"),
      cold: status === "too_cold" || this._state(e.twwp_pv_status)?.state === "too_cold",
      temp: this._num(e.twwp_legionella_temp), hold,
      // The last minute is never shown: only the integration knows that the hold is complete. It drops the time after a gap
      // in the readings, and the clock of the browser may be ahead.
      held: status === "holding" && since !== null ? Math.max(0, Math.min((hold ?? Infinity) - 1, Math.floor((Date.now() - since) / 6e4))) : null,
      peak: typeof s.attributes.peak === "number" ? s.attributes.peak : null,
    };
  }

  // Headline and detail of the head card during a run.
  _twLegHead(t, l) {
    const holds = l?.status === "holding", n = (v) => this._fmt(v ?? null, 0);
    const temp = n(this._num(t.ents.twwp_legionella_temp)), hold = n(this._num(t.ents.twwp_legionella_hold));
    if (!this._on(t.ents.twwp_control)) return [this._t(holds ? "tw_s_legionella_hold_dry" : "tw_s_legionella_dry", temp), this._t("tw_l_dry")];
    const left = holds && l.held !== null && l.hold !== null ? Math.max(1, l.hold - l.held) : null;
    return [this._t(holds ? "tw_s_legionella_hold" : "tw_s_legionella", temp),
      left === null ? this._t("tw_x_legionella", temp, hold) : this._t(left === 1 ? "tw_x_legionella_hold_1" : "tw_x_legionella_hold", String(left))];
  }

  // The time zone of Home Assistant, in which the integration counts its days; without a usable one that of the browser.
  _twZone() {
    const timeZone = this._hass.config?.time_zone || undefined;
    try { new Intl.DateTimeFormat("en", { timeZone }); return timeZone; } catch (e) { return undefined; }
  }

  // Whether a moment lies on the calendar day after today.
  _twIsTomorrow(ms) {
    const day = new Intl.DateTimeFormat("en", { timeZone: this._twZone(), year: "numeric", month: "numeric", day: "numeric" });
    const number = (x) => { const p = Object.fromEntries(day.formatToParts(x).map((i) => [i.type, Number(i.value)])); return Date.UTC(p.year, p.month - 1, p.day) / 864e5; };
    return number(ms) - number(Date.now()) === 1;
  }

  // A day in the language of the user; the month as a word where the order of day and month is ambiguous.
  _twDate(ms, year = true) {
    const lang = this._hass.language || "en";
    return new Date(ms).toLocaleDateString(lang, { timeZone: this._twZone(), day: "2-digit", month: lang.startsWith("de") ? "2-digit" : "short", ...(year ? { year: "numeric" } : {}) });
  }

  // When the next run can start by itself, in words. A retry time counts only while it lies ahead.
  _twLegNext(l) {
    if (l.status === "too_cold") return this._t("tw_l_cold");
    const now = Date.now(), due = l.at("next_due"), latest = l.at("latest_start");
    const again = l.status === "ready" || !(l.at("retry_at") > now) ? null : l.at("retry_at");
    if (due !== null && due > Math.max(now, again ?? 0)) return this._t("tw_l_from", this._twDate(due));
    if (l.cold && l.status !== "ready") return this._t("tw_l_cold");
    const day = again === null ? "" : this._twIsTomorrow(again) ? this._t("tw_l_tomorrow") : this._twDate(again);
    if (latest !== null && latest > Math.max(now, again ?? 0)) {
      const until = this._twDate(latest, false);
      return day ? this._t("tw_l_pv_from", day, until) : this._t("tw_l_pv", until);
    }
    return day ? this._t("tw_l_day_from", day) : this._t("tw_l_day");
  }

  // Why the last run failed. A run can reach the temperature and still not hold it long enough.
  _twLegWhy(l) {
    const temp = this._fmt(l.temp, 0);
    if (l.peak === null) return this._t("tw_l_why", temp);
    return l.temp !== null && l.peak >= l.temp ? this._t("tw_l_why_hold", temp, this._fmt(l.hold, 0)) : this._t("tw_l_why_peak", temp, this._fmt(l.peak));
  }

  // Part of the control card: when the water was last hot enough and what comes next, or the run with its progress.
  _twLegionella(t) {
    const l = this._twLeg(t);
    if (!l) return "";
    const row = (key, value) => this._twRow(this._t(key), value);
    const note = (text, color = "var(--primary-text-color)") => `<div class="note" style="color:${color}">${text}</div>`;
    const w = this._twWater(t), temp = this._fmt(l.temp, 0), red = ink("#db4437");
    const pvLeft = l.dry && this._on(this._twCfg(t).enable_pv_switch); // e.g. the control was switched off during a real run
    let chip, rows, bar = "", notes = "";
    if (l.run) {
      const since = l.at("run_since"), holds = l.status === "holding";
      const progress = holds ? (l.held !== null && l.hold ? l.held / l.hold : null) : w !== null && l.temp !== null && !l.waits ? (w - S_LO) / (l.temp - S_LO) : null;
      const tank = row("tw_tank", holds ? (w === null ? "–" : `${this._fmt(w)} °C`) : this._t("tw_l_of", w === null ? "–" : this._fmt(w), temp));
      chip = l.dry ? ["w", "tw_dry"] : l.waits ? ["w", "tw_c_wait"] : ["a", "tw_l_c_run"];
      rows = holds ? (l.held === null ? "" : row("tw_l_held", this._t("tw_l_held_of", String(l.held), this._fmt(l.hold, 0)))) + tank + (l.waits ? row("tw_l_start", this._t("tw_l_pause")) : "")
        : tank + (l.waits ? row("tw_l_start", this._t("tw_l_pause")) : since === null ? "" : row(l.dry ? "tw_l_sim" : "tw_l_since", this._twFmtDur(Math.max(0, Date.now() - since) / 1000)));
      if (progress !== null) {
        const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100);
        bar = `<div class="pbar" role="progressbar" aria-label="${this._t(holds ? "tw_l_held" : "tw_tank")}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%;background:${LEGIONELLA}"></i></div>`;
      }
      if (!pvLeft && (holds || !(l.dry || l.waits))) notes += note(this._t("tw_l_scald"));
      const error = this._state(t.ents.twwp_reason)?.attributes.last_error;
      if (error) notes += note(`${this._t("tw_err")}: ${esc(error)}`, red);
    } else {
      const last = this._ok(t.ents.twwp_legionella_last) ? Date.parse(this._state(t.ents.twwp_legionella_last).state) : NaN, failed = l.status === "failed";
      chip = { ready: ["g", "tw_l_c_ready"], failed: ["r", "tw_l_c_failed"], too_cold: ["w", "tw_c_wait"] }[l.status === "due" && l.cold ? "too_cold" : l.status] || ["w", "tw_l_c_due"];
      rows = (isNaN(last) ? "" : row("tw_l_last", this._twDate(last))) + row(failed ? "tw_l_retry" : "tw_l_next", this._twLegNext(l));
      if (failed) notes += note(this._twLegWhy(l), red);
    }
    if (pvLeft) notes += note(this._t("tw_l_pv_left", temp));
    if (l.dry) notes += note(this._t(l.run ? "tw_l_dry" : "tw_l_dry_start"));
    const id = t.ents[l.run ? "twwp_legionella_cancel" : "twwp_legionella_start"], button = this._state(id);
    return `<section class="twleg${l.run ? " run" : ""}"><div class="lh"><b>${this._t("tw_l")}</b><span class="chip ${chip[0]}">${this._t(chip[1])}</span>${button ? this._btn(`data-act="twleg" data-v="${esc(id)}"`, "setbtn", this._t(l.run ? "tw_l_cancel" : "tw_l_go"), button.state === "unavailable" || (l.dry && !l.run)) : ""}</div>
      <div class="rows">${rows}</div>${bar}${notes}</section>`;
  }

  // Control: the switch (controller on or dry run), the scale with the targets and their buttons, the hysteresis.
  // The decision itself and the program are in the head card above.
  _twControl(t) {
    const ctl = t.ents.twwp_control, ctlOn = this._on(ctl);
    const rs = this._state(t.ents.twwp_reason), at = (rs && rs.attributes) || {};
    const pl = t.ents.twwp_planned, plN = this._num(pl), bad = this._on(t.ents.twwp_sensor_problem);
    const sw = pl && this._state(pl) ? Object.entries(this._state(pl).attributes.switches || {}).map(([e, v]) => `${esc(e)} → ${this._t(v === "on" ? "tw_on" : "tw_off")}`).join("<br>") : "";
    const sw2 = ctl ? `<span class="lb">${this._t("tw_reg_on")}</span><ha-switch aria-label="${this._t('tw_reg')}" data-act="twctl" data-v="${esc(ctl)}" ${ctlOn ? "checked" : ""} ${this._ok(ctl) ? "" : "disabled"}></ha-switch>` : "";
    const tile = (k, l) => (t.ents[k] ? this._twTile(t.ents[k], this._t(l)) : "");
    const lo = this._twTarget(t.ents.twwp_hyst_low), hi = this._twTarget(t.ents.twwp_hyst_high), open = !!this._twHystOpen, f = (v) => this._fmt(v, v % 1 ? 1 : 0);
    const warn = lo !== null && hi !== null && lo + hi < MIN_BAND;
    const hyst = lo !== null && hi !== null ? `<div class="twhy"><span>${this._t("tw_hyst_gap", f(lo), f(hi))}</span>
      <button class="alink" data-act="twhyst" aria-expanded="${open}">${this._t(open ? "tw_done" : "tw_change")}${open ? "" : lineIcon("chevron")}</button></div>
      ${open ? `<div class="rows">${HYSTS.filter(([k]) => t.ents[k]).map(([k, l]) => this._twStepper(t.ents[k], this._t(l), " K")).join("")}</div>` : ""}` : "";
    return `<ha-card><div class="h">${this._t("tw_reg")}<span class="r">${sw2}</span></div>${this._twScale(t, undefined, true)}
      <div class="twts">${tile("twwp_target_min", "tw_t_min")}${tile("twwp_target_normal", "tw_t_normal")}${tile("twwp_target_pv", "tw_t_pv")}</div>${this._twLegionella(t)}${hyst}
      ${warn ? `<div class="note" style="color:${ink("#c98400")}">${this._t("tw_hyst_warn")}</div>` : ""}
      ${plN !== null && plN > 0 ? `<div class="note" style="margin-top:8px">${this._t("tw_planned")}: ${plN}${sw ? `<br>${sw}` : ""}</div>` : ""}
      ${bad ? `<div class="note" style="color:#db4437">${this._t("tw_problem")}</div>` : ""}
      ${at.last_error ? `<div class="note" style="color:#db4437">${this._t("tw_err")}: ${esc(at.last_error)}</div>` : ""}</ha-card>`;
  }

  // Dashboard card section "hotwater": a compact version of the panel tab (water temperature, state, the three targets, 24 h program, controller switch).
  // Empty without a hot water heat pump, so it can sit in a preset.
  _sec_hotwater(d) {
    if (!d || !d.twwp || !d.twwp.length) return "";
    // hotwater: the heat pumps the card config names (device name or water_heater entity), in that order; all without the option.
    let list = d.twwp;
    const want = this._config && this._config.hotwater;
    if (Array.isArray(want) && want.length) {
      const key = (x) => String(x).trim().toLowerCase();
      list = [];
      for (const w of want.map(key)) {
        const t = d.twwp.find((x) => !list.includes(x) && (key(x.heater) === w || key(x.name) === key(esc(w))));
        if (t) list.push(t);
      }
    }
    return list.map((t) => this._twCompact(t, d.twwp.length > 1)).join("");
  }

  _twCompact(t, many) {
    const c = this._twCfg(t), bad = this._on(t.ents.twwp_sensor_problem), w = bad ? null : this._twWater(t); // a failed sensor shows no value anywhere
    const tn = this._num(t.ents.twwp_target_normal), tm = this._num(t.ents.twwp_target_min);
    const pw = c.power_entity ? this._twPowerW(c.power_entity) : null, st = this._twStatus(t);
    const col = w === null ? "var(--divider-color)" : tn !== null && w >= tn ? CORAL : tm !== null && w >= tm ? AMBER : BLUE;
    const lvl = w === null ? 0 : Math.round(((Math.max(S_LO, Math.min(S_HI, w)) - S_LO) / (S_HI - S_LO)) * 100);
    const tank = `<svg class="twmini" viewBox="0 0 48 64" aria-hidden="true"><defs><clipPath id="twm${esc(t.id)}"><rect x="3" y="3" width="42" height="58" rx="13"/></clipPath></defs>
      <rect x="3" y="3" width="42" height="58" rx="13" fill="var(--secondary-background-color)" stroke="var(--primary-text-color)" stroke-opacity=".35" stroke-width="2"/>
      <g clip-path="url(#twm${esc(t.id)})"><rect x="3" y="${(61 - 58 * lvl / 100).toFixed(1)}" width="42" height="${(58 * lvl / 100).toFixed(1)}" fill="${col}" opacity=".85"/></g></svg>`;
    const [ctxt, ctone, ctip] = this._twChipText(t);
    const chip = bad ? `<span class="chip r" title="${esc(this._t("tw_alert_problem"))}">${this._t("tw_problem")}</span>` : ctxt ? `<span class="chip ${ctone}"${ctip ? ` title="${esc(ctip)}"` : ""}>${esc(ctxt)}</span>` : "";
    const sub = bad ? this._t("tw_alert_problem") : [st ? st[0] : "", pw !== null && pw > 100 ? `${this._fmt(pw, 0)} W` : ""].filter(Boolean).join(" · ");
    const ctl = t.ents.twwp_control, ctlOn = this._on(ctl), ctlTxt = this._ok(ctl) ? this._t(ctlOn ? "tw_auto" : "tw_dry") : this._t("tw_ctl_na");
    const tile = (k, l) => (t.ents[k] ? this._twTile(t.ents[k], this._t(l)) : "");
    const on = (k) => shows(this._config, "hotwater_items", k); // hotwater_items: the parts below the temperature (all by default)
    const tiles = on("targets") ? tile("twwp_target_min", "tw_t_min") + tile("twwp_target_normal", "tw_t_normal") + tile("twwp_target_pv", "tw_t_pv") : "";
    return `<ha-card class="twcard">${this._header("mdi:water-boiler", many ? t.name : this._t("sec_hotwater"), chip)}
      <div class="twmain">${tank}<div><div class="twtemp">${w === null ? "–" : `${this._fmt(w)}<small> °C</small>`}</div>${sub ? `<div class="twsub">${esc(sub)}</div>` : ""}</div></div>
      ${on("scale") ? this._twScale(t, w) : ""}
      ${tiles ? `<div class="twts">${tiles}</div>` : ""}
      ${on("day") ? this._twDay(t) : ""}
      ${ctl && on("control") ? `<div class="row"><span>${this._t("tw_reg")}<small class="note"> · ${ctlTxt}</small></span><ha-switch style="margin-left:auto" aria-label="${this._t("tw_reg")}" data-act="twctl" data-v="${esc(ctl)}" ${ctlOn ? "checked" : ""} ${this._ok(ctl) ? "" : "disabled"}></ha-switch></div>` : ""}</ha-card>`;
  }

  // Entity behind one measurement of the history card; `attr` marks the water_heater fallback (its attribute, no statistics).
  _twMetrics(t) {
    const c = this._twCfg(t);
    return [
      { k: "water", icon: "mdi:water-thermometer-outline", label: "tw_m_water", unit: "°", color: BLUE, id: c.water_temp || t.heater, attr: !c.water_temp },
      { k: "power", icon: "mdi:flash", label: "power", unit: " W", color: AMBER, id: c.power_entity },
      { k: "pv", icon: "mdi:weather-sunny", label: "tw_pv_power", unit: " W", color: GREEN, id: c.pv_power },
      { k: "outer", icon: "mdi:thermometer", label: "tw_top", unit: "°", color: CORAL, id: c.outer_temp },
    ].filter((m) => m.id);
  }

  // One curve over the shared history range. Short ranges come from the recorder history, long ones from the statistics;
  // the heating time (power above 100 W) is added up from the raw points before they are thinned out.
  async _twLoadSeries(m, range, prev) {
    const ms = RANGE_MS[range], end = new Date(Date.now() - (prev ? ms : 0)), start = new Date(end.getTime() - ms), long = range === "30d" || range === "1y";
    let pts;
    if (long) {
      if (m.attr) return [];
      const res = await this._hass.callWS({ type: "recorder/statistics_during_period", start_time: start.toISOString(), end_time: end.toISOString(),
        statistic_ids: [m.id], period: range === "1y" ? "day" : "hour", types: ["mean"] });
      pts = (res[m.id] || []).map((r) => [r.start / 1000, Number(r.mean)]);
    } else {
      const res = await this._hass.callWS({ type: "history/history_during_period", start_time: start.toISOString(), end_time: end.toISOString(),
        entity_ids: [m.id], minimal_response: !m.attr, no_attributes: !m.attr, significant_changes_only: false });
      pts = (res[m.id] || []).map((p) => [p.lu ?? Date.parse(p.last_updated) / 1000, m.attr ? Number((p.a || p.attributes || {}).current_temperature) : Number(p.s ?? p.state)]);
    }
    pts = pts.filter(([t, v]) => !isNaN(t) && !isNaN(v));
    if (m.unit === " W") { // a sensor may report kW or MW
      const u = String(((this._state(m.id) || { attributes: {} }).attributes.unit_of_measurement) || "W").trim(), k = u === "kW" ? 1e3 : u === "MW" ? 1e6 : 1;
      if (k !== 1) pts = pts.map(([t, v]) => [t, v * k]);
    }
    const heat = m.k === "power" && !long ? this._twRuns(pts, end.getTime() / 1000).heat : null;
    let out = pts.length ? [{ label: this._t(m.label), color: m.color, pts: this.constructor._down(pts, 360), step: !long && (m.k === "power" || m.k === "pv") }] : [];
    if (prev) out = out.map((x) => ({ ...x, prev: true, label: `${x.label} · ${this._t("prev_period")}`, pts: x.pts.map(([t, v]) => [t + ms / 1000, v]) }));
    out.heat = heat;
    return out;
  }

  // Program phases from the history of the program sensor (not kept as long-term statistics, so only for 24 h and 7 d).
  async _twLoadPhases(pid, range) {
    const end = new Date(), start = new Date(end.getTime() - RANGE_MS[range]);
    const res = await this._hass.callWS({ type: "history/history_during_period", start_time: start.toISOString(), end_time: end.toISOString(),
      entity_ids: [pid], minimal_response: true, no_attributes: true, significant_changes_only: false });
    const rows = (res[pid] || []).map((p) => [p.lu ?? Date.parse(p.last_updated) / 1000, String(p.s ?? p.state)]).filter(([t]) => !isNaN(t));
    const iv = {};
    rows.forEach(([t, st], i) => { (iv[st] = iv[st] || []).push([t, i + 1 < rows.length ? rows[i + 1][0] : end.getTime() / 1000]); });
    return ["pv", "normal", "minimum", "night", "legionella"].map((k) => ({ iv: iv[k] || [], color: PHASE_COLOR[k], label: this._t(`tw_pl_${k}`) }));
  }

  _twFmtDur(s) {
    const m = Math.round(s / 60);
    return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
  }

  // Whether the targets are drawn into the water curve; kept in the browser because it is a matter of taste.
  _twRefsOn() {
    if (this._twRefs === undefined) {
      try { this._twRefs = localStorage.getItem("proxon_fwt_twrefs") !== "0"; } catch (e) { this._twRefs = true; }
    }
    return this._twRefs;
  }

  // The curves of all measurements one below the other on one time axis: water with the targets, power (with the PV power as an
  // area behind it, each on a scale of its own) and the air at the top of the unit with the limit for PV mode.
  _twLanes(t, loaded, refsOn) {
    const c = this._twCfg(t), nf = (v) => this._fmt(v, Math.abs(v) < 100 ? 1 : 0), deg = (v) => `${nf(v)}°`;
    const watt = (v) => (v >= 1000 ? `${this._fmt(v / 1000)} kW` : `${this._fmt(v, 0)} W`);
    const first = (k) => { const e = loaded.find((x) => x.m.k === k); return e && e.s && e.s[0] && e.s[0].pts.length > 1 ? e.s[0] : null; };
    const water = first("water"), power = first("power"), pv = first("pv"), air = first("outer"), tv = (id) => this._num(id);
    const refs = refsOn ? [["twwp_target_pv", "tw_pv_line"], ["twwp_target_normal", "tw_ref_n"], ["twwp_target_min", "tw_ref_min"]]
      .map(([e, l]) => ({ v: tv(t.ents[e]), label: this._t(l, this._fmt(tv(t.ents[e]), 0)) })).filter((r) => r.v !== null) : [];
    const limit = Number(c.pv_min_outer ?? 5);
    return [
      water && { h: 150, axis: true, series: [{ ...water, kind: "line", fmt: deg }], refs },
      (power || pv) && { h: 90, axis: false, series: [
        pv && { ...pv, kind: "area", color: AMBER, short: this._t("tw_short_pv"), fmt: watt },
        power && { ...power, kind: "line", color: "#7e57c2", short: this._t("tw_short_hp"), fmt: watt, energy: true }].filter(Boolean) },
      air && { h: 56, axis: true, series: [{ ...air, kind: "line", fmt: deg }], refs: [{ v: limit, label: this._t("tw_ref_outer", this._fmt(limit, 0)) }] },
    ].filter(Boolean);
  }

  // History card: same range and previous-period switch as the FWT history. "All" (the default) shows every measurement in lanes,
  // the other chips show one measurement with its key figures.
  _twHistory(t) {
    const metrics = this._twMetrics(t);
    if (!metrics.length) return "";
    const range = this._range(), hist = range === "24h" || range === "7d";
    const all = metrics.length > 1 && (this._twMetric === undefined || this._twMetric === "all" || !metrics.some((x) => x.k === this._twMetric));
    const m = all ? null : metrics.find((x) => x.k === this._twMetric) || metrics[0];
    const key = (x, prev) => `tws|${x.id}|${x.attr ? "a" : "s"}|${range}${prev ? "|prev" : ""}`;
    const pid = t.ents.twwp_program, loadedPh = hist && pid ? this._hget(`twp|${pid}|${range}`, () => this._twLoadPhases(pid, range)) : null;
    // the legend names how long each program ran in the shown range
    const t1 = Date.now() / 1000, t0 = t1 - RANGE_MS[range] / 1000;
    const phases = Array.isArray(loadedPh) ? loadedPh.map((ph) => {
      const sec = ph.iv.reduce((n, [a, b]) => n + Math.max(0, Math.min(b, t1) - Math.max(a, t0)), 0);
      return { ...ph, legend: `${ph.label} ${this._twFmtDur(sec)}`, noLegend: sec < 60 };
    }) : [];
    const pm = metrics.find((x) => x.k === "power"), ps = pm && hist ? this._hget(key(pm), () => this._twLoadSeries(pm, range)) : null;
    const emptyNote = `<div class="note">${this._t(range === "30d" || range === "1y" ? "no_stats" : "no_history")}</div>`;
    let body;
    if (all) {
      const loaded = metrics.map((x) => ({ m: x, s: this._hget(key(x), () => this._twLoadSeries(x, range)) }));
      const lanes = loaded.some((e) => e.s === undefined) ? undefined : this._twLanes(t, loaded, this._twRefsOn());
      body = lanes === undefined ? this._skel(TW_H) : lanes.length ? this._laneChart(lanes, { range, phases, H: TW_H }) : emptyNote;
    } else {
      let series = this._hget(key(m), () => this._twLoadSeries(m, range));
      if (this._hcmp && series) {
        const prev = this._hget(key(m, true), () => this._twLoadSeries(m, range, true));
        if (prev) series = [...series, ...prev];
      }
      const tv = (id) => this._num(id);
      const refs = m.k === "water" && this._twRefsOn() ? [["twwp_target_pv", "tw_pv_line"], ["twwp_target_normal", "tw_ref_n"], ["twwp_target_min", "tw_ref_min"]]
        .map(([e, l]) => ({ v: tv(t.ents[e]), label: this._t(l, this._fmt(tv(t.ents[e]), 0)) })).filter((r) => r.v !== null) : [];
      if (series === undefined) body = this._skel(TW_H);
      else if (!series || !series.some((s) => s.pts.length > 1)) body = emptyNote;
      else body = this._chart(series, { range, unit: m.unit, bands: false, phases, refs, energy: m.k === "power", H: TW_H });
    }
    const heat = ps && ps.heat != null && ps.heat > 0 ? `<div class="note">${this._t("tw_heat_time", this._twFmtDur(ps.heat))}</div>` : "";
    const rb = (v, l) => `<button class="vbtn ${range === v ? "a" : ""}" data-act="hrange" data-v="${v}">${l}</button>`;
    const on = this._twRefsOn(), tgt = all || m.k === "water" ? `<button class="vbtn twrefs ${on ? "a" : ""}" data-act="twrefs" aria-pressed="${on}" title="${this._t("tw_refs_tip")}">${this._icon("mdi:target")}${this._t("tw_refs")}</button>` : "";
    const chip = (k, icon, label) => `<button class="vbtn ${(all ? k === "all" : k === m.k) ? "a" : ""}" data-act="twmetric" data-v="${k}">${this._icon(icon)}${label}</button>`;
    const chips = metrics.length > 1 || tgt ? `<div class="mchips" role="group">${metrics.length > 1 ? chip("all", "mdi:chart-multiple", this._t("tw_all")) + metrics.map((x) => chip(x.k, x.icon, this._t(x.label))).join("") : ""}${tgt}</div>` : "";
    const prev = `<button class="vbtn ${this._hcmp && !all ? "a" : ""}" data-act="twcmp" data-v="${all ? metrics[0].k : ""}" aria-pressed="${!!this._hcmp && !all}">${this._icon("mdi:compare-horizontal")}${this._t("prev_period")}</button>`;
    return `<ha-card><div class="h">${this._t("history")}
      <span class="r rng">${prev}<span class="rgrp" role="group">${rb("24h", this._t("hist_24"))}${rb("7d", this._t("hist_7"))}${rb("30d", this._t("hist_30"))}${rb("1y", this._t("hist_365"))}</span></span></div>${chips}${body}${heat}</ha-card>`;
  }

  _twTab(d) {
    const many = d.twwp.length > 1;
    return `<div class="stack">${d.twwp.map((t, i) => `${many ? `<h3 class="twname">${t.name}</h3>` : ""}
      <div class="twc">${this._twHead(t)}<div class="twgrid">
        <div class="tw-hero">${this._twHero(t, i)}</div>
        <div class="tw-op">${this._twControl(t)}</div>
        <div class="tw-hist">${this._twHistory(t)}</div></div></div>`).join("")}</div>`;
  }
}

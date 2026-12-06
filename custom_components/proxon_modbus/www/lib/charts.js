import { BLUE, AMBER, CORAL, RANGE_MS, CHART_H, esc } from "./constants.js";

export class ChartsMethods {
  // ---- history: charts --------------------------------------------------

  // Time labels along the bottom edge for the range; shared by the chart and the lane chart.
  _timeAxis(o, t0, t1, W, H, x) {
    const lang = this._hass.language;
    const ticks = [];
    if (o.range === "24h") for (let i = 0; i <= 4; i++) ticks.push(t0 + ((t1 - t0) * i) / 4);
    else {
      if (o.range === "1y") {
        const every = W < 420 ? 2 : 1;
        const dd = new Date(t0 * 1000); dd.setDate(1); dd.setHours(0, 0, 0, 0); dd.setMonth(dd.getMonth() + 1);
        for (; dd.getTime() / 1000 <= t1; dd.setMonth(dd.getMonth() + every)) ticks.push(dd.getTime() / 1000);
      } else {
        const every = o.range === "7d" ? 1 : W < 420 ? 10 : 5;
        const dd = new Date(t0 * 1000); dd.setHours(24, 0, 0, 0);
        for (; dd.getTime() / 1000 <= t1; dd.setDate(dd.getDate() + every)) ticks.push(dd.getTime() / 1000);
      }
    }
    const tl = (t) => o.range === "24h" ? new Date(t * 1000).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" })
      : o.range === "7d" ? new Date(t * 1000).toLocaleDateString(lang, { weekday: "short" })
        : o.range === "1y" ? new Date(t * 1000).toLocaleDateString(lang, { month: "short" })
        : new Date(t * 1000).toLocaleDateString(lang, { day: "2-digit", month: "2-digit" });
    const xt = ticks.map((t) => `<text class="st" x="${x(t).toFixed(1)}" y="${H - 5}" text-anchor="${x(t) > W - 24 ? "end" : x(t) < 56 ? "start" : "middle"}" style="font-size:12px">${tl(t)}</text>`).join("");
    return xt;
  }

  _chart(allSeries, o) {
    const W = Math.max(260, (this.clientWidth || 680) - 80), H = o.H || CHART_H, pl = 42, pr = 10, pt = 10, pb = 22;
    const lang = this._hass.language;
    const ms = RANGE_MS[o.range] / 1000;
    const t1 = Date.now() / 1000, t0 = t1 - ms;
    // Curves hidden by a click on their name (stat row) leave the plot and the scale; the previous period follows its curve.
    const hidKey = (s) => `${o.key || ""}|${String(s.label).split(" · ")[0]}`;
    const hid = this._hid || {}, def = (this._hdef = this._hdef || {});
    const isHid = (s) => { const k = hidKey(s); def[k] = (o.off0 || []).includes(String(s.label).split(" · ")[0]); return k in hid ? !!hid[k] : def[k]; }; // off0: curves that start hidden
    const series = allSeries.filter((s) => !isHid(s));
    const vals = series.flatMap((s) => s.pts.map((p) => p[1])).concat((o.refs || []).map((r) => r.v)); // reference lines are part of the scale
    if (!vals.length) vals.push(0, 1);
    let mn = Math.min(...vals), mx = Math.max(...vals);
    const raw = Math.max(1e-6, mx - mn, Math.abs(mx) * 0.05) / 3, p10 = 10 ** Math.floor(Math.log10(raw)), f = raw / p10;
    const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p10;
    let lo = Math.floor(mn / step) * step, hi = Math.ceil(mx / step) * step;
    if (hi - lo < step * 2) hi = lo + step * 2;
    const x = (t) => pl + ((t - t0) / (t1 - t0)) * (W - pl - pr);
    const y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
    const dec = step < 1 ? 1 : 0;
    let grid = "";
    for (let v = lo; v <= hi + step / 2; v += step) {
      const zero = Math.abs(v) < step / 1e6; // the zero line is drawn stronger
      grid += `<line x1="${pl}" x2="${W - pr}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" ${zero ? 'stroke="var(--secondary-text-color)" stroke-width="1" opacity=".55"' : `stroke="var(--divider-color)" stroke-width=".6" opacity="${o.soft ? ".7" : "1"}"`}/>
        <text class="st" x="${pl - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" style="font-size:12px">${v.toLocaleString(lang, { minimumFractionDigits: dec, maximumFractionDigits: dec })}</text>`;
    }
    const xt = this._timeAxis(o, t0, t1, W, H, x);
    const bands = o.bands ? ((this._hp() || {}).iv || []).map(([a, b]) => {
      const s0 = Math.max(a, t0), s1 = Math.min(b, t1);
      return s1 > s0 ? `<rect x="${x(s0).toFixed(1)}" y="${pt}" width="${Math.max(1, x(s1) - x(s0)).toFixed(1)}" height="${H - pt - pb}" fill="#3fa660" opacity=".14"/>` : "";
    }).join("") : "";
    const byBands = (o.bypass || []).map(([a, b]) => {
      const s0 = Math.max(a, t0), s1 = Math.min(b, t1);
      return s1 > s0 ? `<rect x="${x(s0).toFixed(1)}" y="${pt}" width="${Math.max(1, x(s1) - x(s0)).toFixed(1)}" height="${H - pt - pb}" fill="${BLUE}" opacity=".13"/>` : "";
    }).join("");
    // Phases (o.phases: [{ iv: [[from, to]], color, label }]) as coloured bands behind the curves.
    const phaseBands = (o.phases || []).map((ph) => ph.iv.map(([a, b]) => {
      const s0 = Math.max(a, t0), s1 = Math.min(b, t1);
      return s1 > s0 ? `<rect x="${x(s0).toFixed(1)}" y="${pt}" width="${Math.max(1, x(s1) - x(s0)).toFixed(1)}" height="${H - pt - pb}" fill="${ph.color}" opacity=".2"/>` : "";
    }).join("")).join("");
    // Reference lines (o.refs: [{ v, label }]), for example targets, dashed with their label at the right edge.
    // The label sits above its line, or below it when the line is at the top edge (it would be cut off there).
    // Labels top to bottom; one that would sit on the label above it moves down below that one.
    let lastLy = -1e9;
    const refLines = [...(o.refs || [])].sort((m, n) => n.v - m.v).map((r) => {
      const ry = y(r.v), ly = Math.max(ry - 4 < pt + 9 ? ry + 13 : ry - 4, lastLy + 13); lastLy = ly;
      return `<line x1="${pl}" x2="${W - pr}" y1="${ry.toFixed(1)}" y2="${ry.toFixed(1)}" stroke="var(--secondary-text-color)" stroke-width="1" stroke-dasharray="4 4" opacity=".75"/>
      <text class="st" x="${W - pr - 2}" y="${ly.toFixed(1)}" text-anchor="end" style="font-size:12px;paint-order:stroke;stroke:var(--card-background-color);stroke-width:3px">${r.label}</text>`;
    }).join("");
    const lines = series.map((s) => `<polyline fill="none" stroke="${s.color}" stroke-width="${s.prev ? 1.4 : 1.8}" ${s.prev ? 'stroke-dasharray="5 4" opacity=".55"' : ""} stroke-linejoin="round" points="${(s.step ? this.constructor._stairs(s.pts) : s.pts).map(([t, v]) => `${x(t).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}"/>`).join("");
    // curves with their own stat row are named there; the legend keeps only the rest (previous period, bands)
    const legend = series.filter((s) => s.prev || !s.pts.length).map((s) => `<span><i style="background:${s.color}"></i>${s.label}</span>`).join("");
    const showBands = o.bands && this._hp() && this._hp().iv.length;
    // min / max / mean per curve (for power additionally the energy as the integral of the curve)
    const nf = (v) => v.toLocaleString(lang, { maximumFractionDigits: Math.abs(v) < 100 ? 1 : 0 });
    const statRows = allSeries.filter((s) => s.pts.length && !s.prev).map((s) => {
      const v = s.pts.map((p) => p[1]), off = isHid(s), now = this._nowVal(s);
      return `<div class="hst tg ${off ? "off" : ""}" role="button" tabindex="0" aria-pressed="${!off}" data-act="ser" data-v="${esc(hidKey(s))}"><span class="n"><i style="background:${s.color}"></i>${s.label}</span><span class="v"><b>${now === null ? "–" : nf(now) + o.unit}</b></span><span class="v"><b>${nf(Math.min(...v))}${o.unit}</b></span><span class="v"><b>${nf(Math.max(...v))}${o.unit}</b></span><span class="v"><b>${nf(v.reduce((a, b) => a + b, 0) / v.length)}${o.unit}</b></span></div>`;
    }).join("");
    const statHead = statRows ? `<div class="hst hh"><span class="n"></span><span class="v">${this._t("r_now")}</span><span class="v">${this._t("st_min")}</span><span class="v">${this._t("st_max")}</span><span class="v">Ø</span></div>` : "";
    const ci = this._addChart({ W, H, pl, pr, pt, pb, t0, t1, lo, hi, series, unit: o.unit, range: o.range, x, y, phases: o.phases || [] });
    return `<div class="chw"><svg class="ch" data-ci="${ci}" style="max-width:100%;height:auto;touch-action:pan-y" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${this._t("history")}">
      ${bands}${byBands}${phaseBands}${grid}${refLines}${lines}${xt}<line class="xl" y1="${pt}" y2="${H - pb}" stroke="var(--secondary-text-color)" stroke-width="1" stroke-dasharray="3 3" style="display:none"/><g class="xd"></g>
      <rect class="ov" x="${pl}" y="${pt}" width="${W - pl - pr}" height="${H - pt - pb}" fill="transparent"/></svg><div class="tip" style="display:none"></div></div>
      <div class="legend">${legend}${(o.phases || []).filter((ph) => ph.iv.length && !ph.noLegend).map((ph) => `<span><i style="background:${ph.color};opacity:.5"></i>${ph.legend || ph.label}</span>`).join("")}${showBands ? `<span><i style="background:#3fa660;opacity:.4"></i>${this._t("hp_runs")}</span>` : ""}${o.bypass && o.bypass.length ? `<span><i style="background:${BLUE};opacity:.4"></i>${this._t("bypass_active_t")}</span>` : ""}</div>
      ${this._statBlock(allSeries.filter((s) => s.pts.length && !s.prev).map((s) => ({ key: hidKey(s), label: s.label, color: s.color, off: isHid(s) })), statHead, statRows)}`;
  }

  // Key figures under a chart, one row per curve (now, min, max, mean). Collapsible: folded, only the curve names remain as
  // small switches (still clickable to hide a curve). items: [{ key, label, color, off }].
  _statBlock(items, head, rows) {
    if (!items.length) return "";
    const open = this._hstOpen !== false;
    const btn = `<button class="lnk twhyb" data-act="hsts" aria-expanded="${open}">${this._icon(open ? "mdi:chevron-up" : "mdi:chevron-down")}${this._t("measure")}</button>`;
    if (open) return `<div class="hstt">${btn}</div><div class="hsts" style="--c:4">${head}${rows}</div>`;
    const chips = items.map((s) => `<span class="tg ${s.off ? "off" : ""}" role="button" tabindex="0" aria-pressed="${!s.off}" data-act="ser" data-v="${esc(s.key)}"><i style="background:${s.color}"></i>${s.label}</span>`).join("");
    return `<div class="hstt">${btn}</div><div class="legend hlg">${chips}</div>`;
  }

  // Several measurements one below the other (lanes) on one shared time axis, one crosshair and one tooltip.
  // lanes: [{ h, axis, series: [{ label, short, color, pts, kind: "line" | "area", fmt, energy }], refs }]. A lane with an axis has a
  // common scale with grid and numbers; a lane without one gives each curve a scale of its own (told apart by colour and name only).
  _laneChart(lanes, o) {
    const W = Math.max(260, (this.clientWidth || 680) - 80), pl = 42, pr = 10, pt = 8, pb = 22, gap = o.gap ?? 8, lang = this._hass.language;
    const t1 = Date.now() / 1000, t0 = t1 - RANGE_MS[o.range] / 1000;
    const x = (t) => pl + ((t - t0) / (t1 - t0)) * (W - pl - pr);
    if (o.H) { // a fixed total height: the lanes share it in proportion
      const k = (o.H - pt - pb - gap * (lanes.length - 1)) / lanes.reduce((n, l) => n + l.h, 0);
      lanes.forEach((l) => { l.h = Math.round(l.h * k); });
    }
    const plot = lanes.reduce((n, l) => n + l.h, 0) + gap * (lanes.length - 1), H = pt + plot + pb;
    const nf = (v) => v.toLocaleString(lang, { maximumFractionDigits: Math.abs(v) < 100 ? 1 : 0 });
    let top = pt, grid = "", body = "", sep = "", gaps = "", titles = "";
    const flat = [], rowsAll = [];
    // Curves hidden by a click on their row leave the lane and its scale (the key keeps same-named curves of two lanes apart).
    const hidKey = (s) => `${o.key || ""}|${s.hkey ?? s.label}`, hid = this._hid || {}, isHid = (s) => !!hid[hidKey(s)];
    lanes.forEach((lane, li) => {
      const lt = top, bot = top + lane.h, all = lane.series.filter((s) => s.pts.length && !isHid(s)); // lt: the top of this lane, kept for the scale functions
      if (li) gaps += `<rect x="${pl}" y="${(top - gap).toFixed(1)}" width="${W - pl}" height="${gap}" fill="var(--card-background-color)"/>`;
      if (lane.title) titles += `<text x="${pl + 6}" y="${(lt + 12).toFixed(1)}" font-size="11" font-weight="500" fill="var(--secondary-text-color)" style="paint-order:stroke;stroke:var(--card-background-color);stroke-width:3px">${lane.title}</text>`;
      if (li) sep += `<line x1="${pl}" x2="${W - pr}" y1="${(top - gap / 2).toFixed(1)}" y2="${(top - gap / 2).toFixed(1)}" stroke="var(--divider-color)" stroke-width=".8"/>`;
      let ys = null;
      if (lane.axis) {
        const vals = all.flatMap((s) => s.pts.map((p) => p[1])).concat((lane.refs || []).map((r) => r.v));
        if (!vals.length) vals.push(0, 1);
        const mn = Math.min(...vals), mx = Math.max(...vals), raw = Math.max(1e-6, mx - mn, Math.abs(mx) * 0.05) / (lane.h >= 90 ? 3 : 2), p10 = 10 ** Math.floor(Math.log10(raw)), f = raw / p10;
        const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p10;
        let lo = Math.floor(mn / step) * step, hi = Math.ceil(mx / step) * step;
        if (hi - lo < step * 2) hi = lo + step * 2;
        ys = (v) => lt + (1 - (v - lo) / (hi - lo)) * lane.h;
        const dec = step < 1 ? 1 : 0;
        for (let v = lo; v <= hi + step / 2; v += step) {
          const zero = Math.abs(v) < step / 1e6;
          grid += `<line x1="${pl}" x2="${W - pr}" y1="${ys(v).toFixed(1)}" y2="${ys(v).toFixed(1)}" ${zero ? 'stroke="var(--secondary-text-color)" stroke-width="1" opacity=".55"' : 'stroke="var(--divider-color)" stroke-width=".6"'}/>
            <text class="st" x="${pl - 6}" y="${(ys(v) + 4).toFixed(1)}" text-anchor="end" style="font-size:12px">${v.toLocaleString(lang, { minimumFractionDigits: dec, maximumFractionDigits: dec })}</text>`;
        }
        grid += (lane.refs || []).map((r) => `<line x1="${pl}" x2="${W - pr}" y1="${ys(r.v).toFixed(1)}" y2="${ys(r.v).toFixed(1)}" stroke="var(--secondary-text-color)" stroke-width="1" stroke-dasharray="4 4" opacity=".75"/>
          <text class="st" x="${W - pr - 2}" y="${(ys(r.v) - 4 < lt + 9 ? ys(r.v) + 13 : ys(r.v) - 4).toFixed(1)}" text-anchor="end" style="font-size:12px">${r.label}</text>`).join("");
        lane.y = ys;
      } else {
        grid += `<line x1="${pl}" x2="${W - pr}" y1="${bot.toFixed(1)}" y2="${bot.toFixed(1)}" stroke="var(--secondary-text-color)" stroke-width="1" opacity=".55"/>`; // own scale from zero: the bottom is the zero line
      }
      all.forEach((s, k) => {
        let y = ys;
        if (!y) { // its own scale: from zero to a little above its own maximum
          const mx = Math.max(1e-6, ...s.pts.map((p) => p[1])) * 1.12;
          y = (v) => bot - (Math.max(0, v) / mx) * lane.h;
          if (s.short) grid += `<text class="st" x="${pl - 6}" y="${(bot - 4 - k * 13).toFixed(1)}" text-anchor="end" style="font-size:12px;fill:${s.color}">${s.short}</text>`;
        }
        // calmer drawing: a centred moving average over the curve (the figures in the table keep the raw values)
        const draw = s.step ? this.constructor._stairs(s.pts) : s.smooth ? this.constructor._smooth(s.pts, s.smooth) : s.pts;
        const pts = draw.map(([t, v]) => `${x(t).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
        if (s.kind === "area" && s.pts.length > 1) {
          body += `<polygon points="${x(s.pts[0][0]).toFixed(1)},${bot.toFixed(1)} ${pts} ${x(s.pts[s.pts.length - 1][0]).toFixed(1)},${bot.toFixed(1)}" fill="${s.color}" opacity=".35"/>`;
        }
        body += `<polyline fill="none" stroke="${s.color}" stroke-width="${s.kind === "area" ? 1.2 : o.soft ? 1.5 : 1.8}" stroke-linejoin="round" points="${pts}"/>`;
        flat.push({ ...s, y });
      });
      rowsAll.push(...lane.series.filter((s) => s.pts.length));
      top = bot + gap;
    });
    const phaseBands = (o.phases || []).map((ph) => ph.iv.map(([a, b]) => {
      const s0 = Math.max(a, t0), s1 = Math.min(b, t1);
      return s1 > s0 ? `<rect x="${x(s0).toFixed(1)}" y="${pt}" width="${Math.max(1, x(s1) - x(s0)).toFixed(1)}" height="${plot}" fill="${ph.color}" opacity="${o.soft ? ".1" : ".18"}"/>` : "";
    }).join("")).join("");
    const legend = (o.phases || []).filter((ph) => ph.iv.length && !ph.noLegend).map((ph) => `<span><i style="background:${ph.color};opacity:.5"></i>${ph.legend || ph.label}</span>`).join("");
    // min / max / mean per curve; the energy as the integral of a power curve
    const rows = rowsAll.map((s) => {
      const v = s.pts.map((p) => p[1]), off = isHid(s);
      return `<div class="hst tg ${off ? "off" : ""}" role="button" tabindex="0" aria-pressed="${!off}" data-act="ser" data-v="${esc(hidKey(s))}"><span class="n"><i style="background:${s.color}"></i>${s.label}</span><span class="v"><b>${this._nowVal(s) === null ? "–" : s.fmt(this._nowVal(s))}</b></span><span class="v"><b>${s.fmt(Math.min(...v))}</b></span><span class="v"><b>${s.fmt(Math.max(...v))}</b></span><span class="v"><b>${s.fmt(v.reduce((a, b) => a + b, 0) / v.length)}</b></span></div>`;
    }).join("");
    const head = rows ? `<div class="hst hh"><span class="n"></span><span class="v">${this._t("r_now")}</span><span class="v">${this._t("st_min")}</span><span class="v">${this._t("st_max")}</span><span class="v">Ø</span></div>` : "";
    const ci = this._addChart({ W, H, pl, pr, pt, pb, t0, t1, lo: 0, hi: 0, series: flat, unit: "", range: o.range, x, y: (lanes[0] && lanes[0].y) || (() => pt), phases: o.phases || [] });
    return `<div class="chw"><svg class="ch" data-ci="${ci}" style="max-width:100%;height:auto;touch-action:pan-y" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${this._t("history")}">
      ${phaseBands}${gaps}${grid}${sep}${body}${titles}${this._timeAxis(o, t0, t1, W, H, x)}<line class="xl" y1="${pt}" y2="${H - pb}" stroke="var(--secondary-text-color)" stroke-width="1" stroke-dasharray="3 3" style="display:none"/><g class="xd"></g>
      <rect class="ov" x="${pl}" y="${pt}" width="${W - pl - pr}" height="${plot}" fill="transparent"/></svg><div class="tip" style="display:none"></div></div>
      <div class="legend">${legend}</div>
      ${this._statBlock(rowsAll.map((s) => ({ key: hidKey(s), label: s.label, color: s.color, off: isHid(s) })), head, rows)}`;
  }

  // Hover / touch tooltip for bar charts and sparklines: elements with data-tip="title|value".
  _bindTips() {
    for (const box of this.shadowRoot.querySelectorAll(".chw")) {
      if (!box.querySelector("[data-tip]")) continue;
      const svg = box.querySelector("svg"), tip = box.querySelector(".tip");
      if (svg._tipOff) svg._tipOff(); // the node survived the refresh: drop the listeners bound to the old data
      const hide = () => { tip.style.display = "none"; };
      const move = (ev) => {
        const el = ev.target.closest && ev.target.closest("[data-tip]");
        if (!el) return hide();
        const [h, v] = el.getAttribute("data-tip").split("|");
        // getAttribute returns decoded text: build nodes instead of re-parsing it as markup
        const hb = document.createElement("b"), vd = document.createElement("div");
        hb.textContent = h; vd.textContent = v;
        tip.replaceChildren(hb, vd);
        tip.style.display = "block";
        const r = box.getBoundingClientRect(), px = ev.clientX - r.left;
        tip.style.left = `${Math.max(0, Math.min(r.width - tip.offsetWidth, px + 12))}px`;
      };
      svg.addEventListener("pointermove", move);
      svg.addEventListener("pointerdown", move);
      svg.addEventListener("pointerleave", hide);
      svg._tipOff = () => { svg.removeEventListener("pointermove", move); svg.removeEventListener("pointerdown", move); svg.removeEventListener("pointerleave", hide); };
    }
  }

  // Remember the geometry of the chart being built; returns its index (the svg carries it as data-ci). Every chart of
  // a render gets its own entry, so several charts on one page each keep their crosshair and tooltip.
  _addChart(m) {
    this._cm = m; // the most recent one, for code that only looks at a single chart
    return (this._cms = this._cms || []).push(m) - 1;
  }

  _bindChart() {
    for (const svg of this.shadowRoot.querySelectorAll("svg.ch")) this._bindOneChart(svg, (this._cms || [])[Number(svg.getAttribute("data-ci"))]);
  }

  _bindOneChart(svg, m) {
    if (svg._chOff) svg._chOff(); // the node survived the refresh: drop the listeners bound to the old data
    if (!m) return;
    const tip = svg.parentElement.querySelector(".tip"), xl = svg.querySelector(".xl"), xd = svg.querySelector(".xd");
    const lang = this._hass.language;
    const hide = () => { xl.style.display = "none"; xd.innerHTML = ""; tip.style.display = "none"; };
    const move = (ev) => {
      const r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) * (m.W / r.width);
      if (px < m.pl || px > m.W - m.pr) return hide();
      const t = m.t0 + ((px - m.pl) / (m.W - m.pl - m.pr)) * (m.t1 - m.t0);
      const rows = m.series.map((s) => {
        let best = null;
        if (s.step) { for (const p of s.pts) if (p[0] <= t) best = p; return best ? { s, p: best } : null; } // a staircase holds its value until the next change
        for (const p of s.pts) if (best === null || Math.abs(p[0] - t) < Math.abs(best[0] - t)) best = p;
        return best && Math.abs(best[0] - t) < (m.t1 - m.t0) / 8 ? { s, p: best } : null;
      }).filter(Boolean);
      if (!rows.length) return hide();
      const held = rows.every((r) => r.s.step), tt = held ? t : rows[0].p[0], fx = m.x(tt); // staircase curves follow the cursor
      xl.setAttribute("x1", fx); xl.setAttribute("x2", fx); xl.style.display = "";
      xd.innerHTML = rows.map(({ s, p }) => `<circle cx="${fx}" cy="${(s.y || m.y)(p[1])}" r="3.5" fill="${s.color}" stroke="var(--card-background-color)" stroke-width="1.5"/>`).join("");
      const when = new Date(tt * 1000);
      const wl = m.range === "24h" ? when.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" })
        : m.range === "1y" ? when.toLocaleDateString(lang, { day: "2-digit", month: "2-digit", year: "numeric" })
          : when.toLocaleString(lang, { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
      const phase = (m.phases || []).find((ph) => ph.iv.some(([a, b]) => t >= a && t <= b));
      tip.innerHTML = `<b>${wl}</b>${rows.map(({ s, p }) => `<div><i style="background:${s.color}"></i>${s.label} <b>${s.fmt ? s.fmt(p[1]) : `${p[1].toLocaleString(lang, { maximumFractionDigits: 1 })}${m.unit}`}</b></div>`).join("")}${phase ? `<div><i style="background:${phase.color};opacity:.6"></i>${phase.label}</div>` : ""}`;
      tip.style.display = "block";
      const left = (fx / m.W) * r.width;
      tip.style.left = `${Math.max(0, Math.min(r.width - tip.offsetWidth, left + 12))}px`;
    };
    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerdown", move);
    svg.addEventListener("pointerleave", hide);
    svg._chOff = () => { svg.removeEventListener("pointermove", move); svg.removeEventListener("pointerdown", move); svg.removeEventListener("pointerleave", hide); };
  }

  // Bars per bucket (hour / day / month by range) for one key, optionally with the mean outdoor temperature as a line.
  _barChart(rows, { key, label, color, unit, range, out, ref, stamp }) {
    const lang = this._hass.language, data = rows.filter((m) => m[key] !== undefined);
    if (!data.length) return `<div class="note">${this._t("no_stats")}</div>`;
    const W = Math.max(260, (this.clientWidth || 680) - 80), H = 260, pl = 36, pr = out ? 34 : 10, pt = 12, pb = 22;
    const vals = data.map((m) => m[key]), max = Math.max(1, Math.ceil(Math.max(...vals) * 1.05));
    const outs = out ? data.filter((m) => m.out !== undefined).map((m) => m.out) : [];
    const oLo = outs.length ? Math.floor(Math.min(...outs) - 1) : 0, oHi = outs.length ? Math.ceil(Math.max(...outs) + 1) : 1;
    const slot = (W - pl - pr) / data.length, bw = Math.max(3, Math.min(46, slot * 0.62));
    const X = (i) => pl + slot * (i + 0.5), Y = (v) => pt + (1 - v / max) * (H - pt - pb), Yo = (v) => pt + (1 - (v - oLo) / Math.max(1, oHi - oLo)) * (H - pt - pb);
    const dt = (t, o) => new Date(t * 1000).toLocaleDateString(lang, o), tm = (t) => new Date(t * 1000).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" });
    const short = (t) => range === "24h" ? tm(t) : range === "7d" ? dt(t, { weekday: "short" }) : range === "1y" ? dt(t, { month: "short" }) : dt(t, { day: "2-digit", month: "2-digit" });
    const full = (t) => range === "24h" ? `${dt(t, { weekday: "short" })} ${tm(t)}` : range === "1y" ? dt(t, { month: "long", year: "numeric" }) : dt(t, { weekday: "short", day: "2-digit", month: "2-digit" });
    const fmt = (v) => v.toLocaleString(lang, { maximumFractionDigits: v < 10 ? 1 : 0 });
    const age = this._num(this._d.central.filter_age_days), chg = age === null || range !== "1y" ? null : Date.now() / 1000 - age * 86400;
    // The last bar is still growing while its hour / day / month has not ended yet.
    const last = data[data.length - 1], lastEnd = range === "1y" ? new Date(new Date(last.t * 1000).getFullYear(), new Date(last.t * 1000).getMonth() + 1, 1).getTime() / 1000 : last.t + (range === "24h" ? 3600 : 86400);
    const growing = lastEnd > Date.now() / 1000;
    const bars = data.map((m, i) => {
      const v = m[key], part = growing && i === data.length - 1, f = chg !== null && chg >= m.t && (i + 1 >= data.length || chg < data[i + 1].t);
      return `<rect x="${(X(i) - bw / 2).toFixed(1)}" y="${Y(v).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, H - pb - Y(v)).toFixed(1)}" rx="3" fill="${color}" opacity="${part ? ".4" : ".8"}"${part ? ` stroke="${color}" stroke-dasharray="4 3"` : ""}/>
        <rect x="${(X(i) - slot / 2).toFixed(1)}" y="${pt}" width="${slot.toFixed(1)}" height="${H - pt - pb}" fill="transparent" data-tip="${full(m.t)}|${fmt(v)} ${unit}${m.starts !== undefined && key === "h" ? ` · ${Math.round(m.starts)} ${this._t("y_starts")}` : ""}${m.out !== undefined && out ? ` · Ø ${m.out.toLocaleString(lang, { maximumFractionDigits: 1 })} °C` : ""}"/>
        ${f ? `<g><title>${this._t("y_filter")}</title><circle cx="${X(i).toFixed(1)}" cy="${H - pb}" r="4.5" fill="var(--card-background-color)" stroke="${CORAL}" stroke-width="1.6"/></g>` : ""}`;
    }).join("");
    const gl = [0, 1, 2, 3].map((i) => `<line x1="${pl}" x2="${W - pr}" y1="${(pt + ((H - pt - pb) * i) / 3).toFixed(1)}" y2="${(pt + ((H - pt - pb) * i) / 3).toFixed(1)}" stroke="var(--divider-color)" stroke-width=".6"/>
      <text class="st" x="${pl - 6}" y="${(pt + ((H - pt - pb) * i) / 3 + 4).toFixed(1)}" text-anchor="end" style="font-size:12px">${max < 6 ? (max * (1 - i / 3)).toLocaleString(lang, { maximumFractionDigits: 1 }) : Math.round(max * (1 - i / 3))}</text>
      ${outs.length ? `<text class="st" x="${W - pr + 6}" y="${(pt + ((H - pt - pb) * i) / 3 + 4).toFixed(1)}" style="font-size:12px">${Math.round(oHi - ((oHi - oLo) * i) / 3)}°</text>` : ""}`).join("");
    const every = Math.ceil(data.length / (range === "1y" ? (W < 420 ? 6 : 12) : W < 420 ? 4 : 8));
    const xt = data.map((m, i) => i % every === 0 ? `<text class="st" x="${X(i).toFixed(1)}" y="${H - 5}" text-anchor="middle" style="font-size:12px">${short(m.t)}</text>` : "").join("");
    const pts = outs.length ? data.map((m, i) => m.out === undefined ? null : `${X(i).toFixed(1)},${Yo(m.out).toFixed(1)}`).filter(Boolean).join(" ") : "";
    const sum = vals.reduce((a, b) => a + b, 0), starts = data.reduce((a, m) => a + (m.starts || 0), 0);
    return `<div class="chw"><svg style="max-width:100%;height:auto" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${this._t(label)}">${gl}${bars}
      ${pts ? `<polyline fill="none" stroke="#7e57c2" stroke-width="1.8" stroke-linejoin="round" points="${pts}"/>` : ""}${xt}</svg><div class="tip" style="display:none"></div></div>
      <div class="legend"><span><i style="background:${color}"></i>${this._t(label)} (${unit})</span>${outs.length ? `<span><i style="background:#7e57c2"></i>${this._t("outside")} (°C)</span>` : ""}
      ${chg !== null && chg >= data[0].t ? `<span><i style="background:none;border:2px solid ${CORAL}"></i>${this._t("y_filter")}</span>` : ""}
      ${growing ? `<span><i style="background:${color};opacity:.4"></i>${this._t("ongoing")}</span>` : ""}${stamp ? `<span>${this._t("asof")} ${tm(stamp / 1000)}</span>` : ""}
      <span>Σ ${fmt(sum)} ${unit}${key === "h" && starts ? ` · ${Math.round(starts)} ${this._t("y_starts")}` : ""} · Ø ${fmt(sum / data.length)} ${unit}/${this._t(range === "24h" ? "per_h" : range === "1y" ? "per_m" : "per_d")}</span></div>${ref || ""}`;
  }

}

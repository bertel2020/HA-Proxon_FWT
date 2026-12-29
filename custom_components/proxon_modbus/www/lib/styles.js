import { UI_ACTS } from "./constants.js";

// Panel/card stylesheet; one constructable sheet is shared by all instances.
// While a write runs only the controls that write are blocked: a block on a container (room card, dialog) would also reach the steps and sliders in it.
export const CSS = `
  :host([busy]) [data-act]${[...UI_ACTS].map((a) => `:not([data-act=${a}])`).join("")} { opacity: .6; pointer-events: none; }
:host { display: block; color: var(--primary-text-color); --pbd: color-mix(in srgb, var(--primary-text-color) 24%, transparent); --tp: color-mix(in srgb, var(--primary-color) 60%, var(--primary-text-color)); }
* { box-sizing: border-box; }
.stack { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 12px; }
.top { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 520px), 1fr)); gap: 12px; align-items: start; }
.col { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; min-width: 0; }
.stack > *, .grid > *, .top > * { min-width: 0; }
ha-card { padding: 14px 16px; display: block; border: 1px solid var(--ha-card-border-color, var(--pbd)); box-sizing: border-box; }
.h { display: flex; align-items: center; gap: 8px; font-size: calc(14px * var(--pp-fs, 1)); font-weight: 500; margin-bottom: 12px; flex-wrap: wrap; }
.h > ha-icon { --mdc-icon-size: 18px; color: var(--secondary-text-color); }
.h .r { margin-left: auto; font-size: calc(13px * var(--pp-fs, 1)); font-weight: 400; color: var(--secondary-text-color); display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; align-items: center; min-width: 0; }
.lb { font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.chips { display: flex; gap: 6px; flex-wrap: wrap; margin: 12px 0 4px; }
.chip { display: inline-flex; align-items: center; gap: 4px; font-size: calc(13px * var(--pp-fs, 1)); padding: 3px 10px; border-radius: 99px;
  background: var(--secondary-background-color); color: var(--secondary-text-color); white-space: nowrap; }
.chip ha-icon { --mdc-icon-size: 14px; }
.chip.g { background: color-mix(in srgb, #3fa660 20%, transparent); color: color-mix(in srgb, #3fa660 50%, var(--primary-text-color)); }
.chip.w { background: color-mix(in srgb, #f2a516 22%, transparent); color: color-mix(in srgb, #c98400 50%, var(--primary-text-color)); }
.chip.r { background: color-mix(in srgb, #db4437 20%, transparent); color: color-mix(in srgb, #db4437 55%, var(--primary-text-color)); }
.chip.a { background: color-mix(in srgb, var(--primary-color) 20%, transparent); color: var(--tp); }
.banner { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-radius: 12px; font-size: calc(14px * var(--pp-fs, 1)); font-weight: 500; }
.banner ha-icon { --mdc-icon-size: 20px; }
.banner.w { background: color-mix(in srgb, #f2a516 18%, transparent); color: color-mix(in srgb, #b87900 62%, var(--primary-text-color)); }
.banner.r { background: color-mix(in srgb, #db4437 16%, transparent); color: color-mix(in srgb, #c5392d 58%, var(--primary-text-color)); }
.alerts { display: grid; gap: 8px; }
.seg { display: grid; gap: 6px; }
.opw { container-type: inline-size; }
.lbl2 { font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); margin: 12px 0 6px; display: flex; gap: 8px; align-items: center; }
.opw .lbl2:first-of-type { margin-top: 0; }
.seg.cmp { background: var(--secondary-background-color); border-radius: 16px; padding: 5px; gap: 6px; border: 1px solid var(--pbd); }
.seg.cmp button { display: flex; gap: 6px; align-items: center; justify-content: center; padding: 10px 4px; border-radius: 12px; background: transparent; border-color: transparent; white-space: nowrap; transition: background .15s, box-shadow .15s; }
.seg.cmp button ha-icon { display: inline-block; margin: 0; --mdc-icon-size: 22px; }
.seg.cmp button:hover:not(:disabled):not(.a) { background: color-mix(in srgb, var(--mc, var(--primary-color)) 10%, transparent); border-color: transparent; }
/* the chosen button is filled in the colour of its mode, so the state reads at a glance */
.seg.cmp button.a { background: color-mix(in srgb, var(--mc, var(--primary-color)) 16%, var(--card-background-color)); box-shadow: inset 0 0 0 2px var(--mc, var(--primary-color)); border-color: transparent; color: color-mix(in srgb, var(--mc, var(--primary-color)) 55%, var(--primary-text-color)); font-weight: 600; }
.seg.cmp.fs button.a { background: color-mix(in srgb, var(--mc, var(--primary-color)) 72%, #000); box-shadow: 0 2px 6px color-mix(in srgb, var(--mc, var(--primary-color)) 40%, transparent); color: var(--text-primary-color, #fff); }
.seg.cmp .ls { display: none; }
@container (max-width: 560px) { .seg.cmp.mo button { flex-direction: column; gap: 2px; font-size: calc(13px * var(--pp-fs, 1)); padding: 6px 2px; } .seg.cmp .lf { display: none; } .seg.cmp .ls { display: inline; } }
.oinline { display: flex; gap: 16px; flex-wrap: wrap; align-items: center; margin-top: 12px; font-size: calc(14px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.oinline .rp { display: inline-flex; gap: 10px; align-items: center; } .oinline .tg { margin-left: auto; display: inline-flex; gap: 8px; align-items: center; color: var(--primary-text-color); }
.tag { font-size: calc(12px * var(--pp-fs, 1)); background: color-mix(in srgb, var(--amber, #e8a13a) 18%, transparent); border-radius: 99px; padding: 2px 8px; }

.seg button { font: inherit; font-size: calc(14px * var(--pp-fs, 1)); padding: 10px 4px 8px; border: 1.5px solid var(--pbd); border-radius: 12px; cursor: pointer;
  background: var(--secondary-background-color); color: var(--primary-text-color); transition: background .15s, border-color .15s; }
.seg button ha-icon { display: block; margin: 0 auto 3px; --mdc-icon-size: 24px; color: var(--mc, var(--secondary-text-color)); }
.seg button:hover:not(:disabled) { border-color: color-mix(in srgb, var(--mc, var(--primary-color)) 45%, transparent); }
.seg button.a { background: color-mix(in srgb, var(--mc, var(--primary-color)) 18%, transparent); border-color: var(--mc, var(--primary-color)); font-weight: 600; }
.seg button:disabled { opacity: .4; cursor: default; }
.row { display: flex; align-items: center; gap: 8px; font-size: calc(14px * var(--pp-fs, 1)); padding: 7px 0; border-top: 1px solid var(--divider-color); }
.row.first { border-top: 0; padding-top: 0; }
.row > ha-icon { --mdc-icon-size: 18px; color: var(--secondary-text-color); }
.row b { margin-left: auto; font-weight: 500; }
.row .sp { margin-left: auto; }
.bar { height: 6px; width: 110px; margin-left: auto; border-radius: 3px; background: var(--secondary-background-color); overflow: hidden; }
.bar i { display: block; height: 100%; border-radius: 3px; background: var(--primary-color); }
.k { background: var(--secondary-background-color); border-radius: 12px; padding: 10px 12px; }
.k .v { font-size: calc(18px * var(--pp-fs, 1)); font-weight: 500; }
.k .v.small { font-size: calc(15px * var(--pp-fs, 1)); }
.kgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.spk { display: block; width: 110px; max-width: 100%; height: 22px; margin-top: 2px; }
.rsub { margin: 0 0 4px; padding-left: 26px; }
.prefrow { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.pseg { padding: 2px; border-radius: 9px; } .pseg button { padding: 3px 11px; font-size: calc(13px * var(--pp-fs, 1)); min-width: 30px; justify-content: center; }
.bblk { margin-top: 12px; padding-top: 4px; border-top: 1px solid var(--divider-color); }
.bblk .lbl2 { margin-top: 10px; }
.bblk .lbl2 b { font-weight: 500; color: var(--primary-text-color); font-size: calc(14px * var(--pp-fs, 1)); }
.note { font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); margin-top: 8px; }
.ovw { padding-bottom: 14px; container-type: inline-size; }
.ovh { display: flex; justify-content: space-between; align-items: center; gap: 10px; } .ovh b { font-size: calc(18px * var(--pp-fs, 1)); font-weight: 500; }
.ovs { color: var(--secondary-text-color); font-size: calc(14px * var(--pp-fs, 1)); margin: 2px 0 12px; }
.ovt { display: grid; grid-template-columns: repeat(auto-fit, minmax(92px, 1fr)); gap: 8px; }
@container (max-width: 460px) { .ovt { grid-template-columns: repeat(2, minmax(0, 1fr)); } .ovt > .mini:last-child:nth-child(odd) { grid-column: 1 / -1; } } /* an odd last figure fills its row */
.mini { background: var(--secondary-background-color); border-radius: 12px; padding: 8px 10px; text-align: center; min-width: 0; }
.mini small { display: block; font-size: calc(12px * var(--pp-fs, 1)); color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .mini b { display: block; font-size: calc(18px * var(--pp-fs, 1)); font-weight: 500; }
.spill { font-size: calc(13px * var(--pp-fs, 1)); padding: 3px 10px; border-radius: 99px; color: color-mix(in srgb, var(--c) 55%, var(--primary-text-color)); background: color-mix(in srgb, var(--c) 16%, transparent); white-space: nowrap; }
.tabcard { container-type: inline-size; }
.ctabs { display: flex; gap: 2px; border-bottom: 1px solid var(--divider-color); margin: 12px -16px 14px; padding: 0 12px; overflow-x: auto; scrollbar-width: none; }
.ctab { background: none; border: 0; border-bottom: 2px solid transparent; margin-bottom: -1px; padding: 9px 12px; font: inherit; font-size: calc(14px * var(--pp-fs, 1)); color: var(--secondary-text-color); cursor: pointer; display: inline-flex; gap: 6px; align-items: center; white-space: nowrap; }
.ctab ha-icon { --mdc-icon-size: 18px; } .ctab.a { color: var(--primary-text-color); border-bottom-color: var(--primary-color); font-weight: 500; }
.ctab:focus-visible { outline: 2px solid var(--primary-color); outline-offset: -2px; border-radius: 6px; }
.cbody { min-height: 260px; }
.cbody ha-card { padding: 0; border: 0; background: transparent; box-shadow: none; --ha-card-border-width: 0; --ha-card-box-shadow: none; --ha-card-background: transparent; }
.cbody > * + ha-card, .cbody > ha-card + .ovt { margin-top: 14px; } /* any order of the sections in a tab */
@container (max-width: 460px) { .ctab span { display: none; } .ctabs { justify-content: space-around; } }
.opw.bare { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--divider-color); }
/* controls first in a tab (own order): no line above them, the line and the gap go above the figures that follow */
.cbody > .opw.bare:first-child { margin-top: 0; padding-top: 0; border-top: 0; }
.cbody .opw.bare + .ovt { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--divider-color); }
.hp { display: flex; align-items: center; gap: 16px; }
.big { font-size: calc(26px * var(--pp-fs, 1)); font-weight: 500; }
.big small { font-size: calc(14px * var(--pp-fs, 1)); color: var(--secondary-text-color); font-weight: 400; }
.tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); grid-auto-rows: 1fr; gap: 8px; }
.tile, .rw { font: inherit; text-align: left; cursor: pointer; min-width: 0; color: var(--primary-text-color);
  background: color-mix(in srgb, var(--hc, transparent) var(--ha, 0%), var(--card-background-color)); }
.tile { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding: 11px 12px; border-radius: 14px; border: 1px solid color-mix(in srgb, var(--hc, var(--pbd)) 40%, var(--divider-color)); box-shadow: inset 0 3px 0 var(--hc, transparent); }
.tile:hover, .rw:hover { background: color-mix(in srgb, var(--hc, transparent) 18%, var(--card-background-color)); }
.tile.s, .rw.s { outline: 2px solid var(--primary-color); outline-offset: -2px; }
.tile .n, .rw .n { display: flex; align-items: center; gap: 6px; min-width: 0; max-width: 100%; font-size: calc(14px * var(--pp-fs, 1)); font-weight: 600; }
.tile .n span, .rw .n span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tile .n ha-icon, .rw .n ha-icon { --mdc-icon-size: 18px; flex: none; color: var(--secondary-text-color); }
.rt { display: flex; align-items: baseline; gap: 6px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.rt b { font-size: calc(18px * var(--pp-fs, 1)); font-weight: 600; } .tile .rt b { font-size: calc(26px * var(--pp-fs, 1)); }
.rt small { font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.rst { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; font-size: calc(13px * var(--pp-fs, 1)); color: color-mix(in srgb, var(--hc) 55%, var(--primary-text-color)); }
.rst ha-icon, .ra ha-icon { --mdc-icon-size: 14px; flex: none; }
.ra { display: flex; flex-wrap: wrap; gap: 2px 10px; font-size: calc(12px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.tile .ra { margin-top: auto; }
.ra > span { display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; }
.ra > .w { color: color-mix(in srgb, #c98400 70%, var(--primary-text-color)); font-weight: 600; } .ra > .r { color: color-mix(in srgb, #db4437 70%, var(--primary-text-color)); font-weight: 600; }
/* list: aligned columns; in a narrow card two lines: name and temperature, air and state below */
.rlist { container-type: inline-size; display: flex; flex-direction: column; gap: 4px; }
.rw { display: grid; grid-template-columns: minmax(0, 1fr) 11.5em 7.5em 8em; gap: 4px 12px; align-items: center; min-height: 44px; padding: 8px 12px 8px 14px; border-radius: 10px; box-shadow: inset 4px 0 0 var(--hc, transparent); }
.rw .rt { justify-self: end; }
@container (max-width: 520px) { .rw { grid-template-columns: minmax(0, 1fr) auto; } .rw .n { grid-area: 1 / 1; } .rw .rt { grid-area: 1 / 2; } .rw .ra { grid-area: 2 / 1; } .rw .rst { grid-area: 2 / 2; justify-self: end; } }
.vbtn { font: inherit; font-size: calc(14px * var(--pp-fs, 1)); padding: 5px 12px; border: 0; border-radius: 8px; cursor: pointer;
  background: var(--secondary-background-color); color: var(--secondary-text-color); display: inline-flex; gap: 4px; align-items: center; }
.vbtn ha-icon { --mdc-icon-size: 16px; }
.vbtn.a { background: color-mix(in srgb, var(--primary-color) 72%, #000); color: var(--text-primary-color, #fff); }
:where(.panel) .vbtn.a { background: var(--primary-color); color: var(--pp-on-accent, #fff); }
.det { margin-top: 12px; border-top: 1px solid var(--divider-color); padding-top: 12px; }
.dtop { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
.dtop .cur { flex: 1; min-width: 150px; font-size: calc(32px * var(--pp-fs, 1)); font-weight: 500; line-height: 1.1; }
.adj { display: flex; align-items: center; gap: 12px; }
.round { width: 40px; height: 40px; border-radius: 50%; border: 1px solid var(--pbd); cursor: pointer; padding: 0;
  background: var(--card-background-color); color: var(--primary-text-color); display: inline-flex; align-items: center; justify-content: center; }
.round:hover { border-color: var(--primary-color); color: var(--primary-color); }
.dgrid { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 8px; margin-top: 12px; }
.fl { stroke-dasharray: 6 5; animation: fl 1s linear infinite; }
.sp-rot { transform-box: fill-box; transform-origin: center; animation: rot 1.2s linear infinite; }
.off .fl, .off .sp-rot { animation: none; }
@keyframes fl { to { stroke-dashoffset: -11; } }
@keyframes rot { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .fl, .sp-rot { animation: none; } }
.sch .st { paint-order: stroke; stroke: var(--secondary-background-color); stroke-width: 3px; stroke-linejoin: round; }
.sch .nh { stroke: none; }
.sch .duct { fill: none; stroke-width: 16; stroke-linecap: round; stroke-linejoin: round; opacity: .14; }
.sch .pipe { fill: none; stroke-width: 7; stroke-linecap: round; stroke-linejoin: round; opacity: .16; }
.sch .lift { filter: drop-shadow(0 2px 5px rgba(0, 0, 0, .14)); }
.sch .lb { font-size: 11.5px; fill: var(--secondary-text-color); }
.sch .vl { font-size: 18px; font-weight: 600; }
.sch .core { fill: none; stroke-width: 1.2; stroke-linecap: round; stroke-linejoin: round; opacity: .3; }
.sch .dots { fill: none; stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: .1 14; }
.sch .refr { fill: none; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 7 5; }
.sch .dim { opacity: .22; }
.sch .go { animation: sflow var(--spd, 1.2s) linear infinite; }
.sch .rgo { animation: smarsh var(--rsp, 1s) linear infinite; }
.sch .rot { animation: sspin var(--fan, .7s) linear infinite; }
.sch .pulse { animation: spulse 1.6s ease-in-out infinite; }
@keyframes spulse { 50% { opacity: .05; } }
.sch .ripple { transform-box: fill-box; transform-origin: center; animation: srip 2.4s ease-out infinite; }
/* Offsets equal one full dash period (.1 + 14 and 7 + 5), so the loop restarts without a jump. */
@keyframes sflow { to { stroke-dashoffset: -14.1; } }
@keyframes smarsh { to { stroke-dashoffset: -12; } }
@keyframes sspin { to { transform: rotate(360deg); } }
@keyframes srip { 0% { transform: scale(1); opacity: .45; } 100% { transform: scale(1.7); opacity: 0; } }
.sch.off .go, .sch.off .rgo, .sch.off .rot, .sch.off .ripple { animation-play-state: paused; }
.sch.off .ripple { opacity: 0; }
@media (prefers-reduced-motion: reduce) { .sch .go, .sch .rgo, .sch .rot, .sch .ripple, .sch .pulse { animation: none; } }
svg text { fill: var(--primary-text-color); font-family: inherit; }
svg .st { font-size: 13px; fill: var(--secondary-text-color); }
svg .sh { font-size: 14px; font-weight: 500; }
.empty { padding: 16px; color: var(--secondary-text-color); }
.legend { display: flex; gap: 4px 14px; flex-wrap: wrap; font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); margin-top: 6px; }
.legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 5px; vertical-align: -1px; }
.panel { padding: 16px; max-width: 1500px; margin: 0 auto; }
.panel .li { width: 20px; height: 20px; flex: none; }
.panel .bar-top { display: flex; align-items: center; gap: 12px; min-height: 56px; margin: -16px -16px 16px; padding: 0 12px 0 16px; position: sticky; top: 0; z-index: 5;
  background: var(--card-background-color); border-bottom: 1px solid var(--divider-color); }
.menu { display: none; }
.panel .tabs { display: flex; gap: 2px; margin-left: auto; align-self: stretch; }
.panel .tabbtn { font: inherit; font-size: calc(14px * var(--pp-fs, 1)); display: inline-flex; gap: 6px; align-items: center; padding: 0 10px; min-height: 44px; border: 0; border-bottom: 2px solid transparent;
  background: none; color: var(--secondary-text-color); cursor: pointer; white-space: nowrap; }
.panel .tabbtn.a { color: var(--tp); border-bottom-color: var(--primary-color); font-weight: 500; }
.panel .hacts { display: flex; gap: 4px; }
.panel .hbtn { width: 44px; height: 44px; flex: none; border: 0; border-radius: 50%; background: none; color: var(--primary-text-color); cursor: pointer; padding: 0; align-items: center; justify-content: center; }
.panel .hbtn:not(.menu) { display: inline-flex; }
.panel .hbtn:hover { background: var(--secondary-background-color); }
.panel .hbtn .li { width: 22px; height: 22px; }
.panel .bar-top.two { flex-wrap: wrap; row-gap: 0; }
.panel .bar-top.two .hacts { margin-left: auto; }
.panel .bar-top.two .tabs { order: 1; width: 100%; flex-wrap: wrap; margin-left: 0; }
.panel .brand { display: flex; align-items: center; gap: 10px; min-width: 0; padding: 6px 0; }
.panel .logo { width: 38px; height: 38px; border-radius: 11px; background: #fff; display: grid; place-items: center; flex: none; border: 1px solid var(--divider-color); overflow: hidden; }
.panel .logo img { width: 30px; height: 30px; display: block; }
.panel .bn { min-width: 0; }
.panel .brand h1 { font-size: calc(18px * var(--pp-fs, 1)); font-weight: 500; margin: 0; line-height: 1.2; white-space: nowrap; }
.panel .hstate { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.panel .ht { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--dc, #8a8f98); flex: none; }
.ins { display: flex; gap: 12px; align-items: center; padding: 10px 14px; border-radius: 12px; border-left: 4px solid var(--ic);
  background: color-mix(in srgb, var(--ic) 12%, transparent); }
.ins > ha-icon { --mdc-icon-size: 22px; color: var(--ic); flex: none; }
.ins .it { flex: 1; min-width: 0; display: grid; gap: 2px; }
.ins .it b { font-size: calc(14px * var(--pp-fs, 1)); font-weight: 500; }
.ins .it small { font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.ins .x { font: inherit; border: 0; background: transparent; color: var(--secondary-text-color); cursor: pointer; border-radius: 50%; width: 30px; height: 30px; display: grid; place-items: center; flex: none; }
.ins .x:hover { background: color-mix(in srgb, var(--primary-text-color) 10%, transparent); } .ins .x ha-icon { --mdc-icon-size: 18px; }
.hid.slim { display: flex; align-items: center; gap: 6px; margin: 0 4px; } .hid.slim ha-icon { --mdc-icon-size: 16px; }
.hid { font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); margin: 8px 2px 0; } .hid .lnk { font: inherit; border: 0; background: none; color: var(--primary-color); cursor: pointer; padding: 0; }
.ins.r { --ic: #db4437; } .ins.w { --ic: #f2a516; } .ins.i { --ic: #3d8be0; } .ins.o { --ic: #3fa660; }
.bch { display: flex; flex-wrap: wrap; gap: 8px; }
.lbl2 small { font-size: calc(12px * var(--pp-fs, 1)); }
.mchips { display: flex; gap: 6px; flex-wrap: wrap; margin: -2px 0 10px; }
.chw { position: relative; }
.hsts { margin-top: 10px; display: grid; gap: 2px; font-size: calc(14px * var(--pp-fs, 1)); color: var(--secondary-text-color); border-top: 1px solid var(--divider-color); padding-top: 6px; }
.hst { display: grid; grid-template-columns: minmax(90px, 1.4fr) repeat(var(--c, 3), minmax(0, 1fr)); align-items: baseline; gap: 0 8px; padding: 4px 6px; border-radius: 8px; }
.hst:not(.hh):hover { background: var(--secondary-background-color); }
.hst .n { color: var(--primary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hst .v { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; } .hst b { font-weight: 600; color: var(--primary-text-color); }
.hstt { margin-top: 8px; }
.legend.hlg .tg { cursor: pointer; user-select: none; } .legend.hlg .tg.off { opacity: .45; text-decoration: line-through; }
.hst.tg { cursor: pointer; user-select: none; }
.hst.tg.off { opacity: .45; } .hst.tg.off .n { text-decoration: line-through; }
.hst.hh { padding-top: 0; padding-bottom: 2px; font-size: calc(12px * var(--pp-fs, 1)); text-transform: uppercase; letter-spacing: .06em; opacity: .8; }
.hst i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 8px; }
.tip { position: absolute; top: 4px; pointer-events: none; z-index: 2; font-size: calc(13px * var(--pp-fs, 1)); padding: 6px 10px; border-radius: 8px; white-space: nowrap;
  background: var(--card-background-color); border: 1px solid var(--divider-color); box-shadow: 0 2px 8px rgba(0,0,0,.18); }
.tip b { font-weight: 600; } .tip > b { display: block; margin-bottom: 2px; }
.tip i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 6px; }
.sk { border-radius: 10px; background: linear-gradient(90deg, var(--secondary-background-color) 25%, color-mix(in srgb, var(--divider-color) 60%, var(--secondary-background-color)) 50%, var(--secondary-background-color) 75%);
  background-size: 200% 100%; animation: sk 1.3s linear infinite; }
@keyframes sk { to { background-position: -200% 0; } }
@media (prefers-reduced-motion: reduce) { .sk { animation: none; } }
.dtiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: 12px; align-items: stretch; }
.dt { display: flex; gap: 14px; align-items: flex-start; background: var(--ha-card-background, var(--card-background-color)); border-radius: var(--ha-card-border-radius, 18px); padding: 16px; box-shadow: var(--ha-card-box-shadow, none); border: 1px solid var(--ha-card-border-color, var(--pbd)); }
.dt .ic { width: 42px; height: 42px; border-radius: 12px; display: grid; place-items: center; flex: none; color: var(--c); background: color-mix(in srgb, var(--c) 15%, transparent); }
.dt .b { min-width: 0; flex: 1; } .dt small { display: block; color: var(--secondary-text-color); font-size: calc(12.5px * var(--pp-fs, 1)); }
.dt .b > b { display: block; font-size: calc(20px * var(--pp-fs, 1)); font-weight: 500; margin: 1px 0 2px; } .dt .s { font-size: calc(14px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.dt .s.sw { display: flex; justify-content: space-between; align-items: center; margin-top: 6px; } .dt .vbtn { margin-top: 8px; }
.srows { display: grid; }
.srow { display: flex; gap: 12px; align-items: flex-start; padding: 12px 0; border-top: 1px solid var(--divider-color); }
.srow:first-child { border-top: 0; padding-top: 0; } .srow:last-child { padding-bottom: 0; }
.srow .ic { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; flex: none; color: var(--c); background: color-mix(in srgb, var(--c) 15%, transparent); --mdc-icon-size: 20px; }
.srow .b { min-width: 0; flex: 1; } .srow .sl { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; font-size: calc(14px * var(--pp-fs, 1)); } .srow .sl b { font-weight: 500; text-align: right; }
.srow .s { font-size: calc(14px * var(--pp-fs, 1)); color: var(--secondary-text-color); margin-top: 4px; } .srow .s.sw { display: flex; justify-content: space-between; align-items: center; margin-top: 6px; } .srow .vbtn { margin-top: 8px; }
.dstat { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px 32px; }
.dsr { display: flex; gap: 32px; } .dsr b { display: block; font-size: calc(22px * var(--pp-fs, 1)); font-weight: 500; } .dsr small { color: var(--secondary-text-color); font-size: calc(12.5px * var(--pp-fs, 1)); }
/* measurements: one plain section per group, only its icon is coloured */
.mtgrid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 16px 32px; }
.mgc { min-width: 0; }
.mg { display: flex; align-items: center; gap: 8px; margin: 0 0 4px; font-size: calc(14px * var(--pp-fs, 1)); font-weight: 500; }
.mg .li { width: 18px; height: 18px; color: var(--kc); }
.mgc .mg + .mr { border-top: 0; }
.svgs { overflow-x: auto; } .svgs > svg { min-width: 560px; }
/* runtime and starts: today beside the total */
.sttab { width: 100%; max-width: 560px; border-collapse: collapse; font-size: calc(14px * var(--pp-fs, 1)); }
.sttab th { font-weight: 400; text-align: left; } .sttab td { text-align: right; padding: 0; }
.sttab thead th { font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); text-align: right; padding: 0 0 4px; }
.sttab tbody tr { border-top: 1px solid var(--divider-color); }
.stv { display: inline-flex; align-items: baseline; justify-content: flex-end; gap: 4px; line-height: 44px; min-width: 44px; white-space: nowrap; }
.stv b { font-size: calc(20px * var(--pp-fs, 1)); font-weight: 500; font-variant-numeric: tabular-nums; } .stv small { font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.stv:hover b { color: var(--primary-color); }
.mr { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: calc(14px * var(--pp-fs, 1)); min-height: 36px; border-top: 1px solid var(--divider-color); }
.mr b { font-weight: 500; font-variant-numeric: tabular-nums; }
.mrow { margin-bottom: 14px; } .mh { display: flex; align-items: center; gap: 8px; font-size: calc(14px * var(--pp-fs, 1)); margin-bottom: 6px; }
.mh > span { display: flex; align-items: center; gap: 8px; } .mh ha-icon { --mdc-icon-size: 18px; color: var(--secondary-text-color); } .mh b { margin-left: auto; font-weight: 500; }
.pbar { height: 8px; border-radius: 4px; background: var(--secondary-background-color); overflow: hidden; margin-bottom: 4px; }
.pseg { display: flex; gap: 3px; margin-top: 8px; } .pseg i { flex: 1; height: 8px; border-radius: 2px; background: var(--secondary-background-color); } .pseg i.on { background: #D85A30; }
.pbar i { display: block; height: 100%; border-radius: 4px; }
.msep { border-top: 1px solid var(--divider-color); padding-top: 8px; margin-top: 4px; }
@media (max-width: 360px) { .rseg button span.rl { display: none; } .rseg button { padding: 6px 10px; } }
.rseg { display: inline-flex; background: var(--secondary-background-color); border-radius: 10px; padding: 3px; gap: 2px; border: 1px solid var(--pbd); }
.rseg button { font: inherit; font-size: calc(14px * var(--pp-fs, 1)); border: 0; background: none; color: var(--secondary-text-color); padding: 6px 12px; border-radius: 8px; cursor: pointer; display: inline-flex; gap: 6px; align-items: center; }
.rseg button.a { background: var(--card-background-color); color: var(--primary-text-color); font-weight: 500; box-shadow: 0 1px 3px rgba(0,0,0,.18); }
.rseg ha-icon, .fchip ha-icon { --mdc-icon-size: 16px; }
.rfil { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 14px; align-items: center; }
.fchip { font: inherit; font-size: calc(14px * var(--pp-fs, 1)); cursor: pointer; display: inline-flex; gap: 5px; align-items: center; padding: 5px 12px; border-radius: 99px;
  border: 1px solid var(--pbd); background: var(--card-background-color); color: var(--primary-text-color); }
.fchip.dflt { border-color: color-mix(in srgb, var(--primary-color) 55%, var(--pbd)); }
.fchip.a { background: color-mix(in srgb, var(--primary-color) 14%, var(--card-background-color)); border-color: var(--primary-color); color: var(--tp); }
.rsum { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; margin-bottom: 14px; }
.rs { display: flex; gap: 12px; align-items: center; padding: 12px 14px; border-radius: 14px; background: var(--secondary-background-color); border: 1px solid var(--pbd); }
.rs .ic { width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; flex: none;
  background: color-mix(in srgb, var(--c) 16%, transparent); color: var(--c); --mdc-icon-size: 22px; }
.rs small { display: block; color: var(--secondary-text-color); font-size: calc(13px * var(--pp-fs, 1)); }
.rs b { font-size: calc(19px * var(--pp-fs, 1)); font-weight: 500; } .rs b span { font-size: calc(13px * var(--pp-fs, 1)); font-weight: 400; color: var(--secondary-text-color); }
/* Fixed tracks: a card keeps its size whatever the filter leaves (one card does not stretch), and every row is as tall as the tallest card. */
.rgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); grid-auto-rows: 1fr; gap: 12px; }
.rh { display: flex; align-items: center; gap: 8px; cursor: pointer; min-width: 0; }
.rh .ri { width: 30px; height: 30px; border-radius: 10px; display: grid; place-items: center; flex: none; background: var(--card-background-color); color: var(--secondary-text-color); --mdc-icon-size: 18px; }
.rh b { font-weight: 500; font-size: calc(15px * var(--pp-fs, 1)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rh .st { margin-left: auto; font-size: calc(13px * var(--pp-fs, 1)); display: inline-flex; gap: 3px; align-items: center; padding: 2px 9px; border-radius: 99px; flex: none;
  background: color-mix(in srgb, var(--c) 16%, transparent); color: color-mix(in srgb, var(--c) 55%, var(--primary-text-color)); --mdc-icon-size: 14px; }
.rh .chev { color: var(--secondary-text-color); --mdc-icon-size: 18px; transition: transform .2s; flex: none; }
.rdlg { position: fixed; inset: 0; z-index: 10; background: rgba(0, 0, 0, .45); display: grid; place-items: center; padding: 16px; }
.rsheet { width: min(420px, 100%); max-height: calc(100vh - 32px); max-height: calc(100dvh - 32px); overscroll-behavior: contain; overflow: auto; background: var(--card-background-color); border-radius: 22px; padding: 12px 20px 20px; box-shadow: 0 12px 40px rgba(0, 0, 0, .35); cursor: default; }
.rsheet .rh { cursor: default; }
.rsheet .x { margin-left: 8px; width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--pbd); background: var(--secondary-background-color); color: var(--primary-text-color); display: grid; place-items: center; cursor: pointer; padding: 0; flex: none; }
.ring { position: relative; width: 140px; aspect-ratio: 150 / 128; flex: none; }
.ring .knob { position: absolute; width: 40px; height: 40px; margin: -20px 0 0 -20px; border-radius: 50%; touch-action: none; cursor: grab; }
.ring .knob:active { cursor: grabbing; }
.ring .knob:focus-visible { outline: 2px solid var(--primary-color); outline-offset: -4px; }
.ring svg { width: 100%; height: 100%; display: block; }
.ring .c { position: absolute; inset: 17.19% 0 0 0; display: grid; place-content: center; text-align: center; }
.lk { cursor: pointer; } g.lk:hover { opacity: .75; } g.lk:focus-visible { outline: none; opacity: .75; } .chip.lk:hover, .rs.lk:hover { filter: brightness(.95); } .mr.lk:hover b, .row.lk:hover b, .k.lk:hover .v, .cur.lk:hover, .ring .c .lk:hover b { color: var(--primary-color); }
.lk:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; border-radius: 8px; }
.ring .c b { display: block; font-size: calc(28px * var(--pp-fs, 1)); font-weight: 500; line-height: 1.1; }
.ring .c small { display: block; color: var(--secondary-text-color); font-size: calc(13px * var(--pp-fs, 1)); }
.stp { display: flex; align-items: center; gap: 6px; justify-content: center; }
.stp .t { min-width: 70px; text-align: center; } .stp .t small { display: block; color: var(--secondary-text-color); font-size: calc(12px * var(--pp-fs, 1)); } .stp .t b { font-size: calc(18px * var(--pp-fs, 1)); font-weight: 500; }
.mp { display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; }
.mp .chip { margin: 0; font-size: calc(15px * var(--pp-fs, 1)); padding: 4px 12px; gap: 6px; }
.mp .chip ha-icon { --mdc-icon-size: 18px; }
.rmore { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 20px; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--divider-color); }
.rmore h4 { margin: 0 0 6px; font-size: calc(13px * var(--pp-fs, 1)); font-weight: 500; color: var(--secondary-text-color); text-transform: uppercase; letter-spacing: .04em; }
.rmore .f { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 6px 0; border-top: 1px solid var(--divider-color); font-size: calc(14px * var(--pp-fs, 1)); }
.rmore .f:first-of-type { border-top: 0; } .rmore .f b { font-weight: 500; }
.rcmp { display: grid; }
.crow { display: grid; grid-template-columns: 150px minmax(0, 1fr) 110px; gap: 14px; align-items: center; padding: 10px 0; border-top: 1px solid var(--divider-color); cursor: pointer; }
.crow.first { border-top: 0; }
.crow .n { display: flex; gap: 8px; align-items: center; font-weight: 500; min-width: 0; --mdc-icon-size: 18px; }
.crow .n ha-icon { color: var(--secondary-text-color); flex: none; }
.crow .n span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.crow .nod { text-align: center; font-size: calc(13px * var(--pp-fs, 1)); line-height: 26px; color: var(--secondary-text-color); }
.crow .v { text-align: right; } .crow .v b { font-weight: 500; font-size: calc(16px * var(--pp-fs, 1)); } .crow .v small { color: var(--secondary-text-color); margin-left: 4px; }
.axis { position: relative; height: 26px; }
.axis:before { content: ""; position: absolute; left: 0; right: 0; top: 12px; height: 2px; background: var(--divider-color); }
.axis .zero { position: absolute; left: 50%; top: 2px; bottom: 2px; width: 2px; background: var(--secondary-text-color); opacity: .5; }
.axis .bar { position: absolute; top: 7px; height: 12px; border-radius: 6px; background: var(--c); }
.axis .dot { position: absolute; top: 4px; width: 18px; height: 18px; border-radius: 50%; background: var(--c); border: 3px solid var(--card-background-color); transform: translateX(-50%); }
.cscale { display: grid; grid-template-columns: 150px minmax(0, 1fr) 110px; gap: 14px; font-size: calc(12px * var(--pp-fs, 1)); color: var(--secondary-text-color); padding-bottom: 4px; }
.cscale div:nth-child(2) { display: flex; justify-content: space-between; }
.cx { padding: 4px 0 8px; display: flex; gap: 24px; align-items: center; flex-wrap: wrap; border-top: 0; }
.cx .rspark { flex: 1; min-width: 220px; max-width: 360px; }
.lrow { display: flex; align-items: center; gap: 10px; }
.lrow .t2 { margin-left: auto; display: flex; gap: 12px; align-items: center; flex-wrap: wrap; justify-content: flex-end; }
.lcard { border-radius: 14px; padding: 8px 14px; background: var(--secondary-background-color); margin-bottom: 8px; }
@media (max-width: 640px) {
  .lrow { flex-wrap: wrap; } .lrow .t2 { width: 100%; margin-left: 0; justify-content: flex-start; }
  .rgrid { grid-template-columns: minmax(0, 1fr); } .rmore { grid-template-columns: 1fr; }
  .rdlg { place-items: end center; padding: 0; } .rsheet { width: 100%; max-height: 90vh; max-height: 90dvh; border-radius: 22px 22px 0 0; padding-bottom: calc(16px + env(safe-area-inset-bottom, 0px)); }
  .ring { width: 118px; } .ring .c b { font-size: calc(24px * var(--pp-fs, 1)); }
  .crow, .cscale { grid-template-columns: 112px minmax(0, 1fr) 62px; gap: 8px; } .crow .v small { display: none; }
  .ins { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; column-gap: 12px; row-gap: 8px; align-items: start; }
  .ins > ha-icon { grid-column: 1; grid-row: 1; margin-top: 2px; } .ins .it { grid-column: 2; grid-row: 1; } .ins .x { grid-column: 3; grid-row: 1; margin-top: -4px; }
  .ins .vbtn { grid-column: 2 / -1; grid-row: 2; justify-self: start; }
  .h .r.rng { width: 100%; margin-left: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); justify-content: stretch; }
  .h .r.rng .vbtn { padding: 6px 4px; justify-content: center; }
  .h .r.rng .vbtn[data-act="hcmp"] { grid-column: 1 / -1; grid-row: 2; justify-self: start; padding: 5px 12px; }
}
.rlegend { display: flex; gap: 14px; flex-wrap: wrap; font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); margin: 10px 0 0; align-items: center; }
.rlegend span { display: inline-flex; gap: 4px; align-items: center; } .rlegend ha-icon { --mdc-icon-size: 14px; }
.hot { cursor: pointer; }
.hot:hover polygon, .hot:hover circle { stroke: var(--primary-color); }
.info { --mdc-icon-size: 14px; vertical-align: -2px; color: var(--secondary-text-color); cursor: help; }
button:focus-visible, [role="button"]:focus-visible, .hot:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; border-radius: 8px; }
@media (max-width: 640px) {
  .panel { padding: 12px 12px 84px; }
  .panel .bar-top { gap: 6px; margin: -12px -12px 12px; padding: 0 4px 0 8px; }
  .panel .brand { flex: 1 1 0; gap: 8px; } .panel .brand h1 { overflow: hidden; text-overflow: ellipsis; } /* the name gives way, the buttons stay in its row */
  .panel .hacts { gap: 0; margin-left: auto; }
  .panel .tabs, .panel .bar-top.two .tabs { position: fixed; top: auto; left: 0; right: 0; bottom: 0; z-index: 10; width: auto; margin: 0; gap: 0; flex-wrap: nowrap; justify-content: space-around;
    background: var(--card-background-color); border-top: 1px solid var(--divider-color); padding-bottom: env(safe-area-inset-bottom, 0); }
  .panel .tabbtn { flex: 1; min-width: 0; flex-direction: column; justify-content: center; gap: 2px; font-size: calc(12px * var(--pp-fs, 1)); padding: 8px 2px 6px; border-bottom: 0; border-top: 2px solid transparent; position: relative; }
  .panel .tabbtn.a { border-top-color: var(--primary-color); }
  .panel .tdot { position: absolute; top: 5px; left: calc(50% + 12px); }
}
:host([narrow]) .menu { display: inline-flex; }
/* the panel paints its own ground, in the chosen scheme */
:host(proxon-fwt-panel) { font-size: calc(14px * var(--pp-fs, 1)); }
:host(proxon-fwt-panel) { min-height: 100vh; min-height: 100dvh; background: var(--primary-background-color); }
/* Panel only (the dashboard card has no .panel wrapper): flat surfaces with quiet section titles instead of framed cards with framed tiles inside. */
.panel ha-card { border: var(--pp-card-border, 0); border-radius: 12px; padding: 14px 18px 16px; }
.panel .h { font-size: calc(14px * var(--pp-fs, 1)); color: var(--secondary-text-color); padding-bottom: 8px; margin-bottom: 10px; border-bottom: 1px solid var(--divider-color); }
.panel .h > ha-icon { color: var(--secondary-text-color); }
.panel .k, .panel .rs, .panel .dt, .panel .lcard { border: 0; box-shadow: none; border-radius: 12px; background: var(--secondary-background-color); }
.panel .dt { padding: 14px; }
.panel .rseg, .panel .seg.cmp { border: 0; }
.panel .ins { border-left-width: 3px; border-radius: 10px; }
/* Rooms tab: white tiles, one bar with filters and views, calm room cards with a target slider. */
.panel .rsum .rs { position: relative; display: block; padding: 14px 16px; border-radius: 12px; border: 1px solid var(--divider-color); box-shadow: var(--ha-card-box-shadow, none);
  background: linear-gradient(135deg, color-mix(in srgb, var(--c) 6%, var(--ha-card-background, var(--card-background-color))), var(--ha-card-background, var(--card-background-color)) 65%); }
.panel .rsum { margin-bottom: 12px; }
.panel .rs small { font-size: calc(12px * var(--pp-fs, 1)); text-transform: uppercase; letter-spacing: .05em; padding-right: 38px; }
.panel .rs .ic { position: absolute; top: 12px; right: 14px; width: 30px; height: 30px; border-radius: 9px; --mdc-icon-size: 18px; color: color-mix(in srgb, var(--c) 75%, var(--primary-text-color)); }
.panel .rs b { display: block; font-size: calc(24px * var(--pp-fs, 1)); margin: 4px 0; }
.panel .rs .sub { display: block; font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); overflow-wrap: anywhere; }
.panel .rs.hi b { color: color-mix(in srgb, #c98400 60%, var(--primary-text-color)); }
.panel .rbar, .panel .rc, .panel .rcmp { background: var(--ha-card-background, var(--card-background-color)); border: 1px solid var(--divider-color); border-radius: 12px; box-shadow: var(--ha-card-box-shadow, none); }
.panel .rbar { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 12px 14px; margin-bottom: 12px; }
.panel .rbar .rfil { flex: 1; min-width: 0; margin: 0; }
.panel .rbar .fchip { min-height: 36px; }
.panel .fchip .n { color: var(--secondary-text-color); }
.panel .fchip.a .n { color: inherit; }
.panel .rgrid { grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); }
.panel .rc { display: flex; flex-direction: column; gap: 4px; padding: 14px; min-width: 0; cursor: pointer; }
.panel .rc:hover { border-color: color-mix(in srgb, var(--primary-color) 45%, var(--divider-color)); }
.panel .rc .rh .ri { background: var(--secondary-background-color); }
.panel .rc .rh b { min-width: 0; }
.panel .rmid { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 6px; }
.panel .rnow { display: inline-flex; align-items: baseline; gap: 3px; min-height: 44px; white-space: nowrap; }
.panel .rnow b { font-size: calc(34px * var(--pp-fs, 1)); font-weight: 400; font-variant-numeric: tabular-nums; }
.panel .rnow small { font-size: calc(15px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.panel .rc .stp .round { width: 44px; height: 44px; border-radius: 10px; }
.panel .rc .stp .t { min-width: 40px; }
.panel .soll { -webkit-appearance: none; appearance: none; display: block; width: 100%; height: 44px; margin: 0; padding: 0; background: none; cursor: pointer; touch-action: pan-y;
  --p: calc(10px + var(--f, 0) * (100% - 20px)); --track: linear-gradient(to right, var(--c) var(--p), color-mix(in srgb, var(--primary-text-color) 10%, transparent) var(--p)); }
.panel .soll::-webkit-slider-runnable-track { height: 6px; border-radius: 3px; background: var(--track); }
.panel .soll::-webkit-slider-thumb { -webkit-appearance: none; width: 20px; height: 20px; margin-top: -7px; border-radius: 50%; border: 3px solid var(--primary-text-color); background: var(--card-background-color); }
.panel .soll::-moz-range-track { height: 6px; border-radius: 3px; background: var(--track); }
.panel .soll::-moz-range-thumb { width: 14px; height: 14px; border-radius: 50%; border: 3px solid var(--primary-text-color); background: var(--card-background-color); }
.panel .soll:disabled { opacity: .45; cursor: default; }
.panel .soll:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; border-radius: 8px; }
.panel .rc .mp { justify-content: flex-start; }
.panel .rc .mp .chip { font-size: calc(13px * var(--pp-fs, 1)); padding: 3px 10px; gap: 5px; }
.panel .rc .mp .chip ha-icon { --mdc-icon-size: 15px; }
.panel .rc .mp .chip:not(.w):not(.r) { background-color: var(--secondary-background-color); color: var(--primary-text-color); }
.panel .rcmp { padding: 8px 16px; }
.panel .lcard { border: 1px solid var(--divider-color); background: var(--ha-card-background, var(--card-background-color)); }
.panel .rlegend { margin-top: 12px; }
@media (max-width: 640px) {
  .panel .rsum { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1px; background: var(--divider-color); border: 1px solid var(--divider-color); border-radius: 12px; overflow: hidden; }
  .panel .rsum .rs { border: 0; border-radius: 0; box-shadow: none; min-width: 0; padding: 10px 12px; background: var(--ha-card-background, var(--card-background-color)); }
  .panel .rsum .rs:last-child:nth-child(odd) { grid-column: 1 / -1; }
  .panel .rs .ic { display: none; }
  .panel .rs small { text-transform: none; letter-spacing: 0; font-size: calc(13px * var(--pp-fs, 1)); padding: 0; }
  .panel .rs b { display: inline; font-size: calc(18px * var(--pp-fs, 1)); }
  .panel .rs .sub { display: inline; margin-left: 5px; }
  .panel .rs.top .sub { display: block; margin: 0; }
  .panel .rbar { padding: 0; background: none; border: 0; box-shadow: none; }
  .panel .rbar .rseg { order: -1; display: flex; width: 100%; border: 1px solid var(--divider-color); }
  .panel .rbar .rseg button { flex: 1; min-width: 0; justify-content: center; min-height: 44px; padding: 6px; }
  .panel .rbar .rseg button span.rl { display: inline; }
  .panel .rbar .rfil { flex-basis: 100%; }
  .panel .rbar .fchip { min-height: 44px; }
  .panel .rc .rh { min-height: 44px; }
  /* 44 px to hit, the pill itself stays small */
  .panel .rc .mp { row-gap: 0; }
  .panel .rc .mp .chip { min-height: 44px; border: solid transparent; border-width: 9px 0; background-clip: padding-box; }
}
/* Overview: tiles on top, the diagram beside the controls. */
.panel .ovx { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 12px; }
.panel .ovx > * { min-width: 0; }
.panel .ov-schema, .panel .ov-op { display: grid; grid-template-columns: minmax(0, 1fr); }
.panel .ktiles { grid-column: 1 / -1; }
.panel .ov-air { display: none; }
.panel .ktiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; }
.panel .ktile { display: flex; flex-direction: column; gap: 6px; min-width: 0; padding: 14px 16px; border-radius: 12px; cursor: pointer;
  background: color-mix(in srgb, var(--kc) var(--pp-tint, 5%), var(--ha-card-background, var(--card-background-color))); box-shadow: var(--ha-card-box-shadow, none); border: 1px solid color-mix(in srgb, var(--kc) var(--pp-tint-line, 22%), var(--divider-color)); }
.panel .ktile:hover { border-color: var(--kc); }
.panel .kh { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.panel .kl { font-size: calc(12px * var(--pp-fs, 1)); text-transform: uppercase; letter-spacing: .05em; color: var(--secondary-text-color); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.panel .ki { width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; flex: none; color: color-mix(in srgb, var(--kc) 75%, var(--primary-text-color)); background: color-mix(in srgb, var(--kc) var(--pp-tint-icon, 17%), transparent); }
.panel .ki .li { width: 18px; height: 18px; }
.panel .kv { margin-top: -10px; white-space: nowrap; }
.panel .kv b { font-size: calc(26px * var(--pp-fs, 1)); font-weight: 500; line-height: 1.2; font-variant-numeric: tabular-nums; }
.panel .kv small { font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); margin-left: 4px; }
.panel .kbar { height: 4px; border-radius: 2px; margin: 4px 0; background: color-mix(in srgb, var(--primary-text-color) 14%, transparent); overflow: hidden; }
.panel .kbar i { display: block; height: 100%; background: var(--kc); }
.panel .ktile .spk { width: 100%; height: 26px; margin: 0; }
.panel .km { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.panel .km > span:last-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.panel .lr { margin-left: auto; font-size: calc(12px * var(--pp-fs, 1)); display: inline-flex; gap: 8px; align-items: center; }
.panel .lr .rp { display: inline-flex; gap: 8px; align-items: center; }
.panel .oprow { margin-top: 12px; padding: 10px 0 0; }
.panel .opic { width: 32px; height: 32px; border-radius: 9px; display: grid; place-items: center; flex: none; color: var(--tp); background: color-mix(in srgb, var(--primary-color) 12%, transparent); }
.panel .opic .li { width: 18px; height: 18px; }
.panel .opsum { font: inherit; font-size: calc(14px * var(--pp-fs, 1)); display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; margin-top: 10px; padding: 10px 0 0; border: 0; border-top: 1px solid var(--divider-color); background: none; color: var(--primary-text-color); text-align: left; cursor: pointer; }
.panel .opsum .ot { flex: 1; min-width: 0; } .panel .opsum small { display: block; font-size: calc(12px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.panel .opsum > .li { color: var(--secondary-text-color); }
.panel .bch.three { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
.panel .bch.three .fchip { justify-content: center; border-radius: 10px; min-height: 44px; }
.panel .nbox .ins { display: flex; gap: 12px; align-items: center; border: 0; border-radius: 0; background: none; }
.panel .nbox .ins > ha-icon { width: 32px; height: 32px; border-radius: 9px; display: grid; place-items: center; --mdc-icon-size: 20px; margin: 0; color: color-mix(in srgb, var(--ic) 65%, var(--primary-text-color)); background: color-mix(in srgb, var(--ic) 15%, transparent); }
.panel .alink { font: inherit; font-size: calc(14px * var(--pp-fs, 1)); border: 0; background: none; color: var(--tp); cursor: pointer; padding: 0 4px; min-height: 32px; white-space: nowrap; }
.panel .hid .lnk { color: var(--tp); }
/* The bell and its window: below the bell, a bottom sheet on phones. */
.panel .nwrap { position: relative; }
.panel .nwrap .hbtn { position: relative; }
.panel .nbadge { position: absolute; top: 3px; right: 2px; min-width: 17px; height: 17px; padding: 0 4px; box-sizing: border-box; border-radius: 9px; display: grid; place-items: center; font-size: 11px; font-weight: 600; line-height: 1; background: #f2a516; color: #1c1c1c; }
.panel .nbadge.r { background: #c62828; color: #fff; } .panel .nbadge.i { background: #5f6673; color: #fff; }
.panel .tdot { width: 8px; height: 8px; border-radius: 50%; background: #f2a516; flex: none; }
.panel .nscrim { position: fixed; inset: 0; z-index: 11; }
.panel .nbox { position: absolute; top: calc(100% + 6px); right: 0; z-index: 12; box-sizing: border-box; width: 400px; max-height: calc(100vh - 90px); max-height: calc(100dvh - 90px); padding: 8px 18px; border-radius: 14px; border: 1px solid var(--divider-color); }
.panel .nbox .grab { display: none; }
.panel .nbox .dh { align-items: center; min-height: 44px; }
.panel .nbox .dh h3 { font-size: calc(16px * var(--pp-fs, 1)); }
.panel .nbox .dh .x { width: 44px; height: 44px; margin-right: -10px; border: 0; background: none; }
.panel .nbox .ins { padding: 8px 0; }
.panel .nbox .ins, .panel .nbox .hid, .panel .nbox .nsts, .panel .nbox .nnone { border-top: 1px solid var(--divider-color); }
.panel .nbox .ins .x { border: 0; background: none; width: 36px; height: 36px; margin: 0 -8px 0 0; }
.panel .nbox .nnone { margin: 0; padding: 14px 0; color: var(--secondary-text-color); }
.panel .nbox .hid { display: flex; align-items: center; justify-content: space-between; margin: 0; min-height: 44px; }
.panel .nbox .hid .lnk { min-height: 44px; }
.panel .nsts { display: flex; flex-wrap: wrap; column-gap: 20px; }
.panel .nst { font: inherit; font-size: calc(13px * var(--pp-fs, 1)); display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0; border: 0; background: none; color: var(--primary-text-color); }
.panel button.nst { cursor: pointer; }
.panel .nst .li { width: 16px; height: 16px; color: color-mix(in srgb, var(--c) 75%, var(--primary-text-color)); }
.panel .nst.bad { color: color-mix(in srgb, var(--c) 55%, var(--primary-text-color)); font-weight: 500; }
@media (max-width: 1180px) {
  .panel .ovx { grid-template-columns: minmax(0, 1fr); }
  .panel .ov-op { order: 1; } .panel .ov-schema { order: 2; }
}
@media (max-width: 640px) {
  .panel .ov-op { order: 1; } .panel .ktiles { order: 2; } .panel .ov-air { order: 3; }
  .panel .ov-schema { display: none; }
  .panel .ov-air { display: grid; grid-template-columns: minmax(0, 1fr); }
  .panel .ktiles { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .panel .ktile { padding: 12px 10px; }
  .panel .kh { gap: 4px; } .panel .kl { letter-spacing: 0; font-size: calc(11px * var(--pp-fs, 1)); }
  .panel .km { align-items: baseline; } .panel .km > span:last-child { white-space: normal; }
  .panel .ktile:last-child:nth-child(odd) { grid-column: 1 / -1; }
  .panel .alink, .panel .mr { min-height: 44px; }
  .panel .nbox .ins { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; column-gap: 12px; row-gap: 0; align-items: start; }
  .panel .nbox .ins .it { grid-column: 2; grid-row: 1; }
  .panel .nbox .ins .x { grid-column: 3; grid-row: 1; width: 44px; height: 44px; margin: 0; }
  .panel .nbox .ins .alink { grid-column: 2 / -1; grid-row: 2; justify-self: start; }
  .panel .nscrim { background: rgba(0, 0, 0, .45); }
  .panel .nbox { position: fixed; top: auto; right: 0; bottom: 0; left: 0; width: 100%; max-height: 85vh; max-height: 85dvh; padding: 12px 18px calc(12px + env(safe-area-inset-bottom, 0px)); border: 0; border-radius: 22px 22px 0 0; }
  .panel .nbox .grab { display: block; }
  .panel .lbl2 { flex-wrap: wrap; }
  .panel .lr .rp, .panel .oinline .rp { white-space: nowrap; }
  .panel .lr .lk, .panel .oinline .rp .lk { display: inline-flex; align-items: center; gap: 4px; min-height: 44px; }
  .panel .seg.cmp button, .panel .fchip { min-height: 44px; }
}
/* Air paths (narrow cards, phones) and the dialog with the full diagram. */
.apg { display: grid; grid-template: auto minmax(60px, 1fr) minmax(60px, 1fr) auto / minmax(min-content, 1fr) minmax(90px, 170px) minmax(min-content, 1fr); column-gap: 6px; align-items: center; max-width: 420px; margin: 0 auto; }
.apk { margin-top: 12px; } .apk .k { min-width: 0; } .apk .lb { font-size: calc(12px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.apg .l { grid-column: 1; } .apg .r { grid-column: 3; text-align: right; margin: 0; }
.apg > span { grid-row: 1; font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.apg > span .lk { display: inline-flex; align-items: center; min-height: 44px; }
.apg > .apn { grid-row: 4; grid-column: 1 / -1; }
.apv { display: flex; flex-direction: column; justify-content: center; gap: 1px; min-width: 0; min-height: 44px; grid-row: 2; }
.apx ~ .apv { grid-row: 3; }
.apv small { font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.apv b { font-size: calc(20px * var(--pp-fs, 1)); font-weight: 500; font-variant-numeric: tabular-nums; white-space: nowrap; }
.apx { grid-column: 2; grid-row: 2 / 4; position: relative; }
.apx svg { display: block; width: 100%; fill: none; stroke: currentColor; stroke-width: 5; stroke-linecap: round; stroke-linejoin: round; }
.apx .ah { stroke-width: 3; }
.apx polygon { fill: var(--secondary-background-color); stroke: var(--divider-color); stroke-width: 1.5; }
.apm { position: absolute; inset: 0; margin: auto; width: 46%; height: 58%; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.apm[data-act] { cursor: pointer; }
.apm b { font-size: calc(18px * var(--pp-fs, 1)); font-weight: 600; white-space: nowrap; }
.apm.txt b { font-size: calc(14px * var(--pp-fs, 1)); }
.apm small { font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.apc { font-size: calc(13px * var(--pp-fs, 1)); padding: 4px 10px; border-radius: 99px; background: var(--secondary-background-color); color: var(--primary-text-color); }
.panel .apfull { font: inherit; font-size: calc(14px * var(--pp-fs, 1)); font-weight: 500; display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 44px; margin-top: 10px; border: 1px solid var(--divider-color); border-radius: 12px; background: none; color: var(--primary-text-color); cursor: pointer; }
.panel .apfull:first-child { margin-top: 0; }
.panel .apfull .li { width: 18px; height: 18px; }
.panel .sdlg .rsheet { width: min(760px, 100%); }
.panel .sdlg .dh { align-items: center; }
.panel .sdlg .dh .ds { margin: 0; color: var(--secondary-text-color); }
.panel .sdlg .rsheet .x { width: 44px; height: 44px; }
.panel .sdlg ha-card { background: none; box-shadow: none; border: 0; padding: 8px 0 0; }
.panel .sdlg .svgs { overscroll-behavior-x: contain; }
.panel .sdlg .svgs > svg { min-width: 680px; }
/* Settings behind the gear: a grouped sidebar beside the page; on phones the sidebar is the list of pages. */
.panel .hbtn.a { color: var(--tp); background: color-mix(in srgb, var(--primary-color) 12%, transparent); }
.panel .settings { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 0 24px; align-items: start; max-width: 1240px; margin: 0 auto; }
.panel .setgrp + .setgrp { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--divider-color); }
.panel .setgrp h3 { margin: 0; padding: 6px 12px; font-size: calc(12px * var(--pp-fs, 1)); font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--primary-text-color); }
.panel .setitem { font: inherit; font-size: calc(14px * var(--pp-fs, 1)); display: flex; align-items: center; gap: 10px; width: 100%; min-height: 40px; padding: 8px 12px; border: 0; border-radius: 10px; background: none; color: var(--primary-text-color); text-align: left; text-decoration: none; box-sizing: border-box; cursor: pointer; }
.panel .setitem:hover { background: var(--secondary-background-color); }
.panel .setitem:focus-visible { outline-offset: -2px; }
.panel .setitem.a { background: var(--primary-color); color: var(--pp-on-accent, #fff); font-weight: 500; }
.panel .setitem.a:focus-visible { outline-color: var(--pp-on-accent, #fff); }
/* Appearance: the choices as buttons, the chosen one filled with the accent. */
.panel .looktop { display: flex; align-items: center; gap: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--divider-color); }
.panel .setcard .looktop h3 { margin: 0; font-weight: 700; }
.panel .looksign { display: grid; place-items: center; flex: none; width: 38px; height: 38px; border-radius: 11px; color: var(--primary-color); background: color-mix(in srgb, var(--primary-color) 10%, transparent); }
.panel .setpick { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 24px; padding: 10px 0; font-size: calc(14px * var(--pp-fs, 1)); }
.panel .setpick > span { color: var(--secondary-text-color); font-weight: 500; }
.panel .setpick + .setpick { border-top: 1px solid var(--divider-color); }
.panel .picks { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1px; width: min(100%, calc(480px * var(--pp-fs, 1))); margin-left: auto; border: 1px solid var(--pbd); border-radius: 10px; background: var(--pbd); overflow: hidden; }
.panel .pick { font: inherit; font-size: calc(13px * var(--pp-fs, 1)); font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 38px; padding: 4px 8px; border: 0; border-radius: 0; background: var(--card-background-color); color: var(--primary-text-color); cursor: pointer; }
.panel .pick:hover:not(.a) { background: var(--secondary-background-color); }
.panel .pick:focus-visible { outline-offset: -3px; }
.panel .pick.a:focus-visible { outline-color: var(--pp-on-accent, #fff); }
.panel .pick.a { background: var(--primary-color); color: var(--pp-on-accent, #fff); }
.panel .swatch { width: 12px; height: 12px; border-radius: 50%; flex: none; }
.panel .pick.a .swatch { box-shadow: 0 0 0 2px var(--pp-on-accent, #fff); }
.panel .sett { flex: 1; min-width: 0; }
.panel .setname { display: block; overflow-wrap: anywhere; }
.panel .setitem small, .panel .setitem .setchip, .panel .setitem[data-v] > .li, .panel .setback { display: none; }
.panel .setchip { flex: none; padding: 3px 12px; border-radius: 99px; font-size: calc(13px * var(--pp-fs, 1)); font-weight: 500; white-space: nowrap; color: color-mix(in srgb, #f2a516 40%, var(--primary-text-color)); background: color-mix(in srgb, #f2a516 16%, transparent); }
.panel .setbody { min-width: 0; display: flex; flex-direction: column; gap: 12px; }
.panel .settitle { margin: 0; font-size: calc(20px * var(--pp-fs, 1)); font-weight: 500; }
.panel .setcard { display: block; min-width: 0; padding: 20px; background: var(--ha-card-background, var(--card-background-color)); border: 1px solid var(--divider-color); border-radius: 12px; box-shadow: var(--ha-card-box-shadow, none); }
.panel .setcard h3 { margin: 0 0 14px; font-size: calc(16px * var(--pp-fs, 1)); font-weight: 500; }
.panel .setrow { display: grid; grid-template-columns: minmax(0, 220px) minmax(0, 1fr); gap: 2px 16px; align-items: baseline; padding: 10px 0; border-top: 1px solid var(--divider-color); font-size: calc(14px * var(--pp-fs, 1)); }
.panel .setrow:first-child { border-top: 0; padding-top: 0; }
.panel .setrow span { color: var(--secondary-text-color); }
.panel .setrow b { min-width: 0; font-weight: 500; overflow-wrap: anywhere; }
.panel .setsens { width: 100%; border-collapse: collapse; font-size: calc(14px * var(--pp-fs, 1)); }
.panel .setsens th, .panel .setsens td { padding: 10px 16px 10px 0; text-align: left; vertical-align: top; overflow-wrap: break-word; border-top: 1px solid var(--divider-color); }
.panel .setsens tr > :last-child { padding-right: 0; }
.panel .setsens thead th { border-top: 0; font-size: calc(12px * var(--pp-fs, 1)); font-weight: 500; color: var(--secondary-text-color); }
.panel .setsens tbody th { width: 22%; font-weight: 500; }
.panel .setsens td { width: 39%; }
.panel .setunset { color: var(--secondary-text-color); }
.panel .setsens + .setnote { padding-top: 10px; border-top: 1px solid var(--divider-color); }
@media (max-width: 640px) {
  .panel .setrow { grid-template-columns: minmax(0, 1fr); }
  .panel .pick { min-height: 44px; }
  .panel .setsens, .panel .setsens tbody, .panel .setsens tr, .panel .setsens th, .panel .setsens td { display: block; width: auto; }
  .panel .setsens thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .panel .setsens tr { padding: 10px 0; border-top: 1px solid var(--divider-color); }
  .panel .setsens tbody th, .panel .setsens tbody td { width: auto; padding: 2px 0; border: 0; }
  .panel .setsens td::before { content: attr(data-label) ": "; color: var(--secondary-text-color); }
  .panel .setsens tr.none { display: flex; justify-content: space-between; gap: 12px; }
  .panel .setsens tr.none td:last-child { display: none; }
  .panel .setsens tr.none td::before { content: none; }
}
.panel .setrows + .setnote { padding-top: 10px; border-top: 1px solid var(--divider-color); }
.panel .setsw .row { min-height: 44px; }
.panel .setsw .prefrow { flex-wrap: wrap; }
.panel .setsw .sp { flex: none; }
.panel .setsw h3 + .row { border-top: 0; }
.panel .setsw .pseg { margin-top: 0; }
.panel .setnote { margin: 8px 0 0; font-size: calc(14px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.panel .setbtn { font: inherit; font-size: calc(14px * var(--pp-fs, 1)); font-weight: 500; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; gap: 10px; min-height: 44px; padding: 8px 16px; border: 1px solid var(--pbd); border-radius: 10px; background: none; color: var(--primary-text-color); text-decoration: none; cursor: pointer; }
.panel .setbtn:hover, .panel .helprow:hover { background: var(--secondary-background-color); }
.panel .setcard > .setbtn { margin-top: 12px; }
.panel .helphead { display: flex; align-items: center; gap: 16px; }
.panel .helphead .logo { width: 56px; height: 56px; }
.panel .helphead .logo img { width: 44px; height: 44px; }
.panel .helphead > div { min-width: 0; }
.panel .helphead b { font-size: calc(16px * var(--pp-fs, 1)); font-weight: 500; }
.panel .helphead .setnote { margin: 4px 0 0; }
.panel .helplink { display: inline-flex; align-items: center; min-height: 32px; font-size: calc(14px * var(--pp-fs, 1)); color: var(--tp); }
.panel .helpcols { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: 12px; }
.panel .helprow { display: flex; align-items: center; gap: 12px; min-height: 44px; font-size: calc(14px * var(--pp-fs, 1)); color: var(--primary-text-color); text-decoration: none; }
.panel button.helprow { font-family: inherit; width: 100%; padding: 0; border: 0; border-top: 1px solid var(--divider-color); background: none; text-align: left; cursor: pointer; }
.panel .helprow + .helprow { border-top: 1px solid var(--divider-color); }
.panel .helpbtns { display: flex; flex-direction: column; gap: 10px; max-width: 260px; margin-top: 12px; }
.panel .helpbtns .setbtn { justify-content: flex-start; padding-inline: 20px; }
.panel .helpbtns .setbtn:first-child .li { fill: currentColor; }
.panel .setmark { margin: 0; font-size: calc(12px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
@media (max-width: 640px) {
  .panel .settings { display: block; }
  .panel .settings[data-open="0"] .setbody, .panel .settings[data-open="1"] .setnav { display: none; }
  .panel .setgrp { overflow: hidden; background: var(--ha-card-background, var(--card-background-color)); border: 1px solid var(--ha-card-border-color, var(--pbd)); border-radius: var(--ha-card-border-radius, 18px); }
  .panel .setgrp + .setgrp { padding-top: 0; border-top: 1px solid var(--ha-card-border-color, var(--pbd)); }
  .panel .setgrp h3 { padding: 14px 16px 10px; }
  .panel .setitem, .panel .setitem.a { min-height: 56px; padding: 10px 16px; border-top: 1px solid var(--divider-color); border-radius: 0; background: none; color: var(--primary-text-color); font-size: calc(16px * var(--pp-fs, 1)); font-weight: 400; }
  .panel .setitem:hover { background: var(--secondary-background-color); }
  .panel .setitem small { display: block; margin-top: 2px; font-size: calc(14px * var(--pp-fs, 1)); color: var(--secondary-text-color); overflow-wrap: anywhere; }
  .panel .setitem .setchip { display: inline-block; }
  .panel .setitem[data-v] > .li { display: block; color: var(--secondary-text-color); }
  .panel .setback { font: inherit; font-size: calc(16px * var(--pp-fs, 1)); display: inline-flex; align-self: flex-start; align-items: center; gap: 6px; min-height: 44px; padding: 0 8px 0 0; border: 0; background: none; color: var(--tp); cursor: pointer; }
  .panel .helplink { min-height: 44px; }
  .panel .helpbtns { max-width: none; }
  .panel .helpbtns .setbtn { justify-content: center; }
  .panel .setsw ha-switch { display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; }
  .panel .setsw .pseg button { min-width: 44px; min-height: 44px; }
}
/* Global search: a dialog over the page, the whole screen on phones. */
.panel .palscrim { position: fixed; inset: 0; z-index: 20; padding: 10vh 16px 16px; background: rgba(0, 0, 0, .45); }
.panel .pal { display: flex; flex-direction: column; max-width: 560px; max-height: 80vh; margin: 0 auto; overflow: hidden; background: var(--card-background-color); border-radius: 14px; box-shadow: 0 12px 40px rgba(0, 0, 0, .35); }
.panel .palin { display: flex; align-items: center; gap: 12px; flex: none; min-height: 56px; padding: 0 16px; border-bottom: 1px solid var(--divider-color); color: var(--secondary-text-color); }
.panel .palin:focus-within { border-bottom: 2px solid var(--primary-color); }
.panel .palin input { flex: 1; min-width: 0; height: 44px; border: 0; padding: 0; background: none; outline: none; font: inherit; font-size: calc(16px * var(--pp-fs, 1)); color: var(--primary-text-color); text-overflow: ellipsis; }
.panel .palx { display: none; flex: none; width: 44px; height: 44px; margin-right: -10px; border: 0; border-radius: 50%; padding: 0; place-items: center; background: none; color: var(--primary-text-color); cursor: pointer; }
.panel .pallist { flex: 0 1 auto; min-height: 0; overflow: auto; overscroll-behavior: contain; }
.panel .palgrp { padding: 12px 16px 4px; font-size: calc(12px * var(--pp-fs, 1)); font-weight: 500; text-transform: uppercase; letter-spacing: .05em; color: var(--secondary-text-color); }
.panel .palopt { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 4px 16px; cursor: pointer; scroll-margin: 32px 0 4px; }
.panel .palopt:hover { background: var(--secondary-background-color); }
.panel .palopt[aria-selected="true"] { background: color-mix(in srgb, var(--primary-color) 14%, transparent); }
.panel .palic { width: 32px; height: 32px; border-radius: 9px; display: grid; place-items: center; flex: none; background: var(--secondary-background-color); color: var(--primary-text-color); }
.panel .palic .li { width: 18px; height: 18px; }
.panel .palopt b { min-width: 0; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.panel .palopt[aria-selected="true"] b { color: var(--tp); }
.panel .palopt small { min-width: 0; margin-left: auto; padding-left: 8px; font-size: calc(12px * var(--pp-fs, 1)); color: var(--secondary-text-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.panel .palopt:hover small, .panel .palopt[aria-selected="true"] small { color: var(--primary-text-color); }
.panel .palnone { padding: 20px 16px; color: var(--secondary-text-color); overflow-wrap: anywhere; }
.panel .palnone[hidden] { display: none; }
.panel .palcount { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.panel .palfoot { display: flex; flex-wrap: wrap; gap: 6px 16px; flex: none; padding: 10px 16px; border-top: 1px solid var(--divider-color); font-size: calc(12px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.panel .pal kbd { font: 11px ui-monospace, Menlo, monospace; padding: 1px 6px; border: 1px solid var(--divider-color); border-radius: 5px; background: var(--secondary-background-color); color: var(--primary-text-color); }
@media (max-width: 640px) {
  .panel .palscrim { padding: 0; }
  .panel .pal { max-width: none; height: 100%; max-height: none; border-radius: 0; padding-top: env(safe-area-inset-top, 0px); }
  .panel .palx { display: grid; }
  .panel .palfoot, .panel .palin kbd { display: none; }
  .panel .pallist { flex: 1 1 auto; padding-bottom: env(safe-area-inset-bottom, 0px); }
  .panel .palopt { display: grid; grid-template-columns: auto minmax(0, 1fr); align-content: center; column-gap: 12px; min-height: 56px; padding: 8px 16px; }
  .panel .palic { grid-column: 1; grid-row: 1 / span 2; }
  .panel .palopt b, .panel .palopt small { grid-column: 2; white-space: normal; overflow-wrap: anywhere; }
  .panel .palopt b:last-child { grid-row: 1 / span 2; align-self: center; }
  .panel .palopt small { margin: 0; padding: 0; font-size: calc(13px * var(--pp-fs, 1)); }
}
/* History tab: the sections share one surface, separated by lines. */
.panel .hsurf { display: flex; flex-direction: column; gap: 12px; }
/* Hot water, history and diagnostics: the same bordered cards with quiet uppercase titles as the rooms tab. */
.panel .hsurf ha-card, .panel .twc ha-card, .panel .dstack ha-card { background: var(--ha-card-background, var(--card-background-color)); border: 1px solid var(--divider-color); border-radius: 12px; box-shadow: var(--ha-card-box-shadow, none); padding: 14px; }
.panel .hsurf .h, .panel .twc .h, .panel .dstack .h { font-size: calc(12px * var(--pp-fs, 1)); text-transform: uppercase; letter-spacing: .05em; border-bottom: 0; padding-bottom: 0; }
.panel .h .r { text-transform: none; letter-spacing: 0; }
.panel .mchips { gap: 8px; }
.panel .mchips .vbtn, .panel .vbtn[data-act="hcmp"], .panel .vbtn[data-act="twcmp"], .panel .dstack .vbtn { border: 1px solid var(--divider-color); border-radius: 99px; background: transparent; color: var(--primary-text-color); padding: 6px 14px; min-height: 36px; }
.panel .mchips .vbtn.a, .panel .vbtn[data-act="hcmp"].a, .panel .vbtn[data-act="twcmp"].a { border-color: var(--primary-color); background: color-mix(in srgb, var(--primary-color) 10%, transparent); color: var(--tp); font-weight: 500; }
.panel .mchips .twrefs { margin-left: auto; }
/* Hot water head card: decision, releases and the programs of the last 24 hours. */
.panel .twhead { display: grid; gap: 14px; margin-bottom: 12px; padding: 16px; border-radius: 12px; border: 1px solid var(--divider-color); box-shadow: var(--ha-card-box-shadow, none); background: var(--ha-card-background, var(--card-background-color)); }
.panel .twst > ha-icon { --mdc-icon-size: 24px; width: 44px; height: 44px; border-radius: 10px; color: color-mix(in srgb, var(--c) 70%, var(--primary-text-color)); background: color-mix(in srgb, var(--c) 15%, transparent); }
.panel .twchips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.panel .twchips .chip { display: inline-flex; margin: 0; font-size: calc(12px * var(--pp-fs, 1)); font-weight: 500; }
.panel .twchips .chip:not(.w):not(.r) { background: var(--secondary-background-color); color: var(--primary-text-color); }
.panel .twrw { display: flex; align-items: center; gap: 12px; min-height: 60px; border-top: 1px solid var(--divider-color); font-size: calc(14px * var(--pp-fs, 1)); }
.panel .twrw:last-child { border-bottom: 1px solid var(--divider-color); }
.panel .twrw .ic { width: 32px; height: 32px; border-radius: 9px; display: grid; place-items: center; flex: none; --mdc-icon-size: 18px; color: color-mix(in srgb, var(--kc) 75%, var(--primary-text-color)); background: color-mix(in srgb, var(--kc) 15%, transparent); }
.panel .twrw .l { flex: 1; min-width: 0; }
.panel .twrw b { font-size: calc(18px * var(--pp-fs, 1)); font-weight: 500; white-space: nowrap; font-variant-numeric: tabular-nums; }
.panel .twrw .go { width: 16px; flex: none; display: flex; color: var(--secondary-text-color); } .panel .twrw .go .li { width: 16px; height: 16px; }
.panel .setsw .twstp .round { width: 44px; height: 44px; min-width: 44px; border-radius: 10px; }
.panel .setsw .twstp b { min-width: 72px; }
.panel .tw-op .twt .twstp .round { width: 32px; height: 32px; min-width: 32px; border-radius: 8px; }
@media (pointer: coarse) { .panel .tw-op .twt .twstp .round { width: 36px; height: 36px; min-width: 36px; } }
@container (max-width: 420px) { .panel .tw-op .twt .twstp .round { width: 44px; height: 44px; min-width: 44px; } }
.panel .twsc2.mini { height: 36px; margin-top: 12px; } .panel .twsc2.mini .twbar { top: 0; height: 8px; border-radius: 4px; }
.panel .twsc2.mini .tk { top: -3px; height: 14px; } .panel .twsc2.mini .twpt { top: 9px; } .panel .twsc2.mini .twpl { top: 19px; }
.panel .twsc2.mini .twax { top: 19px; } .panel .twsc2.mini .twax span { transform: none; } .panel .twsc2.mini .twax .lo { left: 0; } .panel .twsc2.mini .twax .hi { right: 0; }
.panel .tw-op .twts { margin-top: 8px; }
.panel .twleg { margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--divider-color); font-size: calc(13px * var(--pp-fs, 1)); }
.panel .twleg .lh { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; } .panel .twleg .lh b { font-size: calc(14px * var(--pp-fs, 1)); font-weight: 500; }
.panel .twleg .lh .chip { font-size: calc(12px * var(--pp-fs, 1)); padding: 2px 8px; }
.panel .twleg .setbtn { margin-left: auto; min-height: 36px; padding: 6px 12px; } .panel .setbtn:disabled { opacity: .5; cursor: default; }
@media (pointer: coarse) { .panel .twleg .setbtn { min-height: 44px; } }
.panel .twleg .rows .f { display: flex; justify-content: flex-start; flex-wrap: wrap; gap: 0 6px; padding: 2px 0; border: 0; }
.panel .twleg .rows .f b { font-weight: 500; }
.panel .twleg.run .rows .f { justify-content: space-between; }
.panel .twleg .pbar { margin: 8px 0; }
.panel .twhy { border-top: 0; margin-top: 4px; flex-wrap: wrap; }
.panel .twhy .alink { display: inline-flex; align-items: center; gap: 2px; min-height: 44px; font-size: calc(13px * var(--pp-fs, 1)); font-weight: 500; } .panel .twhy .alink .li { width: 14px; height: 14px; }
@media (max-width: 640px) {
  .panel .mchips .vbtn, .panel .vbtn[data-act="hcmp"], .panel .vbtn[data-act="twcmp"], .panel .dstack .vbtn, .panel .rgrp .vbtn { min-height: 44px; }
  .panel .h .r.rng .vbtn[data-act="twcmp"] { justify-self: start; }
  .panel [data-act="ser"], .panel [data-act="hsts"] { min-height: 44px; }
}
.panel .rsheet { background: var(--card-background-color); }
.rsheet .grab { width: 36px; height: 4px; border-radius: 2px; background: var(--divider-color); margin: 0 auto 12px; position: relative; }
.rsheet .grab::after { content: ""; position: absolute; inset: -14px -40px -10px; } /* larger touch target for the swipe-down handle */
@media (max-width: 640px) { .rsheet .grab, .rsheet .dh { touch-action: none; } }
.rsheet .dh { display: flex; align-items: flex-start; gap: 10px; }
.rsheet .dh h3 { margin: 0; font-size: calc(18px * var(--pp-fs, 1)); font-weight: 500; }
.rsheet .ds { display: inline-flex; gap: 5px; align-items: center; font-size: calc(14px * var(--pp-fs, 1)); margin-top: 2px; color: color-mix(in srgb, var(--c) 55%, var(--primary-text-color)); --mdc-icon-size: 16px; }
.rsheet .dh .x { margin-left: auto; }
.rsheet .dring { display: flex; flex-direction: column; align-items: center; gap: 4px; margin-top: 6px; }
.rsheet .dring .ring { width: 210px; }
.rsheet .ring svg circle:first-child { stroke: var(--secondary-background-color); } /* the track must differ from the sheet background */
.rsheet .ring .c { inset: 22% 0 0 0; }
.rsheet .ring .c b { font-size: calc(40px * var(--pp-fs, 1)); }
.rsheet .ring .c small { font-size: calc(14px * var(--pp-fs, 1)); }
.rsheet .stp { margin-top: -10px; gap: 18px; }
.rsheet .stp .t b { font-size: calc(22px * var(--pp-fs, 1)); }
.rsheet .stp .t small { font-size: calc(13px * var(--pp-fs, 1)); }
.rsheet .mp { margin-top: 10px; }
.rsheet .dsec { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--divider-color); }
.rsheet .dsec h4 { margin: 0 0 8px; font-size: calc(13px * var(--pp-fs, 1)); font-weight: 500; color: var(--secondary-text-color); text-transform: uppercase; letter-spacing: .04em; }
.rsheet .rows .f { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 10px 0; border-top: 1px solid var(--divider-color); font-size: calc(15px * var(--pp-fs, 1)); }
.rsheet .rows .f:first-child { border-top: 0; } .rsheet .rows .f span { color: var(--secondary-text-color); } .rsheet .rows .f b { font-weight: 500; }
@media (max-width: 640px) { .rsheet .dring .ring { width: 190px; } }
/* History range switch inside the card header: one segmented group. */
.panel .rgrp { display: inline-flex; gap: 2px; padding: 2px; border-radius: 10px; background: var(--secondary-background-color); }
.panel .rgrp .vbtn { border-color: transparent; background: transparent; }
.panel .rgrp .vbtn.a { background: var(--card-background-color); box-shadow: 0 1px 3px #0002; color: var(--primary-text-color); font-weight: 500; }
@media (max-width: 640px) {
  .panel .h .r.rng { grid-template-columns: minmax(0, 1fr); }
  .panel .h .r.rng .rgrp { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); grid-row: 1; }
  .panel .h .r.rng .rgrp .vbtn { padding: 6px 2px; justify-content: center; white-space: nowrap; }
  .panel .h .r.rng .vbtn[data-act="hcmp"] { grid-row: 2; }
  .hst { grid-template-columns: repeat(var(--c, 3), minmax(0, 1fr)); row-gap: 1px; font-size: calc(13px * var(--pp-fs, 1)); }
  .hst .n { grid-column: 1 / -1; display: flex; align-items: center; min-width: 0; }
  .hst.hh .n { display: none; }
  .hst i { flex: none; }
}
.rows .f, .twctl { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 7px 0; border-top: 1px solid var(--divider-color); font-size: calc(14px * var(--pp-fs, 1)); }
.rows .f:first-child { border-top: none; }
.rows .f > span:first-child { color: var(--secondary-text-color); }
.twstp { display: inline-flex; align-items: center; gap: 8px; }
.twstp b { min-width: 46px; text-align: center; font-weight: 500; }
.twctl { border-top: 1px solid var(--divider-color); }
.twctl.first { border-top: none; padding-top: 0; }
.twctl small { display: block; font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); margin-top: 2px; }
.twname { margin: 4px 0 0; font-size: calc(15px * var(--pp-fs, 1)); font-weight: 500; }
.banner.i { background: color-mix(in srgb, var(--primary-color) 14%, transparent); color: var(--tp); }
.banner.go { cursor: pointer; }
.banner .bgo { margin-left: auto; display: inline-flex; align-items: center; gap: 2px; font-size: calc(13px * var(--pp-fs, 1)); font-weight: 400; opacity: .8; white-space: nowrap; }
.banner .bgo ha-icon { --mdc-icon-size: 16px; }
.twhero { display: flex; gap: 28px; align-items: center; justify-content: space-around; flex-wrap: wrap; }
.twhsvg { width: min(100%, 330px); height: auto; flex: none; }
.twside { flex: 1; min-width: 220px; max-width: 560px; }
.twm { background: var(--secondary-background-color); border-radius: 10px; padding: 12px 14px; min-width: 0; }
.twm small { display: block; font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); margin-bottom: 2px; }
.twm b { font-size: calc(22px * var(--pp-fs, 1)); font-weight: 500; }
.twhsvg .bub { opacity: 0; animation: twrise 3.2s ease-in infinite; }
@keyframes twrise { 0% { transform: translateY(0); opacity: 0; } 20% { opacity: .7; } 100% { transform: translateY(-135px); opacity: 0; } }
.twhsvg .fan { transform-box: view-box; transform-origin: 32px 33px; } /* the hub, not the middle of the blades */
.twhsvg.heat .fan { animation: twspin 1.4s linear infinite; }
@media (prefers-reduced-motion: reduce) { .twhsvg.heat .fan, .twhsvg .bub { animation: none; } }
@keyframes twspin { to { transform: rotate(360deg); } }
.twst { display: flex; gap: 12px; align-items: flex-start; min-width: 0; }
.twst > ha-icon { --mdc-icon-size: 28px; color: var(--c); flex: none; width: 48px; height: 48px; border-radius: 14px; display: grid; place-items: center; background: color-mix(in srgb, var(--c) 22%, transparent); }
.twst b { display: block; font-size: calc(18px * var(--pp-fs, 1)); font-weight: 500; }
.twst span, .twst small { display: block; font-size: calc(14px * var(--pp-fs, 1)); color: var(--secondary-text-color); margin-top: 1px; } .twst small { font-size: calc(12px * var(--pp-fs, 1)); }
.twsc2 { position: relative; height: 112px; margin: 2px 10px 0; }
.twsc2 .twbar { position: absolute; left: 0; right: 0; top: 44px; height: 12px; display: flex; border-radius: 6px; overflow: hidden; }
.twsc2 .twbar i { display: block; height: 100%; }
.twsc2 .tk { position: absolute; width: 2px; background: var(--primary-text-color); transform: translateX(-50%); }
.twsc2 .tk.l0 { top: 36px; height: 28px; } .twsc2 .tk.l1 { top: 18px; height: 46px; }
.twsc2 .lbl { position: absolute; transform: translateX(-50%); white-space: nowrap; font-size: calc(12px * var(--pp-fs, 1)); line-height: 1.2; }
.twsc2 .lbl.l0 { top: 18px; } .twsc2 .lbl.l1 { top: 0; }
.twpt { position: absolute; top: 60px; width: 0; height: 0; border-left: 6px solid transparent; border-right: 6px solid transparent; border-bottom: 9px solid var(--coral, #D85A30); transform: translateX(-50%); }
.twpl { position: absolute; top: 72px; transform: translateX(-50%); white-space: nowrap; font-size: calc(12px * var(--pp-fs, 1)); font-weight: 500; }
.twax { position: absolute; left: 0; right: 0; top: 96px; } .twax span { position: absolute; transform: translateX(-50%); font-size: calc(11px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.twlg { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: calc(12px * var(--pp-fs, 1)); color: var(--secondary-text-color); margin: 6px 0 14px; }
.twlg span { display: inline-flex; align-items: center; gap: 5px; } .twlg i { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
.twts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.twt { background: var(--secondary-background-color); border-radius: 10px; padding: 8px 6px 10px; text-align: center; min-width: 0; }
.twt small { display: block; font-size: calc(12px * var(--pp-fs, 1)); color: var(--secondary-text-color); margin-bottom: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.twt .twstp { justify-content: center; gap: 4px; } .twt .twstp b { min-width: 0; font-size: calc(18px * var(--pp-fs, 1)); }
.twt .twstp .round { width: 28px; height: 28px; min-width: 28px; }
@container (max-width: 480px) { .twt { padding: 8px 4px 10px; } .twt .twstp { gap: 2px; } .twt .twstp b { font-size: calc(16px * var(--pp-fs, 1)); } .twt .twstp .round ha-icon { --mdc-icon-size: 16px; } }
@container (max-width: 420px) { .twts { grid-template-columns: minmax(0, 1fr); } .twt { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 10px; text-align: left; } .twt small { margin: 0; } .twt .twstp { gap: 6px; } .twt .twstp .round { width: 34px; height: 34px; min-width: 34px; } .twt .twstp b { min-width: 52px; font-size: calc(18px * var(--pp-fs, 1)); } }
.twhy { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--divider-color); font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.rows .f b { font-weight: 500; }
.twstp .round { width: 30px; height: 30px; min-width: 30px; }
.twstp .round ha-icon { --mdc-icon-size: 16px; }
.twc { container-type: inline-size; }

.twgrid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-items: start; }
/* 24 h program strip */
.twday { min-width: 0; }
.twdb { position: relative; height: 22px; border-radius: 11px; overflow: hidden; background: color-mix(in srgb, var(--primary-text-color) 8%, transparent); }
.twdb i { position: absolute; top: 0; bottom: 0; opacity: .85; }
.twdb i.nowm { left: auto; right: 0; width: 3px; background: var(--primary-text-color); opacity: 1; }
.twdt { position: relative; height: 16px; margin-top: 4px; font-size: calc(11px * var(--pp-fs, 1)); color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
.twdt span { position: absolute; top: 0; } .twdt span.r { right: 0; font-weight: 500; color: var(--primary-text-color); }
.twday .twlg { margin: 4px 0 0; }
/* the "Messwerte" toggle looks like the other pill buttons */
.twhyb { font: inherit; font-size: calc(14px * var(--pp-fs, 1)); padding: 7px 14px 7px 10px; border: 0; border-radius: 999px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;
  background: var(--secondary-background-color); color: var(--primary-text-color); }
.twhyb:hover { background: color-mix(in srgb, var(--primary-text-color) 12%, var(--secondary-background-color)); }
.twhyb ha-icon { --mdc-icon-size: 18px; color: var(--secondary-text-color); }
.twhyb:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
@container (min-width: 1000px) {
  .twgrid { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); }
  .tw-hero { grid-column: 1; grid-row: 1; } .tw-op { grid-column: 2; grid-row: 1; }
  .tw-hero, .tw-op { align-self: stretch; } .panel .tw-hero > ha-card, .panel .tw-op > ha-card { height: 100%; box-sizing: border-box; } /* both cards end on one line */
  .tw-hist { grid-column: 1 / -1; grid-row: 2; } /* the history uses the full width */
  .panel .twhead { grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); align-items: center; gap: 24px; }
}
/* dashboard card: compact hot water section */
.twcard { container-type: inline-size; }
.twmain { display: flex; align-items: center; gap: 16px; padding: 4px 0 2px; }
.twmini { width: 48px; height: 64px; flex: none; }
.twtemp { font-size: calc(40px * var(--pp-fs, 1)); font-weight: 300; line-height: 1.05; font-variant-numeric: tabular-nums; } .twtemp small { font-size: calc(18px * var(--pp-fs, 1)); color: var(--secondary-text-color); }
.twsub { font-size: calc(13px * var(--pp-fs, 1)); color: var(--secondary-text-color); margin-top: 2px; }
.twcard .twts, .twcard .twday { margin-top: 12px; }
@container (max-width: 420px) { .twmini { width: 38px; height: 52px; } .twtemp { font-size: calc(34px * var(--pp-fs, 1)); } .twcard .twts { grid-template-columns: repeat(3, minmax(0, 1fr)); } .twcard .twt { display: block; text-align: center; padding: 8px 2px; } .twcard .twt .twstp b { min-width: 34px; font-size: calc(15px * var(--pp-fs, 1)); } .twcard .twt .twstp .round { width: 26px; height: 26px; min-width: 26px; } }
@media (pointer: coarse) { .vbtn, .fchip, .rseg button, .pseg button { min-height: 36px; } .ins .x { width: 40px; height: 40px; } .rsheet .x, .rsheet .close { min-width: 40px; min-height: 40px; } }
`;

let SHEET; // one constructable stylesheet shared by every card/panel instead of a <style> per render
export const sharedSheet = () => {
  if (SHEET === undefined) {
    try { SHEET = new CSSStyleSheet(); SHEET.replaceSync(CSS); } catch (e) { SHEET = null; }
  }
  return SHEET;
};

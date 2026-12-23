// Look of the side panel: three colour schemes (each light and dark) and the choice between Home
// Assistant's mode, light and dark. The colours are set as
// Home Assistant's own theme variables on the panel element, so the styles (and the Home Assistant
// elements inside) need no second set of names. The dashboard card keeps the Home Assistant theme.

// [light, dark]
export const SCHEMES = {
  ocean: {
    bg: ["#f4f6f9", "#0f1216"], surface: ["#ffffff", "#1b1f24"], line: ["#e1e5ea", "#2d333b"],
    text: ["#1b1f24", "#e6e9ed"], muted: ["#5b6270", "#9aa4b1"], soft: ["#eef1f4", "#2a3038"],
    accent: ["#0a6aa8", "#5bb2ea"], onAccent: ["#ffffff", "#0b1a26"],
  },
  forest: {
    bg: ["#f3f7f5", "#0e1513"], surface: ["#ffffff", "#1a2220"], line: ["#dce5e1", "#2b3733"],
    text: ["#1a201e", "#e4ebe8"], muted: ["#566360", "#98a8a2"], soft: ["#ecf1ef", "#26312e"],
    accent: ["#0f7a6b", "#5fd0be"], onAccent: ["#ffffff", "#08201c"],
  },
  graphite: {
    bg: ["#f5f4f2", "#141414"], surface: ["#ffffff", "#1f1f1e"], line: ["#e4e2de", "#33322f"],
    text: ["#1c1b19", "#ebeae7"], muted: ["#5c5853", "#a9a59f"], soft: ["#efeeeb", "#2c2c2a"],
    accent: ["#2f3a48", "#d4dae2"], onAccent: ["#ffffff", "#141820"],
  },
};

export const MODES = ["auto", "light", "dark"];
export const SIZES = { small: 12, normal: 14, large: 16 }; // base text size in px
export const DEFAULTS = { scheme: "ocean", mode: "auto", size: "normal" };
export const LOOK_KEY = "proxon_fwt_look"; // per Home Assistant user, cached per browser

/** A stored choice made valid: unknown values fall back to the defaults. */
export function cleanLook(raw) {
  const p = raw && typeof raw === "object" ? raw : {};
  return {
    scheme: typeof p.scheme === "string" && Object.hasOwn(SCHEMES, p.scheme) ? p.scheme : DEFAULTS.scheme,
    mode: MODES.includes(p.mode) ? p.mode : DEFAULTS.mode,
    size: typeof p.size === "string" && Object.hasOwn(SIZES, p.size) ? p.size : DEFAULTS.size,
  };
}

/** Whether the panel is dark: the choice, or Home Assistant's mode (the system setting without one). */
export function isDark(look, haDark) {
  if (look.mode !== "auto") return look.mode === "dark";
  if (typeof haDark === "boolean") return haDark;
  return !!globalThis.matchMedia?.("(prefers-color-scheme: dark)").matches;
}

/** The custom properties of a choice. */
export function tokens(look, dark) {
  const c = Object.fromEntries(Object.entries(SCHEMES[look.scheme]).map(([name, pair]) => [name, pair[dark ? 1 : 0]]));
  return {
    "--primary-color": c.accent,
    "--primary-text-color": c.text,
    "--secondary-text-color": c.muted,
    "--primary-background-color": c.bg,
    "--secondary-background-color": c.soft,
    "--card-background-color": c.surface,
    "--ha-card-background": c.surface,
    "--ha-card-border-color": c.line,
    "--ha-card-box-shadow": dark ? "0 1px 3px rgba(0, 0, 0, .4)" : "0 1px 3px rgba(16, 24, 40, .06)",
    "--divider-color": c.line,
    "--switch-checked-color": c.accent,
    "--switch-checked-button-color": c.accent,
    "--switch-checked-track-color": c.accent,
    "--pp-fs": String(+((SIZES[look.size] ?? SIZES.normal) / SIZES.normal).toFixed(3)), // factor of every text size
    "--pp-on-accent": c.onAccent, // not --text-primary-color: that one stays white on the darkened mode colours
  };
}

/** Sets the colours on the panel element. */
export function applyLook(host, look, haDark) {
  if (!host.style?.setProperty) return; // no element to colour (tests without a browser)
  const dark = isDark(look, haDark);
  for (const [name, value] of Object.entries(tokens(look, dark))) host.style.setProperty(name, value);
  host.style.colorScheme = dark ? "dark" : "light";
}

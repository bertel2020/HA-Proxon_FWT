// The global search of the side panel (Ctrl/Cmd+K, or the magnifier in the header): rooms and values, pages and actions.
// Pure functions; the entries and what they do come from the panel.
import { esc } from "./constants.js";
import { lineIcon } from "./icons.js";

export const PALETTE_GROUPS = ["devices", "pages", "actions"];

/** A text to compare: lower case, without accents, "ß" as "ss" and "CO₂" as "co2". */
const norm = (text) => String(text ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ß/g, "ss");
/** Without separators, so "co2" finds "CO 2" and "178.2" an address. */
const compact = (text) => text.replace(/[\s:.\-›/]/g, "");

/** Whether the letters of a token come in this order in a text from the start of one of its words. */
function inOrder(token, text) {
  for (let start = 0; start < text.length; start += 1) {
    if (text[start] !== token[0] || (start > 0 && !/[\s›.:\-/(„"“]/.test(text[start - 1]))) continue;
    let at = 0;
    for (const char of text.slice(start)) if (char === token[at]) at += 1;
    if (at === token.length) return true;
  }
  return false;
}

/** How well one token fits one text: 0 for not at all, more the better (whole text, its start, a word start, inside it). */
function tokenScore(token, raw) {
  const text = norm(raw);
  if (!text) return 0;
  if (text === token) return 100;
  if (text.startsWith(token)) return 60;
  const at = text.indexOf(token);
  if (at > 0) return /[\s›.:\-/(„"“]/.test(text[at - 1]) ? 40 : 20;
  const bare = compact(token);
  if (bare.length >= 2 && compact(text).includes(bare)) return 15;
  return token.length >= 4 && inOrder(token, text) ? 4 : 0;
}

/**
 * How well an entry fits the search: null where one of the words of the search fits nowhere,
 * else the sum over the words of the best fit, its label counting three times its other words.
 */
export function scoreEntry(query, entry) {
  const tokens = norm(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return 0;
  let total = 0;
  for (const token of tokens) {
    const best = Math.max(3 * tokenScore(token, entry.label), ...(entry.keywords ?? []).map((k) => tokenScore(token, k)));
    if (!best) return null;
    total += best;
  }
  return total;
}

/**
 * The results for a search: [{ id, items }] in the order devices, pages, actions, each ranked by scoreEntry
 * (the shorter label first on a tie, then the order given) and cut to `limit`; empty groups are left out.
 * Without a search: everything that is not searchOnly.
 */
export function searchPalette(query, entries, { limit = 6 } = {}) {
  const searching = norm(query).trim() !== "";
  return PALETTE_GROUPS.map((id) => {
    const own = (entries ?? []).filter((e) => e.group === id);
    const items = searching
      ? own
          .map((entry, i) => ({ entry, i, score: scoreEntry(query, entry) }))
          .filter((x) => x.score !== null)
          .sort((a, b) => b.score - a.score || a.entry.label.length - b.entry.label.length || a.i - b.i)
          .map((x) => x.entry)
      : own.filter((e) => !e.searchOnly);
    return { id, items: items.slice(0, limit) };
  }).filter((g) => g.items.length);
}

/** The option the chosen one moves to: one up or down (round), or with Tab to the first of the next (Shift+Tab: previous) group. */
export function paletteMove(groups, sel, key, shift = false) {
  const sizes = groups.map((g) => g.items.length);
  const total = sizes.reduce((a, b) => a + b, 0);
  if (!total) return 0;
  if (sel < 0) return key === "ArrowUp" ? total - 1 : key === "Tab" && shift ? total - sizes[sizes.length - 1] : 0; // nothing chosen
  if (key === "ArrowDown") return (sel + 1) % total;
  if (key === "ArrowUp") return (sel - 1 + total) % total;
  if (key === "Tab") {
    const starts = sizes.map((_, i) => sizes.slice(0, i).reduce((a, b) => a + b, 0));
    const here = starts.filter((s) => s <= sel).length - 1;
    return starts[(here + (shift ? -1 : 1) + starts.length) % starts.length];
  }
  return sel;
}

/**
 * The open search as HTML: a dialog with the field (a combobox for the list below it), the results and the keys at the foot.
 * The frame around the list never changes its structure, so that patching the page keeps the field (and what is typed).
 */
export function renderPalette(groups, { t, query, sel }) {
  let n = 0;
  const list = groups.map((g) => `<div role="group" aria-labelledby="pal-g-${g.id}"><div class="palgrp" id="pal-g-${g.id}" role="presentation">${esc(t(`pal_${g.id}`))}</div>${g.items.map((item) => {
    const at = n++;
    return `<div class="palopt" role="option" id="pal-o-${at}" data-act="palrun" data-pal="${at}" data-id="${esc(item.id)}" aria-selected="${at === sel}"><span class="palic">${lineIcon(item.icon)}</span><b>${esc(item.label)}</b>${item.sub ? `<small>${esc(item.sub)}</small>` : ""}</div>`;
  }).join("")}</div>`).join("");
  const none = n ? "" : t("pal_none", query.trim());
  const title = esc(t("search"));
  const key = (keys, label) => `<span>${keys.map((k) => `<kbd>${k}</kbd>`).join(" ")} ${esc(t(label))}</span>`;
  return `<div class="palscrim" data-act="palscrim"><div class="pal" role="dialog" aria-modal="true" aria-label="${title}" data-act="noop">
    <div class="palin">${lineIcon("search")}<input id="pal-q" type="text" role="combobox" aria-expanded="true" aria-controls="pal-list" aria-autocomplete="list"${n && sel >= 0 ? ` aria-activedescendant="pal-o-${sel}"` : ""} autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" placeholder="${esc(t("pal_ph"))}" aria-label="${title}" value="${esc(query)}"><kbd aria-hidden="true">Esc</kbd><button type="button" class="palx" data-act="palclose" aria-label="${esc(t("close"))}">${lineIcon("close")}</button></div>
    <div class="pallist" id="pal-list" role="listbox" aria-label="${esc(t("pal_results"))}">${list}</div>
    <div class="palnone"${n ? " hidden" : ""}>${esc(none)}</div>
    <div class="palcount" aria-live="polite">${esc(n ? (n === 1 ? t("pal_count_one") : t("pal_count", String(n))) : none)}</div>
    <div class="palfoot" aria-hidden="true">${key(["↑", "↓"], "pal_move")}${key(["↵"], "pal_open")}${key(["Tab"], "pal_next")}${key(["Esc"], "pal_close")}</div>
  </div></div>`;
}

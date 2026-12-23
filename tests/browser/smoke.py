"""Smoke test of the side panel in a real browser, against tests/browser/harness.html (sample data, no Home Assistant).

    pip install playwright && playwright install chromium
    python tests/browser/smoke.py
"""
from __future__ import annotations

import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

HARNESS = (Path(__file__).parent / "harness.html").resolve().as_uri()


def check(cond: bool, what: str) -> None:
    print(("ok   " if cond else "FAIL ") + what)
    if not cond:
        check.failed = True


check.failed = False


def main() -> int:
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--allow-file-access-from-files"])
        page = browser.new_page(viewport={"width": 1200, "height": 900})
        errors: list[str] = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(HARNESS)
        page.wait_for_function("customElements.get('proxon-fwt-panel') && document.getElementById('p')._d")
        # run in the page: the panel keeps its DOM in a shadow root
        js = lambda code: page.evaluate(f"(async () => {{ const el = document.getElementById('p'); const root = el.shadowRoot; {code} }})()"  # noqa: E731
        )
        show = lambda tab, **kw: js(  # noqa: E731
            f"el._tab = '{tab}'; " + "".join(f"el._{k} = {v!r}; " for k, v in kw.items()) + "el._sig = ''; el._update(); await new Promise(r => setTimeout(r, 200));"
        )

        show("overview")
        # heat pump, heat recovery, rooms, device filter and one hot water tile per heat pump (the sample data has one)
        check(js("return root.querySelectorAll('.ktile').length") == 5, "overview shows its five tiles")

        # a tile with a source but without a value shows a dash
        js("window.__hass.states['sensor.power_consumption'] = { ...window.__hass.states['sensor.power_consumption'], state: 'unavailable' }; el.hass = { ...window.__hass }; el._sig = ''; el._update(); await new Promise(r => setTimeout(r, 200));")
        check(js("return root.querySelector('.ktile .kv b').textContent") == "–", "a tile without a value shows a dash")
        js("window.__hass.states['sensor.power_consumption'] = { ...window.__hass.states['sensor.power_consumption'], state: '450' }; el.hass = { ...window.__hass };")

        # search: Ctrl+K, type a page name, Enter
        page.keyboard.press("Control+k")
        page.wait_for_timeout(200)
        check(js("return root.activeElement?.id") == "pal-q", "Ctrl+K opens the search with the field focused")
        page.keyboard.type("Verlauf")
        page.keyboard.press("Enter")
        page.wait_for_timeout(300)
        check(js("return el._tab === 'history' && !root.querySelector('.pal')"), "Enter opens the chosen page and closes the search")

        # settings: the gear opens the default page beside the sidebar, a row opens its page
        js("root.querySelector('.hbtn[data-act=settings]').click(); await new Promise(r => setTimeout(r, 200));")
        check(js("return root.querySelectorAll('.setnav .setitem').length") == 8, "the sidebar has seven pages and the integration link")
        # appearance: a scheme and light/dark colour the panel at once
        js("root.querySelector('.setitem[data-v=look]').click(); await new Promise(r => setTimeout(r, 200));")
        js("root.querySelector('.pick[data-v=\\'scheme|forest\\']').click(); root.querySelector('.pick[data-v=\\'mode|dark\\']').click(); await new Promise(r => setTimeout(r, 200));")
        check(js("return el.style.getPropertyValue('--primary-color') === '#5fd0be' && el.style.colorScheme === 'dark'"), "the chosen scheme and dark mode colour the panel")
        js("root.querySelector('.setitem[data-v=help]').click(); await new Promise(r => setTimeout(r, 200));")
        check(js("return !!root.querySelector('.helphead') && root.querySelectorAll('.helpbtns a').length === 4"), "help and info has the head card and the support buttons")

        show("rooms", rview="cards")
        check(js("return root.querySelectorAll('input.soll').length") == 7, "every room card has a target slider")
        before = js("return window.__calls.length")
        box = page.evaluate("(() => { const r = document.getElementById('p').shadowRoot.querySelector('input.soll').getBoundingClientRect(); return [r.x, r.y + r.height / 2, r.width]; })()")
        page.mouse.move(box[0] + box[2] * 0.4, box[1])
        page.mouse.down()
        page.mouse.move(box[0] + box[2] * 0.7, box[1], steps=8)
        page.mouse.up()
        page.wait_for_timeout(900)
        calls = js("return window.__calls")[before:]
        check(len(calls) == 1 and calls[0][:2] == ["climate", "set_temperature"], "dragging the slider writes the target once")
        check(not js("return !!root.querySelector('.rsheet')"), "the slider does not open the room dialog")

        kept = js("const a = root.querySelector('.rc'); window.__hass.states['climate.room1'] = { ...window.__hass.states['climate.room1'], attributes: { ...window.__hass.states['climate.room1'].attributes, current_temperature: 23.4 } }; el.hass = { ...window.__hass }; await new Promise(r => setTimeout(r, 200)); return a === root.querySelector('.rc') && root.querySelectorAll('.rc .rnow b')[1].textContent")
        check(kept == "23,4", "a new value updates the page without rebuilding the cards")

        js("root.querySelector('.rh[data-act=rtoggle]').click(); await new Promise(r => setTimeout(r, 200));")
        check(js("return !!root.querySelector('.rsheet .ring') && root.querySelectorAll('.rsheet .dsec').length === 2"), "room dialog opens with ring and two sections")
        before = js("return window.__calls.length")
        box = page.evaluate("(() => { const k = document.getElementById('p').shadowRoot.querySelector('.rsheet .knob').getBoundingClientRect(); return [k.x + k.width / 2, k.y + k.height / 2]; })()")
        page.mouse.move(*box)
        page.mouse.down()
        page.mouse.move(box[0] + 90, box[1] + 50, steps=8)
        page.mouse.up()
        page.wait_for_timeout(900)
        calls = js("return window.__calls")[before:]
        check(len(calls) == 1 and calls[0][:2] == ["climate", "set_temperature"], "dragging the ring dot in the dialog writes the target once")
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        check(not js("return !!root.querySelector('.rsheet')"), "Escape closes the dialog")

        show("history", histRange="1y")
        sub = js("return [...root.querySelectorAll('.h')].map((x) => x.textContent).join('|')")
        check("pro Monat" in sub, "the range switch applies to the cards below the chart")
        show("history", histRange="24h")
        check("pro Stunde" in js("return [...root.querySelectorAll('.h')].map((x) => x.textContent).join('|')"), "switching the range updates them again")

        # phones: no view scrolls sideways
        page.set_viewport_size({"width": 390, "height": 844})
        fits = "return document.documentElement.scrollWidth <= document.documentElement.clientWidth"
        for tab in ("overview", "rooms", "warm", "history", "diag"):
            show(tab)
            check(js(fits), f"390 px: {tab} does not scroll sideways")
        for name in (None, "connection", "rooms", "ventilation", "measures", "warm", "help"):
            show("settings", setPage=name or "")
            check(js(fits), f"390 px: settings {name or 'list'} does not scroll sideways")

        check(not errors, "no page errors" + (f": {errors[0]}" if errors else ""))
        browser.close()
    return 1 if check.failed else 0


if __name__ == "__main__":
    sys.exit(main())

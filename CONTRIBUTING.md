# Contributing

This started as a single-installation integration for one Proxon FWT unit.
There is a `pytest` suite for the logic that does not need Home Assistant
(fan stage restore, run statistics, register map, translations) and for the
coordinator (boost, PTC mask, statistics saving, link errors), which runs against
small stand-ins for the few `homeassistant.*` modules it imports. The side panel
and card have Node tests. `tests/integration/` runs the real integration inside a
test Home Assistant (`pytest-homeassistant-custom-component`) against a fake Modbus
unit: setup and unload, devices and entities, the served frontend files, panel,
services, writes, boost after a restart, diagnostics, config flow (TCP and serial), options flow and reconfigure.

## Local development

```bash
python3 -m py_compile custom_components/proxon_modbus/*.py
python3 -m pyflakes custom_components/proxon_modbus/*.py
python3 -m pytest -q tests
node --test tests/panel.test.mjs tests/panel-render.test.mjs
```

The panel also has a browser test against sample data (`tests/browser/harness.html`, no Home Assistant needed):

```bash
pip install playwright && playwright install chromium
python tests/browser/smoke.py
```

The integration tests need a newer Python (3.14 at the time of writing) and their own
environment; `pytest` picks the right set of tests depending on whether Home Assistant
is installed:

```bash
python3.14 -m venv .venv-ha && . .venv-ha/bin/activate
pip install pytest-homeassistant-custom-component
pip install $(python tests/ha_requirements.py)   # Modbus, frontend and Bluetooth packages of that Home Assistant version
python -m pytest -q tests
```

## Frontend layout

`custom_components/proxon_modbus/www/proxon-fwt-card.js` only registers the
elements; the code lives in ES modules under `www/lib/` (`text.js`, `styles.js`,
`constants.js`, `icons.js`, `base.js` plus method groups assembled in `compose.js`,
`card.js`, `panel.js`, `editor.js`; the panel's own parts are `panel-overview.js`,
`settings.js`, `palette.js` (search), `theme.js` (colour schemes) and `morph.js`).
There is no build step. The integration serves the whole
`www` folder below a path that contains its version, so the modules can import each
other by relative path and browsers fetch them anew after an update. Variable text
that ends up in a template has to go through `esc()`.

## Register map changes

The full register map lives in
[`custom_components/proxon_modbus/const.py`](custom_components/proxon_modbus/const.py),
with the reasoning and known assumptions in the "Register map" section of
[`docs/en/technical.md`](docs/en/technical.md#register-map). If you find a register that behaves differently than documented
there (scale, sign, or bit layout), please open an issue with the exact
raw value you observed and what it should decode to — the original vendor
parameter sheet this was reverse-engineered from is not part of this
repository, so issues are the only way to correct it.

## Integration icon

[`brands/`](brands/) has an icon ready to submit to the
[`home-assistant/brands`](https://github.com/home-assistant/brands)
repository — see [`brands/README.md`](brands/README.md) for why that's a
separate, one-time step and how to do it. Until that PR is merged, the
integration shows Home Assistant's generic icon; that's expected.

## Releases

1. Write the section `## <version> – <date>` in `CHANGELOG.en.md` and `CHANGELOG.md` and raise `version` in `custom_components/proxon_modbus/manifest.json` (the panel is served under that version, so the browser loads it anew).
2. Commit, push and wait for the checks (tests, hassfest, HACS) to pass.
3. `scripts/release.sh <version>` builds the release text (English and German section, support footer from `.github/release-footer.md`) and creates the GitHub release after you confirm. `--dry-run` only prints the text.

## Continuous integration

Two GitHub Actions run on every push/PR:

- `.github/workflows/hassfest.yaml` – validates the integration against Home
  Assistant's own integration requirements (manifest, translations, etc.).
- `.github/workflows/hacs.yaml` – validates the repository against HACS's
  requirements for a listed integration repository.

"""Night setback blueprint: triggers and guards (structure only; the behaviour needs a running Home Assistant)."""
from pathlib import Path

import pytest

yaml = pytest.importorskip("yaml")

BLUEPRINT = Path(__file__).resolve().parents[1] / "blueprints" / "automation" / "proxon_modbus" / "night_setback.yaml"


class _Loader(yaml.SafeLoader):
    pass


_Loader.add_constructor("!input", lambda loader, node: f"<input {loader.construct_scalar(node)}>")


def load():
    return yaml.load(BLUEPRINT.read_text(encoding="utf-8"), _Loader)


def test_applies_when_fan_auto_goes_off_and_when_the_stage_select_comes_back():
    triggers = load()["trigger"]
    auto = [t for t in triggers if t.get("platform") == "state" and t["entity_id"] == "<input fan_auto>"]
    assert auto and auto[0]["to"] == "off"
    back = [t for t in triggers if t.get("platform") == "state" and t["entity_id"] == "<input fan_stage>"]
    assert back and back[0]["from"] == "unavailable"


def test_a_select_that_is_not_the_operating_mode_is_rejected():
    bp = load()
    guard = next(c for c in bp["condition"] if c.get("condition") == "template")
    assert "eco_summer" in guard["value_template"] and "options" in guard["value_template"]
    assert bp["variables"]["mode_entity"] == "<input mode_select>"

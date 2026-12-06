"""CO2 blueprint: the previous mode must come back even when intensive ventilation could not be switched on."""
from pathlib import Path

import pytest

yaml = pytest.importorskip("yaml")

BLUEPRINT = Path(__file__).resolve().parents[1] / "blueprints" / "automation" / "proxon_modbus" / "co2_intensive_ventilation.yaml"


class _Loader(yaml.SafeLoader):
    pass


_Loader.add_constructor("!input", lambda loader, node: f"<input {loader.construct_scalar(node)}>")


def branches():
    action = yaml.load(BLUEPRINT.read_text(encoding="utf-8"), _Loader)["action"][0]["choose"]
    return {c["conditions"][0]["id"]: c["sequence"] for c in action}


def services(steps):
    out = []
    for step in steps:
        if "action" in step:
            out.append(step)
        for key in ("then", "else"):
            out += services(step.get(key, []))
    return out


def test_switching_on_failure_is_tolerated_and_rolled_back():
    high = branches()["high"]
    turn_on = next(s for s in services(high) if s["action"] == "switch.turn_on")
    assert turn_on["continue_on_error"] is True
    after = high[high.index(next(s for s in high if s.get("action") == "switch.turn_on")) + 1 :]
    rollback = [s for s in after if "if" in s]
    assert rollback and [s["action"] for s in services(rollback)] == ["scene.turn_on", "scene.delete"]


def test_low_branch_restores_the_mode_even_if_intensive_is_off():
    low = branches()["low"]
    # no top-level template condition that ends the run when the ventilation is already off
    assert not any(s.get("condition") == "template" for s in low)
    assert [s["action"] for s in services(low)] == ["switch.turn_off", "scene.turn_on", "scene.delete"]


def test_snapshot_is_taken_only_while_none_exists():
    high = branches()["high"]
    create = next(s for s in high if "if" in s and any(x.get("action") == "scene.create" for x in s["then"]))
    assert "not in" in create["if"][0]["value_template"], "a second 'high' must not store Comfort as the previous mode"
    assert not any(s.get("action") == "scene.create" for s in high), "no unguarded snapshot at the top level"

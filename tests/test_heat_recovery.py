def test_heat_recovery(logic):
    hr = logic.heat_recovery
    assert hr(21.0, 8.0, 11.0) == 77  # (21-11)/(21-8)
    assert hr(21.0, 8.0, 11.0, bypass=True) is None
    assert hr(21.0, 19.0, 20.0) is None  # difference too small
    assert hr(None, 8.0, 11.0) is None
    assert hr(21.0, 8.0, 25.0) == 0  # clamped
    assert hr(21.0, 8.0, 5.0) == 100  # clamped


def test_heat_recovery_with_preheater(logic):
    hr = logic.heat_recovery
    # preheater off (rise below 5 K): fresh air is the inlet
    assert hr(20.6, -1.7, 3.0, post_preheat=-0.7) == 79  # (20.6-3)/(20.6+1.7)
    # preheater on: inlet = -3.4 + 0.8 * 14.6 = 8.28
    assert hr(20.6, -3.4, 10.4, post_preheat=11.2) == 83  # (20.6-10.4)/(20.6-8.28)
    # without the old correction this was 43 %
    assert hr(20.6, -3.4, 10.4) == 43
    # missing sensor after the preheater: plain fresh air
    assert hr(20.6, -3.4, 10.4, post_preheat=None) == 43
    # bypass still wins; clamped like before
    assert hr(20.6, -3.4, 10.4, bypass=True, post_preheat=11.2) is None
    assert hr(20.6, -3.4, 5.0, post_preheat=11.2) == 100
    # difference to the corrected inlet too small
    assert hr(10.0, -3.0, 8.0, post_preheat=11.0) is None
    assert logic.exchanger_inlet(-3.4, 11.2) == -3.4 + 0.8 * 14.6
    assert logic.exchanger_inlet(-1.7, -0.7) == -1.7

from traces.self_time import self_ms


def test_self_time_with_no_children_is_the_duration() -> None:
    assert self_ms(0, 40, []) == 40


def test_self_time_subtracts_one_child() -> None:
    assert self_ms(0, 40, [(10, 25)]) == 25


def test_self_time_merges_overlapping_children() -> None:
    # Children cover 10-30 after the merge, not 15 + 15.
    assert self_ms(0, 40, [(10, 25), (20, 30)]) == 20


def test_self_time_is_zero_when_children_cover_the_span() -> None:
    assert self_ms(5, 20, [(5, 25)]) == 0

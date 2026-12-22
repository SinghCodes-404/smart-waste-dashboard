from types import SimpleNamespace

import pytest

from services.fleet_manager import _point_along, fit_to_truck, split_by_stream, top_up, waste_type


def bin_with(fill, id=None):
    return SimpleNamespace(id=id, current_fill_pct=fill, capacity_liters=120)


def test_batteries_send_a_bin_to_the_e_waste_truck():
    assert waste_type(["battery", "paper", "paper", "paper"]) == "e_waste"
    assert waste_type(["battery"] + ["paper"] * 9) == "dry_waste"
    assert waste_type([]) == "dry_waste"


def test_truck_is_never_overloaded_and_takes_the_fullest_bins():
    bins = [bin_with(50), bin_with(100), bin_with(90)]  # 30, 60 and 54 kg
    assert [b.current_fill_pct for b in fit_to_truck(bins, 115)] == [100, 90]


def test_truck_picks_up_bins_on_the_way_but_not_far_ones():
    full, close, far = bin_with(90, "BIN-12"), bin_with(60, "BIN-11"), bin_with(60, "BIN-15")
    assert [b.id for b in top_up([full], [far, close], 1000)] == ["BIN-12", "BIN-11"]
    assert top_up([full], [close], 60) == [full]  # no room left


def test_weight_is_split_without_losing_any():
    streams = split_by_stream(40, ["battery", "paper", "plastic", "other"])
    assert streams == {"ewaste": 10, "dry": 20, "landfill": 10}
    assert sum(split_by_stream(40, []).values()) == pytest.approx(40)


def test_position_moves_along_the_road_by_distance():
    path, reached = [[0, 0], [0, 1], [3, 1]], [0, 1, 4]
    assert _point_along(path, reached, 0) == [0, 0]
    assert _point_along(path, reached, 0.25) == [0, 1]
    assert _point_along(path, reached, 0.625) == [1.5, 1]
    assert _point_along(path, reached, 1) == [3, 1]

from itertools import permutations
import random

import pytest

from seed import BINS, YARD_LAT, YARD_LNG
from services.route_optimizer import (
    YARD_ID, nearest_neighbour, plan_route, road_km, road_path, route_km, route_legs, two_opt,
)

ALL_STOPS = [b["id"] for b in BINS]


def test_no_stops_means_no_trip():
    assert plan_route([]) == ([], 0.0, 0)


def test_single_stop_is_there_and_back():
    order, km, minutes = plan_route(["BIN-07"])
    assert order == ["BIN-07"]
    assert km == pytest.approx(road_km(YARD_ID, "BIN-07") + road_km("BIN-07", YARD_ID), abs=0.01)
    assert minutes == round(km / 30 * 60 + 2)


def test_every_stop_is_visited_once():
    order, _, _ = plan_route(ALL_STOPS)
    assert sorted(order) == sorted(ALL_STOPS)


def test_input_order_does_not_change_the_route():
    stops = ["BIN-01", "BIN-06", "BIN-13", "BIN-15", "BIN-18"]
    assert plan_route(stops) == plan_route(stops[::-1])


def test_two_opt_never_makes_a_route_longer():
    rng = random.Random(1)
    for _ in range(30):
        first = nearest_neighbour(rng.sample(ALL_STOPS, rng.randint(2, 12)))
        assert route_km(two_opt(first)) <= route_km(first) + 1e-9


def test_routes_are_close_to_the_shortest_possible():
    """Small enough to try every order, so the true shortest trip is known."""
    rng = random.Random(2)
    for _ in range(10):
        stops = rng.sample(ALL_STOPS, 6)
        shortest = min(route_km(list(p)) for p in permutations(stops))
        assert plan_route(stops)[1] <= shortest * 1.10 + 0.01


def test_road_data_matches_the_seeded_positions():
    """Fails if someone moves a bin and forgets to rebuild the road network."""
    places = {YARD_ID: (YARD_LAT, YARD_LNG), **{b["id"]: (b["lat"], b["lng"]) for b in BINS}}
    for stop, (lat, lng) in places.items():
        other = YARD_ID if stop != YARD_ID else "BIN-01"
        road_lat, road_lng = road_path(stop, other)[0]
        assert abs(road_lat - lat) < 0.005 and abs(road_lng - lng) < 0.005, stop


def test_route_legs_start_and_end_at_the_yard_and_add_up():
    legs = route_legs(["BIN-07", "BIN-03"])
    assert [leg["to"] for leg in legs] == ["BIN-07", "BIN-03", YARD_ID]
    assert legs[0]["path"][0] == road_path(YARD_ID, "BIN-07")[0]
    assert sum(leg["km"] for leg in legs) == pytest.approx(route_km(["BIN-07", "BIN-03"]))

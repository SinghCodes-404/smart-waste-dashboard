"""
Route planning.

Distances and road shapes between stops come from data/road_network.json
(see scripts/build_road_network.py). A stop is a bin id or "YARD".

plan_route() visits every stop once and returns to the yard:
  1. nearest neighbour gives a quick first order
  2. 2-opt keeps reversing sections of it while that makes the trip shorter
"""
import json
from functools import lru_cache
from pathlib import Path

YARD_ID = "YARD"
CITY_SPEED_KMH = 30.0
MINUTES_PER_STOP = 2

_NETWORK_FILE = Path(__file__).resolve().parent.parent / "data" / "road_network.json"


@lru_cache(maxsize=1)
def _legs() -> dict:
    return json.loads(_NETWORK_FILE.read_text())["legs"]


def road_km(a: str, b: str) -> float:
    """Driving distance from a to b. One-way streets make this differ from b to a."""
    return 0.0 if a == b else _legs()[f"{a}>{b}"]["km"]


def road_path(a: str, b: str) -> list[list[float]]:
    """The road from a to b as [lat, lng] points."""
    return [] if a == b else _legs()[f"{a}>{b}"]["path"]


def route_km(stops: list[str]) -> float:
    """Length of the round trip yard -> stops -> yard."""
    trip = [YARD_ID, *stops, YARD_ID]
    return sum(road_km(a, b) for a, b in zip(trip, trip[1:]))


def route_legs(stops: list[str]) -> list[dict]:
    """The trip leg by leg, for drawing it and for placing a truck along it."""
    trip = [YARD_ID, *stops, YARD_ID]
    return [{"to": b, "km": road_km(a, b), "path": road_path(a, b)} for a, b in zip(trip, trip[1:])]


def nearest_neighbour(stops: list[str]) -> list[str]:
    remaining, order, here = sorted(stops), [], YARD_ID
    while remaining:
        nearest = min(remaining, key=lambda s: road_km(here, s))
        remaining.remove(nearest)
        order.append(nearest)
        here = nearest
    return order


def two_opt(order: list[str]) -> list[str]:
    best, best_km = list(order), route_km(order)
    improved = True
    while improved:
        improved = False
        for i in range(len(best) - 1):
            for j in range(i + 2, len(best) + 1):
                candidate = best[:i] + best[i:j][::-1] + best[j:]
                km = route_km(candidate)
                if km < best_km - 1e-9:
                    best, best_km, improved = candidate, km, True
    return best


def plan_route(stops: list[str]) -> tuple[list[str], float, int]:
    """Returns (stops in driving order, distance in km, estimated minutes)."""
    if not stops:
        return [], 0.0, 0
    order = two_opt(nearest_neighbour(stops))
    km = route_km(order)
    minutes = round(km / CITY_SPEED_KMH * 60 + MINUTES_PER_STOP * len(order))
    return order, round(km, 2), minutes

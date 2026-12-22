"""
Builds data/road_network.json: the driving distance and road shape between
every pair of stops (all bins plus the yard).

The app only reads the saved file, so it needs no routing service at run time.
Run this again only after changing a position in seed.py:

    python scripts/build_road_network.py

Road data: OpenStreetMap contributors (ODbL). Routes: the OSRM demo server,
which asks for light use, so all legs are fetched in a handful of requests.
"""
import json
import sys
import time
import urllib.request
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND))

from seed import BINS, YARD_LAT, YARD_LNG  # noqa: E402

OSRM = "https://router.project-osrm.org/route/v1/driving/"
LEGS_PER_REQUEST = 60


def tour_of_all_pairs(ids):
    """A path that drives every ordered pair of stops exactly once (Euler tour)."""
    remaining = {a: [b for b in ids if b != a] for a in ids}
    stack, tour = [ids[0]], []
    while stack:
        here = stack[-1]
        if remaining[here]:
            stack.append(remaining[here].pop())
        else:
            tour.append(stack.pop())
    return tour[::-1]


def fetch_legs(stops, points):
    coords = ";".join(f"{points[s][1]},{points[s][0]}" for s in stops)
    url = f"{OSRM}{coords}?steps=true&geometries=geojson&overview=false&continue_straight=false"
    request = urllib.request.Request(url, headers={"User-Agent": "smart-waste-dashboard/1.0"})
    with urllib.request.urlopen(request, timeout=60) as response:
        body = json.load(response)
    if body["code"] != "Ok":
        raise RuntimeError(body)
    return body["routes"][0]["legs"]


def road_shape(leg):
    path = []
    for step in leg["steps"]:
        for lng, lat in step["geometry"]["coordinates"]:
            point = [round(lat, 5), round(lng, 5)]
            if not path or path[-1] != point:
                path.append(point)
    return path


def main():
    points = {"YARD": [YARD_LAT, YARD_LNG]}
    points.update({b["id"]: [b["lat"], b["lng"]] for b in BINS})

    tour = tour_of_all_pairs(list(points))
    legs = {}
    for start in range(0, len(tour) - 1, LEGS_PER_REQUEST):
        stops = tour[start:start + LEGS_PER_REQUEST + 1]
        for a, b, leg in zip(stops, stops[1:], fetch_legs(stops, points)):
            legs[f"{a}>{b}"] = {"km": round(leg["distance"] / 1000, 3), "path": road_shape(leg)}
        time.sleep(1.5)

    assert len(legs) == len(points) * (len(points) - 1)
    out = BACKEND / "data" / "road_network.json"
    out.write_text(json.dumps({
        "source": "OpenStreetMap contributors (ODbL), routed with OSRM",
        "points": points,
        "legs": dict(sorted(legs.items())),
    }, separators=(",", ":")) + "\n")
    print(f"Saved {len(legs)} legs to {out} ({out.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()

"""
Creates the starting data: 18 bins, 3 trucks and a week of made-up waste events and trips.
Everything here is simulated.

The server calls seed() by itself when the database is empty. Run this file to
wipe the data and start again:

    python seed.py
"""
import json
import random
from datetime import timedelta

from clock import IST_OFFSET, today_start_utc, utcnow
from database import SessionLocal, init_db
from models import Bin, Truck, WasteEvent, DispatchRoute, Collection, YardIntake

# Each bin sits at the centre of its sector as mapped in OpenStreetMap.
# The bins themselves are made up, so these are not surveyed positions.
BINS = [
    {"id": "BIN-01", "name": "Sector 9 Park",          "lat": 30.7474, "lng": 76.7939, "zone": "residential", "hw": False},
    {"id": "BIN-02", "name": "Sector 10 Market",        "lat": 30.7542, "lng": 76.7890, "zone": "commercial",  "hw": False},
    {"id": "BIN-03", "name": "Sector 22 Bus Stand",     "lat": 30.7334, "lng": 76.7713, "zone": "commercial",  "hw": False},
    {"id": "BIN-04", "name": "Sector 35 Gate",          "lat": 30.7261, "lng": 76.7599, "zone": "residential", "hw": False},
    {"id": "BIN-05", "name": "Sector 15 Garden",        "lat": 30.7530, "lng": 76.7727, "zone": "residential", "hw": False},
    {"id": "BIN-06", "name": "Sector 26 Grain Mkt",     "lat": 30.7300, "lng": 76.8091, "zone": "industrial",  "hw": False},
    {"id": "BIN-07", "name": "Sector 17 Plaza",         "lat": 30.7401, "lng": 76.7826, "zone": "commercial",  "hw": True},
    {"id": "BIN-08", "name": "Sector 43 Colony",        "lat": 30.7191, "lng": 76.7488, "zone": "residential", "hw": False},
    {"id": "BIN-09", "name": "Sector 20 Crossing",      "lat": 30.7212, "lng": 76.7816, "zone": "commercial",  "hw": False},
    {"id": "BIN-10", "name": "Sector 38 West",          "lat": 30.7487, "lng": 76.7385, "zone": "residential", "hw": False},
    {"id": "BIN-11", "name": "CU Main Gate",            "lat": 30.7700, "lng": 76.5760, "zone": "university",  "hw": False},
    {"id": "BIN-12", "name": "CU Library",              "lat": 30.7710, "lng": 76.5780, "zone": "university",  "hw": False},
    {"id": "BIN-13", "name": "Sector 44 Market",        "lat": 30.7129, "lng": 76.7541, "zone": "commercial",  "hw": False},
    {"id": "BIN-14", "name": "Sector 7 Residential",    "lat": 30.7359, "lng": 76.8043, "zone": "residential", "hw": False},
    {"id": "BIN-15", "name": "Industrial Area Ph-1",    "lat": 30.7054, "lng": 76.8010, "zone": "industrial",  "hw": False},
    {"id": "BIN-16", "name": "Industrial Area Ph-2",    "lat": 30.6981, "lng": 76.7880, "zone": "industrial",  "hw": False},
    {"id": "BIN-17", "name": "Sector 32 Park",          "lat": 30.7084, "lng": 76.7753, "zone": "residential", "hw": False},
    {"id": "BIN-18", "name": "PGI Hospital Road",       "lat": 30.7635, "lng": 76.7748, "zone": "commercial",  "hw": False},
]

TRUCKS = [
    {"id": "TRUCK-A", "type": "dry_waste", "capacity_kg": 1000.0},
    {"id": "TRUCK-B", "type": "e_waste",   "capacity_kg":  500.0},
    {"id": "TRUCK-C", "type": "mixed",     "capacity_kg":  800.0},
]

YARD_LAT = 30.7553
YARD_LNG = 76.7385


# Chance of each waste type per zone
WASTE_DISTRIBUTION = {
    "residential": {"paper": 0.65, "battery": 0.10, "plastic": 0.20, "other": 0.05},
    "commercial":  {"paper": 0.50, "battery": 0.05, "plastic": 0.35, "other": 0.10},
    "industrial":  {"paper": 0.20, "battery": 0.30, "plastic": 0.25, "other": 0.25},
    "university":  {"paper": 0.70, "battery": 0.08, "plastic": 0.15, "other": 0.07},
}

# Starting fill levels for the demo: three bins are full enough to send trucks straight away
DEMO_FILLS = {
    "BIN-01": 34, "BIN-02": 82, "BIN-03": 81, "BIN-04": 55, "BIN-05": 45, "BIN-06": 63,
    "BIN-08": 38, "BIN-09": 71, "BIN-10": 29, "BIN-11": 42, "BIN-12": 35, "BIN-13": 66,
    "BIN-14": 51, "BIN-15": 84, "BIN-16": 68, "BIN-17": 43, "BIN-18": 57,
}

# How busy each zone is on weekdays and at weekends
ITEMS_PER_ZONE = {
    "residential": (0.9, 1.3), "commercial": (1.2, 1.5), "industrial": (1.0, 0.5), "university": (1.1, 0.4),
}

HISTORY_DAYS = 7
TRIP_HOURS = range(6, 22, 2)  # one trip leaves in each of these two-hour slots


def random_label(zone: str) -> str:
    weights = WASTE_DISTRIBUTION[zone]
    return random.choices(list(weights), weights=list(weights.values()))[0]


def _history(now):
    """
    Today so far and the finished days before it, so the charts have something
    to show on first start. Follows the same busy hours as the live simulation.
    """
    from services.simulation_engine import time_multiplier

    hours = range(24)
    weights = [time_multiplier(hour) for hour in hours]
    for days_ago in range(HISTORY_DAYS + 1):
        midnight = today_start_utc() - timedelta(days=days_ago)
        weekend = (midnight + IST_OFFSET).weekday() >= 5
        for b in BINS:
            if b["hw"]:
                continue
            count = random.randint(24, 40) * ITEMS_PER_ZONE[b["zone"]][weekend]
            for hour in random.choices(hours, weights=weights, k=round(count)):
                when = midnight + timedelta(hours=hour, seconds=random.randint(0, 3599))
                if when < now:
                    yield WasteEvent(bin_id=b["id"], label=random_label(b["zone"]), source="simulation", timestamp=when)


def _add_past_trips(db, now):
    """A week of finished trips, so the truck and yard pages are not blank on first start."""
    from services.fleet_manager import estimate_weight
    from services.route_optimizer import plan_route

    city_bins = [b for b in BINS if not b["hw"] and b["zone"] != "university"]
    for day in range(HISTORY_DAYS):
        midnight = today_start_utc() - timedelta(days=day)
        for i, hour in enumerate(TRIP_HOURS):
            back = midnight + timedelta(hours=hour, minutes=random.randint(50, 115))
            if back > now - timedelta(minutes=5):
                break
            truck = TRUCKS[(i + day) % len(TRUCKS)]
            bins = {b["id"]: b for b in random.sample(city_bins, random.randint(2, 4))}
            stops, km, minutes = plan_route(list(bins))
            route = DispatchRoute(
                truck_id=truck["id"], bin_sequence=json.dumps(stops), status="completed",
                distance_km=km, estimated_time_min=minutes,
                started_at=back - timedelta(minutes=minutes), completed_at=back,
            )
            db.add(route)
            db.flush()

            total = {"ewaste": 0.0, "dry": 0.0, "landfill": 0.0}
            for bin_id in stops:
                weight = estimate_weight(random.uniform(60, 95), 120)
                share = WASTE_DISTRIBUTION[bins[bin_id]["zone"]]
                total["ewaste"] += weight * share["battery"]
                total["dry"] += weight * (share["paper"] + share["plastic"])
                total["landfill"] += weight * share["other"]
                db.add(Collection(
                    bin_id=bin_id, truck_id=truck["id"], route_id=route.id,
                    waste_type=truck["type"], weight_kg=weight, collected_at=back,
                ))
            db.add(YardIntake(
                route_id=route.id, total_weight_kg=round(sum(total.values()), 1),
                ewaste_kg=round(total["ewaste"], 1), dry_waste_kg=round(total["dry"], 1),
                landfill_kg=round(total["landfill"], 1), processed_at=back,
            ))


def is_empty() -> bool:
    db = SessionLocal()
    try:
        return db.query(Bin).count() == 0
    finally:
        db.close()


def seed(fills: dict | None = None, past_trips: bool = True):
    """Wipes everything and starts fresh. Bins missing from `fills` get a random level."""
    init_db()
    fills = fills or {}
    now = utcnow()
    db = SessionLocal()
    try:
        # Children first, so no row points at something already deleted
        for table in (YardIntake, Collection, DispatchRoute, WasteEvent, Bin, Truck):
            db.query(table).delete()

        for b in BINS:
            # BIN-07 is the prototype bin: it starts empty and only fills from the Edge Node page
            fill = 0.0 if b["hw"] else fills.get(b["id"], random.uniform(15, 72))
            db.add(Bin(
                id=b["id"],
                name=b["name"],
                zone=b["zone"],
                latitude=b["lat"],
                longitude=b["lng"],
                current_fill_pct=round(fill, 1),
                is_hardware=b["hw"],
                last_collection=now - timedelta(hours=random.randint(1, 24)),
            ))
        for t in TRUCKS:
            db.add(Truck(**t, current_lat=YARD_LAT, current_lng=YARD_LNG))
        db.flush()
        db.add_all(_history(now))
        if past_trips:
            _add_past_trips(db, now)
        db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    seed()
    print(f"Created {len(BINS)} bins, {len(TRUCKS)} trucks and {HISTORY_DAYS} days of simulated events and trips.")

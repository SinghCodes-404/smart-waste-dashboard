"""
Fleet manager: gives full bins to trucks and drives the trucks.

dispatch_pending_bins() groups bins by waste type, picks an idle truck for each
group, plans the route and starts one background task per truck. That task
(_drive_route) follows the road yard -> bins -> yard, records each pickup and
broadcasts every change to the dashboard.
"""
import asyncio
import json
from bisect import bisect_right
from itertools import accumulate
from math import cos, hypot, radians
from typing import Optional

from clock import utcnow
from database import SessionLocal
from models import Bin, Collection, DispatchRoute, Truck, WasteEvent, YardIntake
from seed import YARD_LAT, YARD_LNG
from services.route_optimizer import CITY_SPEED_KMH, YARD_ID, plan_route, road_km, road_path
from services.websocket_manager import manager

COLLECTED_FILL_PCT = 5.0
KG_PER_LITRE = 0.5
TOP_UP_FILL_PCT = 55.0  # a passing truck also empties bins this full...
TOP_UP_DETOUR_KM = 3.0  # ...if that adds no more than this to its trip
E_WASTE_SHARE = 0.25  # bins with at least this share of batteries go to the e-waste truck

# Preferred truck order per waste type; falls down the list when a truck is busy
TRUCK_PREFERENCE = {
    "e_waste":   ["TRUCK-B", "TRUCK-C", "TRUCK-A"],
    "dry_waste": ["TRUCK-A", "TRUCK-C", "TRUCK-B"],
}

# Where each kind of waste ends up at the yard
STREAM = {"battery": "ewaste", "paper": "dry", "plastic": "dry", "pencap": "dry", "other": "landfill"}

_driving: set[asyncio.Task] = set()

# How far each truck on the road has driven, by route id
km_driven: dict[int, float] = {}


# ── Bins and trucks ───────────────────────────────────────────────────────────

def estimate_weight(fill_pct: float, capacity_liters: int) -> float:
    return round(fill_pct / 100 * capacity_liters * KG_PER_LITRE, 1)


def _recent_labels(bin_id: str, db) -> list[str]:
    rows = (
        db.query(WasteEvent.label)
        .filter(WasteEvent.bin_id == bin_id)
        .order_by(WasteEvent.timestamp.desc())
        .limit(10)
        .all()
    )
    return [label for (label,) in rows]


def waste_type(labels: list[str]) -> str:
    if labels and labels.count("battery") / len(labels) >= E_WASTE_SHARE:
        return "e_waste"
    return "dry_waste"


def split_by_stream(weight_kg: float, labels: list[str]) -> dict[str, float]:
    """Shares a pickup's weight between the yard's streams, using what the bin last saw."""
    shares = {"ewaste": 0.0, "dry": 0.0, "landfill": 0.0}
    for label in labels or ["paper"]:
        shares[STREAM.get(label, "landfill")] += weight_kg / len(labels or ["paper"])
    return shares


def fit_to_truck(bins: list, capacity_kg: float) -> list:
    """Takes the fullest bins first and leaves behind whatever would overload the truck."""
    chosen, load = [], 0.0
    for b in sorted(bins, key=lambda b: -b.current_fill_pct):
        weight = estimate_weight(b.current_fill_pct, b.capacity_liters)
        if load + weight <= capacity_kg:
            chosen.append(b)
            load += weight
    return chosen


def top_up(chosen: list, nearby: list, capacity_kg: float) -> list:
    """Adds half-full bins that are practically on the way, fullest first."""
    route = list(chosen)
    _, km, _ = plan_route([b.id for b in route])
    for b in sorted(nearby, key=lambda b: -b.current_fill_pct):
        candidate = route + [b]
        _, longer_km, _ = plan_route([c.id for c in candidate])
        if longer_km - km <= TOP_UP_DETOUR_KM and len(fit_to_truck(candidate, capacity_kg)) == len(candidate):
            route, km = candidate, longer_km
    return route


def bins_on_active_routes(db) -> set[str]:
    routes = db.query(DispatchRoute).filter(DispatchRoute.status == "active").all()
    return {bin_id for r in routes for bin_id in json.loads(r.bin_sequence)}


def _pick_idle_truck(kind: str, db) -> Optional[Truck]:
    idle = {t.id: t for t in db.query(Truck).filter(Truck.status == "idle").all()}
    return next((idle[tid] for tid in TRUCK_PREFERENCE[kind] if tid in idle), None)


# ── Stopping ──────────────────────────────────────────────────────────────────

async def cancel_all_routes():
    """Stops every driving truck. Used before the database is reset and on shutdown."""
    tasks = list(_driving)
    for task in tasks:
        task.cancel()
    await asyncio.gather(*tasks, return_exceptions=True)
    km_driven.clear()


def recover_interrupted_routes():
    """
    A truck only moves while the server runs. If the server stopped mid-route,
    put its trucks back in the yard, otherwise they would stay busy forever.
    """
    db = SessionLocal()
    try:
        db.query(DispatchRoute).filter(DispatchRoute.status == "active").update({"status": "cancelled"})
        db.query(Truck).update({
            "status": "idle", "current_lat": YARD_LAT, "current_lng": YARD_LNG, "current_load_kg": 0.0,
        })
        db.commit()
    finally:
        db.close()


# ── Dispatch ──────────────────────────────────────────────────────────────────

async def dispatch_pending_bins(bin_ids: list[str]) -> list[str]:
    """
    Sends trucks to the given bins. Returns the bins that are taken care of,
    including any that a truck was already heading to. The rest had no free
    truck or did not fit, and should stay in the queue.
    """
    db = SessionLocal()
    new_routes: list[dict] = []
    try:
        on_the_way = bins_on_active_routes(db)
        handled = [bid for bid in bin_ids if bid in on_the_way]

        groups: dict[str, list[Bin]] = {"e_waste": [], "dry_waste": []}
        nearby: dict[str, list[Bin]] = {"e_waste": [], "dry_waste": []}
        for b in db.query(Bin).filter(Bin.status == "active", Bin.id.notin_(on_the_way)).all():
            if b.id in bin_ids:
                groups[waste_type(_recent_labels(b.id, db))].append(b)
            elif b.current_fill_pct >= TOP_UP_FILL_PCT:
                nearby[waste_type(_recent_labels(b.id, db))].append(b)

        for kind, bins in groups.items():
            truck = _pick_idle_truck(kind, db) if bins else None
            if not truck:
                continue

            load = top_up(fit_to_truck(bins, truck.capacity_kg), nearby[kind], truck.capacity_kg)
            stops, distance_km, minutes = plan_route([b.id for b in load])
            route = DispatchRoute(
                truck_id=truck.id,
                bin_sequence=json.dumps(stops),
                status="active",
                distance_km=distance_km,
                estimated_time_min=minutes,
                started_at=utcnow(),
            )
            db.add(route)
            truck.status = "en_route"
            truck.current_load_kg = 0.0
            db.commit()

            handled.extend(stops)
            new_routes.append({
                "route_id": route.id, "truck_id": truck.id, "bins": stops,
                "distance_km": distance_km, "estimated_time_min": minutes,
            })
            print(f"[Fleet] {truck.id} -> {stops} | {distance_km} km | ~{minutes} min")
    finally:
        db.close()

    for route in new_routes:
        await manager.broadcast({"type": "dispatch_alert", "data": {**route, "reason": "auto_dispatch"}})
        await _broadcast_truck(route["truck_id"], "en_route", [YARD_LAT, YARD_LNG], load_kg=0.0)
        task = asyncio.create_task(_drive_route(route["route_id"], route["truck_id"], route["bins"]))
        _driving.add(task)
        task.add_done_callback(_driving.discard)

    return handled


# ── Driving ───────────────────────────────────────────────────────────────────

async def _broadcast_truck(truck_id: str, status: str, position, **extra):
    """While driving, extra carries route_id and at_km, so the dashboard can place the truck on its route."""
    await manager.broadcast({
        "type": "truck_update",
        "data": {
            "truck_id": truck_id, "status": status,
            "lat": round(position[0], 6), "lng": round(position[1], 6), **extra,
        },
    })


async def _drive_route(route_id: int, truck_id: str, stops: list[str]):
    # Imported late because simulation_engine also imports this module
    from services.simulation_engine import engine

    load = {"ewaste": 0.0, "dry": 0.0, "landfill": 0.0}
    here, km = YARD_ID, 0.0

    for bin_id in stops:
        await _drive_leg(truck_id, route_id, here, bin_id, km, "en_route", engine)
        km += road_km(here, bin_id)
        weight, streams = _collect(route_id, truck_id, bin_id)
        for stream, kg in streams.items():
            load[stream] += kg
        here = bin_id

        await manager.broadcast({"type": "collection", "data": {
            "bin_id": bin_id, "truck_id": truck_id, "fill_reset": COLLECTED_FILL_PCT, "weight_kg": weight,
        }})
        await _broadcast_truck(truck_id, "collecting", road_path(bin_id, YARD_ID)[0],
                               load_kg=round(sum(load.values()), 1), route_id=route_id, at_km=round(km, 4))
        await asyncio.sleep(max(0.3, 2.0 / engine.speed_multiplier))

    await _drive_leg(truck_id, route_id, here, YARD_ID, km, "returning", engine)
    _unload(route_id, truck_id, load)
    km_driven.pop(route_id, None)

    await manager.broadcast({"type": "yard_intake", "data": {
        "truck_id": truck_id,
        "total_kg": round(sum(load.values()), 1),
        "ewaste_kg": round(load["ewaste"], 1),
        "dry_waste_kg": round(load["dry"], 1),
        "landfill_kg": round(load["landfill"], 1),
    }})
    await _broadcast_truck(truck_id, "idle", [YARD_LAT, YARD_LNG], load_kg=0.0)


def _collect(route_id: int, truck_id: str, bin_id: str) -> tuple[float, dict[str, float]]:
    db = SessionLocal()
    try:
        b, truck = db.get(Bin, bin_id), db.get(Truck, truck_id)
        labels = _recent_labels(bin_id, db)
        weight = estimate_weight(b.current_fill_pct, b.capacity_liters)

        db.add(Collection(
            bin_id=bin_id, truck_id=truck_id, route_id=route_id,
            waste_type=waste_type(labels), weight_kg=weight, collected_at=utcnow(),
        ))
        b.current_fill_pct = COLLECTED_FILL_PCT
        b.last_collection = utcnow()
        truck.current_lat, truck.current_lng = b.latitude, b.longitude
        truck.current_load_kg = round(truck.current_load_kg + weight, 1)
        truck.status = "collecting"
        db.commit()
        return weight, split_by_stream(weight, labels)
    finally:
        db.close()


def _unload(route_id: int, truck_id: str, load: dict[str, float]):
    db = SessionLocal()
    try:
        truck, route = db.get(Truck, truck_id), db.get(DispatchRoute, route_id)
        truck.status = "idle"
        truck.current_lat, truck.current_lng = YARD_LAT, YARD_LNG
        truck.current_load_kg = 0.0
        route.status = "completed"
        route.completed_at = utcnow()
        db.add(YardIntake(
            route_id=route_id,
            total_weight_kg=round(sum(load.values()), 1),
            ewaste_kg=round(load["ewaste"], 1),
            dry_waste_kg=round(load["dry"], 1),
            landfill_kg=round(load["landfill"], 1),
            processed_at=utcnow(),
        ))
        db.commit()
    finally:
        db.close()


def _point_along(path: list[list[float]], reached: list[float], fraction: float) -> list[float]:
    """The point a given fraction of the way along a path; `reached` is the running length."""
    target = fraction * reached[-1]
    i = min(bisect_right(reached, target), len(path) - 1)
    span = reached[i] - reached[i - 1]
    t = (target - reached[i - 1]) / span if span else 1.0
    a, b = path[i - 1], path[i]
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]


async def _drive_leg(truck_id: str, route_id: int, a: str, b: str, start_km: float, status: str, engine):
    """
    Moves the truck along the road from a to b, broadcasting its position.
    Reads the speed every step, so changing it takes effect mid-route.
    """
    path = road_path(a, b)
    squash = cos(radians(path[0][0]))  # a degree of longitude is shorter than one of latitude
    reached = list(accumulate(
        (hypot(q[0] - p[0], (q[1] - p[1]) * squash) for p, q in zip(path, path[1:])), initial=0.0,
    ))
    travel_s = road_km(a, b) / CITY_SPEED_KMH * 3600

    elapsed = 0.0
    while elapsed < travel_s:
        fraction = elapsed / travel_s
        km_driven[route_id] = round(start_km + road_km(a, b) * fraction, 4)
        await _broadcast_truck(truck_id, status, _point_along(path, reached, fraction),
                               route_id=route_id, at_km=km_driven[route_id])
        step = min(0.5, max(0.05, 0.5 / engine.speed_multiplier))
        await asyncio.sleep(step)
        elapsed += step * engine.speed_multiplier

    km_driven[route_id] = round(start_km + road_km(a, b), 4)
    await _broadcast_truck(truck_id, status, path[-1], route_id=route_id, at_km=km_driven[route_id])

import json
from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from clock import today_start_utc
from database import get_db
from models import Bin, Collection, DispatchRoute, Truck, YardIntake
from services.fleet_manager import bins_on_active_routes, dispatch_pending_bins, km_driven
from services.route_optimizer import route_legs
from services.simulation_engine import engine as sim_engine

router = APIRouter()

MANUAL_DISPATCH_PCT = 70.0


@router.get("/trucks")
def list_trucks(db: Session = Depends(get_db)):
    trucks = db.query(Truck).order_by(Truck.id).all()
    return [
        {
            "id": t.id,
            "type": t.type,
            "status": t.status,
            "current_lat": t.current_lat,
            "current_lng": t.current_lng,
            "capacity_kg": t.capacity_kg,
            "current_load_kg": t.current_load_kg,
        }
        for t in trucks
    ]


def _totals(db: Session, since) -> dict:
    """Finished trips, km, emptied bins and kg per truck since a moment."""
    done = (DispatchRoute.status == "completed", DispatchRoute.completed_at >= since)
    trips = db.query(DispatchRoute.truck_id, func.count(DispatchRoute.id), func.sum(DispatchRoute.distance_km)) \
        .filter(*done).group_by(DispatchRoute.truck_id).all()
    pickups = db.query(DispatchRoute.truck_id, func.count(Collection.id), func.sum(Collection.weight_kg)) \
        .join(Collection, Collection.route_id == DispatchRoute.id).filter(*done).group_by(DispatchRoute.truck_id).all()

    totals = {t.id: {"trips": 0, "km": 0.0, "bins": 0, "kg": 0.0} for t in db.query(Truck).order_by(Truck.id)}
    for truck_id, count, km in trips:
        totals[truck_id].update(trips=count, km=round(km, 1))
    for truck_id, count, kg in pickups:
        totals[truck_id].update(bins=count, kg=round(kg, 1))
    return totals


@router.get("/trucks/totals")
def truck_totals(db: Session = Depends(get_db)):
    today = today_start_utc()
    return {"today": _totals(db, today), "week": _totals(db, today - timedelta(days=6))}


@router.get("/dispatch/active")
def active_routes(db: Session = Depends(get_db)):
    routes = (
        db.query(DispatchRoute)
        .filter(DispatchRoute.status == "active")
        .order_by(DispatchRoute.id.desc())
        .all()
    )
    return [
        {
            "id": r.id,
            "truck_id": r.truck_id,
            "bin_sequence": json.loads(r.bin_sequence),
            "status": r.status,
            "distance_km": r.distance_km,
            "estimated_time_min": r.estimated_time_min,
            "started_at": r.started_at.isoformat() if r.started_at else None,
            "at_km": km_driven.get(r.id, 0.0),
            "legs": route_legs(json.loads(r.bin_sequence)),
        }
        for r in routes
    ]


@router.get("/dispatch/history")
def dispatch_history(page: int = 1, limit: int = 20, db: Session = Depends(get_db)):
    offset = (page - 1) * limit
    routes = (
        db.query(DispatchRoute, YardIntake)
        .outerjoin(YardIntake, YardIntake.route_id == DispatchRoute.id)
        .filter(DispatchRoute.status == "completed")
        .order_by(DispatchRoute.completed_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    total = db.query(DispatchRoute).filter(DispatchRoute.status == "completed").count()
    return {
        "total": total,
        "page": page,
        "routes": [
            {
                "id": r.id,
                "truck_id": r.truck_id,
                "bin_sequence": json.loads(r.bin_sequence),
                "status": r.status,
                "distance_km": r.distance_km,
                "estimated_time_min": r.estimated_time_min,
                "started_at": r.started_at.isoformat() if r.started_at else None,
                "completed_at": r.completed_at.isoformat() if r.completed_at else None,
                "weight_kg": load.total_weight_kg if load else 0.0,
                "ewaste_kg": load.ewaste_kg if load else 0.0,
                "dry_waste_kg": load.dry_waste_kg if load else 0.0,
                "landfill_kg": load.landfill_kg if load else 0.0,
            }
            for r, load in routes
        ],
    }


@router.post("/dispatch/trigger")
async def trigger_dispatch(db: Session = Depends(get_db)):
    """Sends trucks to every bin at 70% or more that no truck is heading to yet."""
    waiting = (
        db.query(Bin.id)
        .filter(
            Bin.current_fill_pct >= MANUAL_DISPATCH_PCT,
            Bin.status == "active",
            Bin.id.notin_(bins_on_active_routes(db)),
        )
        .all()
    )
    if not waiting:
        return {"status": "nothing_to_dispatch", "dispatched_bins": [], "count": 0}

    dispatched = await dispatch_pending_bins([bin_id for (bin_id,) in waiting])
    sim_engine.dispatch_queue.difference_update(dispatched)
    return {
        "status": "ok" if dispatched else "no_free_truck",
        "dispatched_bins": dispatched,
        "count": len(dispatched),
    }

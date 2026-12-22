import json

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from database import get_db
from models import Bin, DispatchRoute, Truck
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
        db.query(DispatchRoute)
        .filter(DispatchRoute.status == "completed")
        .order_by(DispatchRoute.id.desc())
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
            }
            for r in routes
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

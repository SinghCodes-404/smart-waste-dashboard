from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from clock import IST_OFFSET, today_start_utc, utcnow
from database import get_db
from models import WasteEvent, YardIntake

router = APIRouter()


@router.get("/yard/today")
def yard_today(db: Session = Depends(get_db)):
    today_start = today_start_utc()
    intakes = db.query(YardIntake).filter(YardIntake.processed_at >= today_start).all()

    total = sum(i.total_weight_kg for i in intakes)
    ewaste = sum(i.ewaste_kg for i in intakes)
    dry = sum(i.dry_waste_kg for i in intakes)
    landfill = sum(i.landfill_kg for i in intakes)

    return {
        "date": (today_start + IST_OFFSET).date().isoformat(),
        "total_weight_kg": round(total, 1),
        "ewaste_kg": round(ewaste, 1),
        "dry_waste_kg": round(dry, 1),
        "landfill_kg": round(landfill, 1),
        "routes_completed": len(intakes),
    }


@router.get("/yard/daily")
def yard_daily(days: int = 7, db: Session = Depends(get_db)):
    """Kg unloaded per calendar day in Chandigarh, by where it goes. Quiet days count as zero."""
    first = today_start_utc() - timedelta(days=days - 1)
    result = [
        {"date": (first + IST_OFFSET + timedelta(days=i)).date().isoformat(),
         "ewaste_kg": 0.0, "dry_waste_kg": 0.0, "landfill_kg": 0.0}
        for i in range(days)
    ]
    for intake in db.query(YardIntake).filter(YardIntake.processed_at >= first):
        day = result[min((intake.processed_at - first).days, days - 1)]
        for stream in ("ewaste_kg", "dry_waste_kg", "landfill_kg"):
            day[stream] = round(day[stream] + getattr(intake, stream), 1)
    return result


@router.get("/yard/composition")
def yard_composition(days: int = 7, db: Session = Depends(get_db)):
    since = utcnow() - timedelta(days=days)
    rows = (
        db.query(WasteEvent.label, func.count(WasteEvent.id))
        .filter(WasteEvent.timestamp >= since)
        .group_by(WasteEvent.label)
        .all()
    )
    total = sum(count for _, count in rows)
    return {
        "period_days": days,
        "total_events": total,
        "breakdown": [
            {
                "label": label,
                "count": count,
                "pct": round(count / total * 100, 1) if total else 0,
            }
            for label, count in sorted(rows, key=lambda x: -x[1])
        ],
    }

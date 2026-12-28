import json
from datetime import date, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_admin
from app.models.operations import DemandEstimate, FoodWastage
from app.models.user import User
from app.schemas.operations import DemandOverrideRequest, DemandSimulateRequest
from app.services.audit_service import log_audit
from app.services.demand_service import (
    compute_demand_estimate,
    recalculate_date_all_sessions,
    upsert_demand_estimate,
)

router = APIRouter(prefix="/demand", tags=["Smart Demand Estimation"])


def _serialize_estimate(est: DemandEstimate) -> dict:
    breakdown = json.loads(est.calculation_breakdown or "{}")
    return {
        "id": est.id,
        "target_date": est.target_date,
        "meal_session": est.meal_session,
        "total_hostel_students": est.total_hostel_students,
        "students_away": est.students_away,
        "expected_hostel_students": est.expected_hostel_students,
        "day_scholar_orders": est.day_scholar_orders,
        "present_day_scholars": breakdown.get("present_day_scholars", 0),
        "total_enrolled_day_scholars": breakdown.get("total_enrolled_day_scholars", 0),
        "is_provisional": breakdown.get("is_provisional", False),
        "additional_canteen_bookings": est.additional_canteen_bookings,
        "expected_veg_demand": est.expected_veg_demand,
        "expected_non_veg_demand": est.expected_non_veg_demand,
        "expected_total_demand": est.expected_total_demand,
        "contingency_percent": est.contingency_percent,
        "additional_contingency_servings": est.additional_contingency_servings,
        "recommended_servings": est.recommended_servings,
        "final_servings": est.overridden_servings if est.overridden_servings is not None else est.recommended_servings,
        "overridden_servings": est.overridden_servings,
        "override_reason": est.override_reason,
        "is_approved": est.is_approved,
        "historical_moving_avg": est.historical_moving_avg,
        "is_holiday": est.is_holiday,
        "is_vacation": est.is_vacation,
        "special_event_name": est.special_event_name,
        "calculation_breakdown": json.loads(est.calculation_breakdown or "{}"),
        "updated_at": est.updated_at,
    }


@router.get("")
def get_demand_estimates(
    target_date: date = Query(default_factory=date.today),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    estimates = recalculate_date_all_sessions(db, target_date)
    db.commit()
    return {
        "target_date": target_date,
        "engine_type": "Rule-Based Deterministic Demand Estimation Engine",
        "sessions": [_serialize_estimate(e) for e in estimates],
    }


@router.post("/recalculate")
def force_recalculate(
    target_date: date = Query(default_factory=date.today),
    contingency_percent: Optional[float] = Query(default=None, ge=0.0, le=50.0),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    out = []
    for session in ("breakfast", "lunch", "snacks", "dinner"):
        est = upsert_demand_estimate(db, target_date, session, contingency_percent=contingency_percent)
        out.append(_serialize_estimate(est))
    db.commit()
    return {"target_date": target_date, "sessions": out}


@router.post("/simulate")
def simulate_what_if(
    payload: DemandSimulateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """What-If Simulator: previews demand without altering any persisted database records."""
    result = compute_demand_estimate(
        db,
        target_date=payload.target_date,
        meal_session=payload.meal_session,
        contingency_percent=payload.contingency_percent,
        simulated_present_hostel=payload.simulated_present_hostel,
        simulated_away_hostel=payload.simulated_away_hostel,
        simulated_additional_orders=payload.simulated_additional_orders,
    )
    result["is_simulation"] = True
    return result


@router.post("/override")
def approve_or_override_demand(
    payload: DemandOverrideRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    est = upsert_demand_estimate(
        db,
        payload.target_date,
        payload.meal_session,
        contingency_percent=payload.contingency_percent,
    )
    est.overridden_servings = payload.overridden_servings
    est.override_reason = payload.override_reason
    est.is_approved = payload.is_approved
    est.approved_by = admin.id

    log_audit(
        db,
        admin.id,
        "DEMAND_APPROVE_OVERRIDE",
        "demand_estimate",
        est.id,
        f"{payload.target_date} {payload.meal_session}: recommended={est.recommended_servings}, override={payload.overridden_servings}, reason={payload.override_reason}",
    )
    db.commit()
    db.refresh(est)
    return _serialize_estimate(est)


@router.get("/history")
def get_demand_history(
    days: int = Query(default=7, ge=1, le=30),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    today = date.today()
    rows = []
    for i in range(days - 1, -1, -1):
        d = today - timedelta(days=i)
        wastage_rows = db.query(FoodWastage).filter(FoodWastage.record_date == d).all()
        prepared = sum(w.prepared_quantity for w in wastage_rows)
        served = sum(w.served_quantity for w in wastage_rows)
        est_rows = db.query(DemandEstimate).filter(DemandEstimate.target_date == d).all()
        estimated = sum(e.recommended_servings for e in est_rows) if est_rows else round(served * 1.04)
        rows.append({
            "date": d.isoformat(),
            "estimated_demand": estimated,
            "actual_prepared": round(prepared, 1),
            "actual_served": round(served, 1),
        })
    return rows

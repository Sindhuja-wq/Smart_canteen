from datetime import date, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_admin
from app.models.operations import FoodWastage
from app.models.user import User
from app.schemas.operations import WastageCreateRequest
from app.services.audit_service import log_audit

router = APIRouter(prefix="/wastage", tags=["Food Wastage Management"])


@router.get("")
def get_wastage_dashboard(
    days: int = Query(default=30, ge=1, le=90),
    meal_session: Optional[str] = None,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    today = date.today()
    start_d = today - timedelta(days=days - 1)
    q = db.query(FoodWastage).filter(FoodWastage.record_date >= start_d)
    if meal_session:
        q = q.filter(FoodWastage.meal_session == meal_session)
    records = q.order_by(FoodWastage.record_date.desc(), FoodWastage.id.desc()).all()

    def summarize(subset: list[FoodWastage]) -> dict:
        prep = sum(r.prepared_quantity for r in subset)
        srv = sum(r.served_quantity for r in subset)
        surp = sum(r.surplus_quantity for r in subset)
        disc = sum(r.discarded_quantity for r in subset)
        loss = sum(r.estimated_cost_loss for r in subset)
        surp_pct = round((surp / prep) * 100, 2) if prep > 0 else 0.0
        waste_pct = round((disc / prep) * 100, 2) if prep > 0 else 0.0
        return {
            "prepared": round(prep, 2),
            "served": round(srv, 2),
            "surplus": round(surp, 2),
            "discarded": round(disc, 2),
            "surplus_percentage": surp_pct,
            "actual_waste_percentage": waste_pct,
            "estimated_cost_loss": round(loss, 2),
        }

    daily_recs = [r for r in records if r.record_date == today]
    weekly_recs = [r for r in records if r.record_date >= today - timedelta(days=6)]
    monthly_recs = records

    # Most frequently wasted dishes
    dish_agg: dict[str, dict] = {}
    for r in records:
        entry = dish_agg.setdefault(
            r.dish_name,
            {"dish_name": r.dish_name, "total_prepared": 0.0, "total_served": 0.0, "total_discarded": 0.0, "total_loss": 0.0, "count": 0},
        )
        entry["total_prepared"] += r.prepared_quantity
        entry["total_served"] += r.served_quantity
        entry["total_discarded"] += r.discarded_quantity
        entry["total_loss"] += r.estimated_cost_loss
        entry["count"] += 1

    most_wasted = sorted(dish_agg.values(), key=lambda x: x["total_discarded"], reverse=True)[:6]

    # Data-driven preparation recommendations (based strictly on observed averages)
    suggestions = []
    for d in most_wasted:
        if d["count"] > 0 and d["total_prepared"] > 0:
            avg_srv = round(d["total_served"] / d["count"], 1)
            avg_prep = round(d["total_prepared"] / d["count"], 1)
            waste_ratio = round((d["total_discarded"] / d["total_prepared"]) * 100, 1)
            if waste_ratio >= 5.0:
                suggestions.append({
                    "dish_name": d["dish_name"],
                    "avg_prepared": avg_prep,
                    "avg_served": avg_srv,
                    "recommended_target": round(avg_srv * 1.04, 1),
                    "note": f"Observed {waste_ratio}% discarded across {d['count']} record(s). Adjusting prep closer to avg served ({avg_srv}) + 4% buffer can prevent excess surplus.",
                })

    # Daily trend series
    by_day: dict[str, dict] = {}
    for r in sorted(records, key=lambda x: x.record_date):
        key = r.record_date.isoformat()
        row = by_day.setdefault(key, {"date": key, "prepared": 0.0, "served": 0.0, "surplus": 0.0, "discarded": 0.0})
        row["prepared"] += r.prepared_quantity
        row["served"] += r.served_quantity
        row["surplus"] += r.surplus_quantity
        row["discarded"] += r.discarded_quantity

    return {
        "summary": {
            "today": summarize(daily_recs),
            "weekly": summarize(weekly_recs),
            "monthly": summarize(monthly_recs),
        },
        "most_wasted_dishes": most_wasted,
        "suggestions": suggestions,
        "trend": list(by_day.values()),
        "records": [
            {
                "id": r.id,
                "record_date": r.record_date,
                "meal_session": r.meal_session,
                "food_item_id": r.food_item_id,
                "dish_name": r.dish_name,
                "prepared_quantity": r.prepared_quantity,
                "served_quantity": r.served_quantity,
                "remaining_quantity": r.remaining_quantity,
                "discarded_quantity": r.discarded_quantity,
                "unit": r.unit,
                "surplus_quantity": r.surplus_quantity,
                "surplus_percentage": r.surplus_percentage,
                "actual_waste_percentage": r.actual_waste_percentage,
                "estimated_cost_loss": r.estimated_cost_loss,
                "reason": r.reason,
                "is_demo": r.is_demo,
            }
            for r in records
        ],
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def record_food_wastage(
    payload: WastageCreateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if payload.served_quantity > payload.prepared_quantity:
        raise HTTPException(status_code=400, detail="Served quantity cannot exceed prepared quantity")

    surplus = round(payload.prepared_quantity - payload.served_quantity, 2)
    remaining = payload.remaining_quantity if payload.remaining_quantity is not None else surplus
    if payload.discarded_quantity > remaining:
        raise HTTPException(status_code=400, detail="Discarded quantity cannot exceed remaining surplus quantity")

    # Safe division when prepared_quantity == 0
    surplus_pct = round((surplus / payload.prepared_quantity) * 100, 2) if payload.prepared_quantity > 0 else 0.0
    waste_pct = round((payload.discarded_quantity / payload.prepared_quantity) * 100, 2) if payload.prepared_quantity > 0 else 0.0

    rec = FoodWastage(
        record_date=payload.record_date,
        meal_session=payload.meal_session,
        food_item_id=payload.food_item_id,
        dish_name=payload.dish_name.strip(),
        prepared_quantity=payload.prepared_quantity,
        served_quantity=payload.served_quantity,
        remaining_quantity=remaining,
        discarded_quantity=payload.discarded_quantity,
        unit=payload.unit,
        surplus_quantity=surplus,
        surplus_percentage=surplus_pct,
        actual_waste_percentage=waste_pct,
        estimated_cost_loss=payload.estimated_cost_loss,
        reason=payload.reason.strip(),
        recorded_by=admin.id,
        is_demo=False,
    )
    db.add(rec)
    db.flush()
    log_audit(db, admin.id, "RECORD_WASTAGE", "food_wastage", rec.id, f"{rec.dish_name}: {waste_pct}% waste")
    db.commit()
    db.refresh(rec)
    return rec


@router.delete("/{record_id}")
def delete_wastage_record(
    record_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rec = db.query(FoodWastage).filter(FoodWastage.id == record_id).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Wastage record not found")
    db.delete(rec)
    log_audit(db, admin.id, "DELETE_WASTAGE", "food_wastage", record_id)
    db.commit()
    return {"message": "Wastage record deleted"}

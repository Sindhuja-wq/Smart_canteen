import csv
import io
import json
from datetime import date, timedelta

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_admin, require_student
from app.models.attendance import HostelAttendance
from app.models.engagement import Announcement, AppSetting, AuditLog
from app.models.food import FoodItem
from app.models.menu import WeeklyMenu
from app.models.operations import FoodWastage, Inventory
from app.models.order import Order, OrderItem
from app.models.user import StudentProfile, User
from app.services.audit_service import log_audit
from app.services.demand_service import recalculate_date_all_sessions

router = APIRouter(prefix="/dashboard", tags=["Dashboards, Reports & Settings"])


@router.get("/admin")
def get_admin_dashboard(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    today = date.today()
    active_students = (
        db.query(StudentProfile)
        .filter(StudentProfile.is_archived == False, StudentProfile.is_active == True)
        .all()
    )
    total_students = len(active_students)
    hostel_students = [s for s in active_students if s.student_type == "hostel"]
    day_scholars_enrolled = [s for s in active_students if s.student_type == "day_scholar" and s.is_food_enrolled]
    total_hostel = len(hostel_students)
    hostel_ids = {s.id for s in hostel_students}

    att_today = (
        db.query(HostelAttendance)
        .filter(
            HostelAttendance.attendance_date == today,
            HostelAttendance.student_id.in_(hostel_ids) if hostel_ids else False,
        )
        .all()
    )
    present_today = sum(1 for a in att_today if a.status == "present")
    absent_today = sum(1 for a in att_today if a.status == "absent")
    not_marked_today = max(0, total_hostel - (present_today + absent_today))

    orders_today = db.query(Order).filter(Order.order_date == today).all()
    today_orders_count = len([o for o in orders_today if o.status != "cancelled"])
    pending_orders_count = len([o for o in orders_today if o.status in ("pending", "accepted", "preparing")])
    today_revenue = round(
        sum(o.total_amount for o in orders_today if o.payment_status == "paid" and o.status != "cancelled"),
        2,
    )

    estimates = recalculate_date_all_sessions(db, today)
    db.commit()
    expected_meal_demand = sum(e.expected_total_demand for e in estimates)
    recommended_prep_qty = sum(
        e.overridden_servings if e.overridden_servings is not None else e.recommended_servings
        for e in estimates
    )
    veg_demand = sum(e.expected_veg_demand for e in estimates)
    non_veg_demand = sum(e.expected_non_veg_demand for e in estimates)

    week_ago = today - timedelta(days=6)
    wastage_rows = db.query(FoodWastage).filter(FoodWastage.record_date >= week_ago).all()
    tot_prep = sum(w.prepared_quantity for w in wastage_rows)
    tot_surp = sum(w.surplus_quantity for w in wastage_rows)
    tot_disc = sum(w.discarded_quantity for w in wastage_rows)
    surplus_pct = round((tot_surp / tot_prep) * 100, 1) if tot_prep > 0 else 0.0
    waste_pct = round((tot_disc / tot_prep) * 100, 1) if tot_prep > 0 else 0.0

    low_stock_items = [
        {
            "id": i.id,
            "ingredient_name": i.ingredient_name,
            "available_quantity": i.available_quantity,
            "min_threshold": i.min_threshold,
            "unit": i.unit,
        }
        for i in db.query(Inventory).all()
        if i.available_quantity <= i.min_threshold
    ]

    weekly_series = []
    for i in range(6, -1, -1):
        d = today - timedelta(days=i)
        d_orders = db.query(Order).filter(Order.order_date == d, Order.status != "cancelled").all()
        d_rev = sum(o.total_amount for o in d_orders if o.payment_status == "paid")
        d_wastage = db.query(FoodWastage).filter(FoodWastage.record_date == d).all()
        d_prep = sum(w.prepared_quantity for w in d_wastage)
        d_srv = sum(w.served_quantity for w in d_wastage)
        d_disc = sum(w.discarded_quantity for w in d_wastage)
        d_att = db.query(HostelAttendance).filter(HostelAttendance.attendance_date == d, HostelAttendance.status == "present").count()
        weekly_series.append({
            "date": d.strftime("%a %d"),
            "iso_date": d.isoformat(),
            "orders": len(d_orders),
            "revenue": round(d_rev, 2),
            "prepared": round(d_prep, 1),
            "served": round(d_srv, 1),
            "discarded": round(d_disc, 1),
            "expected_demand": (d_att * 3) if d_att else round(d_prep),
        })

    top_items_rows = (
        db.query(OrderItem.food_name_snapshot, func.sum(OrderItem.quantity).label("qty"))
        .join(Order, OrderItem.order_id == Order.id)
        .filter(Order.status != "cancelled")
        .group_by(OrderItem.food_name_snapshot)
        .order_by(func.sum(OrderItem.quantity).desc())
        .limit(6)
        .all()
    )
    most_ordered = [{"name": r[0], "quantity": int(r[1])} for r in top_items_rows]

    hour_buckets = {h: 0 for h in range(7, 22)}
    all_orders = db.query(Order).filter(Order.status != "cancelled").all()
    for o in all_orders:
        hr = o.created_at.hour if o.created_at else 12
        if hr in hour_buckets:
            hour_buckets[hr] += 1
        elif o.slot and o.slot.start_time:
            try:
                shr = int(o.slot.start_time.split(":")[0])
                if shr in hour_buckets:
                    hour_buckets[shr] += 1
            except ValueError:
                pass
    peak_hours = [{"hour": f"{h:02d}:00", "orders": cnt} for h, cnt in hour_buckets.items() if cnt > 0 or h in (8, 12, 13, 16, 20)]

    recent_orders = db.query(Order).order_by(Order.created_at.desc()).limit(6).all()

    return {
        "kpis": {
            "total_students": total_students,
            "total_hostel_students": total_hostel,
            "day_scholars_requiring_food": len(day_scholars_enrolled),
            "students_present_today": present_today,
            "students_absent_today": absent_today,
            "not_marked_today": not_marked_today,
            "todays_orders": today_orders_count,
            "pending_orders": pending_orders_count,
            "expected_meal_demand": expected_meal_demand,
            "recommended_preparation_quantity": recommended_prep_qty,
            "todays_revenue": today_revenue,
            "surplus_percentage": surplus_pct,
            "waste_percentage": waste_pct,
            "low_stock_count": len(low_stock_items),
        },
        "veg_vs_non_veg": [
            {"name": "Vegetarian", "value": veg_demand},
            {"name": "Non-Vegetarian", "value": non_veg_demand},
        ],
        "weekly_series": weekly_series,
        "most_ordered_items": most_ordered,
        "peak_ordering_hours": peak_hours,
        "low_stock_alerts": low_stock_items,
        "session_estimates": [
            {
                "meal_session": e.meal_session,
                "expected_total_demand": e.expected_total_demand,
                "recommended_servings": e.overridden_servings if e.overridden_servings is not None else e.recommended_servings,
                "expected_veg": e.expected_veg_demand,
                "expected_non_veg": e.expected_non_veg_demand,
            }
            for e in estimates
        ],
        "recent_orders": [
            {
                "id": o.id,
                "order_number": o.order_number,
                "student_name": (o.student.full_name or (o.student.user.full_name if o.student.user else "Student")) if o.student else "Student",
                "total_amount": o.total_amount,
                "status": o.status,
                "payment_status": o.payment_status,
                "slot_label": o.slot.label if o.slot else "",
            }
            for o in recent_orders
        ],
    }


@router.get("/student")
def get_student_dashboard(current_user: User = Depends(require_student), db: Session = Depends(get_db)):
    today = date.today()
    sp = current_user.student_profile
    monday = today - timedelta(days=today.weekday())
    day_idx = today.weekday()

    menu = (
        db.query(WeeklyMenu)
        .filter(WeeklyMenu.week_start_date == monday, WeeklyMenu.status == "published")
        .order_by(WeeklyMenu.id.desc())
        .first()
    )
    if not menu:
        menu = (
            db.query(WeeklyMenu)
            .filter(WeeklyMenu.status == "published")
            .order_by(WeeklyMenu.week_start_date.desc())
            .first()
        )

    todays_mess_menu = {"breakfast": [], "lunch": [], "snacks": [], "dinner": []}
    if menu:
        for it in menu.items:
            if it.day_of_week == day_idx:
                todays_mess_menu[it.meal_session].append({
                    "dish_name": it.custom_dish_name,
                    "food_type": it.food_type,
                    "is_vegetarian_alt": it.is_vegetarian_alt,
                })

    specials = (
        db.query(FoodItem)
        .filter(FoodItem.is_archived == False, FoodItem.is_special == True, FoodItem.is_available == True, FoodItem.stock_quantity > 0)
        .limit(6)
        .all()
    )

    pop_rows = (
        db.query(OrderItem.food_item_id, func.sum(OrderItem.quantity).label("qty"))
        .group_by(OrderItem.food_item_id)
        .order_by(func.sum(OrderItem.quantity).desc())
        .limit(6)
        .all()
    )
    pop_ids = [r[0] for r in pop_rows]
    popular_items = db.query(FoodItem).filter(FoodItem.id.in_(pop_ids), FoodItem.is_archived == False).all() if pop_ids else []

    active_orders = []
    if sp and sp.account_link_status == "verified":
        orders = (
            db.query(Order)
            .filter(Order.student_id == sp.id, Order.status.in_(["pending", "accepted", "preparing", "ready"]))
            .order_by(Order.created_at.desc())
            .all()
        )
        for o in orders:
            active_orders.append({
                "id": o.id,
                "order_number": o.order_number,
                "status": o.status,
                "total_amount": o.total_amount,
                "slot_label": o.slot.label if o.slot else "",
                "estimated_wait_mins": o.estimated_wait_mins,
                "token_code": o.token.token_code if o.token else None,
            })

    stype = sp.student_type if sp else "day_scholar"
    announcements = (
        db.query(Announcement)
        .filter(Announcement.target_audience.in_(["all", stype]))
        .order_by(Announcement.is_pinned.desc(), Announcement.created_at.desc())
        .limit(4)
        .all()
    )

    return {
        "student_name": current_user.full_name,
        "student_type": stype,
        "account_link_status": sp.account_link_status if sp else "verified",
        "todays_mess_menu": todays_mess_menu,
        "menu_title": menu.title if menu else None,
        "specials": [
            {
                "id": f.id,
                "name": f.name,
                "description": f.description,
                "price": f.price,
                "food_type": f.food_type,
                "image_url": f.image_url,
                "stock_quantity": f.stock_quantity,
                "meal_timing": f.meal_timing,
            }
            for f in specials
        ],
        "popular_items": [
            {
                "id": f.id,
                "name": f.name,
                "price": f.price,
                "food_type": f.food_type,
                "image_url": f.image_url,
                "stock_quantity": f.stock_quantity,
                "is_available": f.is_available,
            }
            for f in popular_items
        ],
        "active_orders": active_orders,
        "announcements": announcements,
    }


@router.get("/reports/export")
def export_report_csv(
    report_type: str = Query(default="orders", pattern="^(orders|wastage|attendance)$"),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    buf = io.StringIO()
    writer = csv.writer(buf)

    if report_type == "orders":
        writer.writerow(["Order Number", "Date", "Student", "Register No", "Status", "Payment", "Amount (INR)"])
        for o in db.query(Order).order_by(Order.created_at.desc()).all():
            writer.writerow([
                o.order_number,
                o.order_date,
                o.student.full_name if o.student else "",
                o.student.register_number if o.student else "",
                o.status,
                o.payment_status,
                o.total_amount,
            ])
    elif report_type == "wastage":
        writer.writerow(["Date", "Session", "Dish", "Prepared", "Served", "Surplus", "Discarded", "Waste %", "Cost Loss (INR)"])
        for w in db.query(FoodWastage).order_by(FoodWastage.record_date.desc()).all():
            writer.writerow([
                w.record_date, w.meal_session, w.dish_name, w.prepared_quantity,
                w.served_quantity, w.surplus_quantity, w.discarded_quantity,
                w.actual_waste_percentage, w.estimated_cost_loss,
            ])
    else:
        writer.writerow(["Date", "Register No", "Name", "Group", "Status"])
        for a in db.query(HostelAttendance).order_by(HostelAttendance.attendance_date.desc()).limit(1000).all():
            writer.writerow([
                a.attendance_date,
                a.student.register_number if a.student else "",
                a.student.full_name if a.student else "",
                a.student.student_type if a.student else "",
                a.status,
            ])

    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=foodbite_{report_type}_report.csv"},
    )


@router.get("/settings")
def get_settings(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.query(AppSetting).order_by(AppSetting.key).all()
    return [{"key": r.key, "value": r.value, "description": r.description} for r in rows]


@router.put("/settings")
def update_settings(
    updates: dict[str, str],
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    for k, v in updates.items():
        row = db.query(AppSetting).filter(AppSetting.key == k).first()
        if row:
            row.value = str(v)
        else:
            db.add(AppSetting(key=k, value=str(v)))
    log_audit(db, admin.id, "UPDATE_SETTINGS", "settings", None, json.dumps(updates))
    db.commit()
    return {"message": "Settings saved"}


@router.get("/audit-logs")
def get_audit_logs(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(50).all()
    return [
        {
            "id": r.id,
            "user_id": r.user_id,
            "action": r.action,
            "entity_type": r.entity_type,
            "entity_id": r.entity_id,
            "details": r.details,
            "created_at": r.created_at,
        }
        for r in rows
    ]

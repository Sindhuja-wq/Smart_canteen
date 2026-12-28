import json
import math
from datetime import date, timedelta
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from app.models.attendance import CalendarEvent, HostelAttendance
from app.models.engagement import AppSetting
from app.models.food import FoodItem
from app.models.menu import MenuItem, WeeklyMenu
from app.models.operations import DemandEstimate, FoodWastage
from app.models.order import Order
from app.models.user import StudentProfile


def get_default_contingency(db: Session) -> float:
    setting = db.query(AppSetting).filter(AppSetting.key == "default_contingency_percent").first()
    if setting:
        try:
            return float(setting.value)
        except ValueError:
            pass
    return 5.0


def _parse_meal_sessions(raw: str | None) -> list[str]:
    if not raw:
        return ["lunch"]
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(x).lower() for x in parsed]
    except ValueError:
        pass
    return [x.strip().lower() for x in str(raw).split(",") if x.strip()]


def compute_demand_estimate(
    db: Session,
    target_date: date,
    meal_session: str,
    contingency_percent: Optional[float] = None,
    simulated_present_hostel: Optional[int] = None,
    simulated_away_hostel: Optional[int] = None,
    simulated_additional_orders: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Simplified Rule-Based Demand Estimation Engine:
      Expected meal demand =
        Present hostel students eligible for the meal
        + Present day scholars enrolled for that meal
        + Additional confirmed food orders not already counted.
    Unmarked students are never assumed present or absent; incomplete attendance flags the calculation as provisional.
    """
    if contingency_percent is None:
        contingency_percent = get_default_contingency(db)

    active_students = (
        db.query(StudentProfile)
        .filter(StudentProfile.is_archived == False, StudentProfile.is_active == True)
        .all()
    )
    hostel_students = [s for s in active_students if s.student_type == "hostel" and s.is_food_enrolled]
    enrolled_day_scholars = [
        s for s in active_students if s.student_type == "day_scholar" and s.is_food_enrolled
    ]
    enrolled_day_for_session = [
        s for s in enrolled_day_scholars if meal_session in _parse_meal_sessions(s.required_meal_sessions)
    ]

    total_hostel_students = len(hostel_students)
    total_enrolled_day_scholars = len(enrolled_day_for_session)

    relevant_ids = {s.id for s in hostel_students} | {s.id for s in enrolled_day_for_session}
    att_rows = (
        db.query(HostelAttendance)
        .filter(
            HostelAttendance.attendance_date == target_date,
            HostelAttendance.student_id.in_(relevant_ids) if relevant_ids else False,
        )
        .all()
    )
    att_by_student = {a.student_id: a for a in att_rows}

    # Calendar events (holiday, vacation, special event)
    events = db.query(CalendarEvent).filter(CalendarEvent.event_date == target_date).all()
    is_holiday = any(e.event_type == "holiday" for e in events)
    is_vacation = any(e.event_type == "vacation" for e in events)
    special_events = [e for e in events if e.event_type == "special_event"]
    special_event_name = ", ".join(e.title for e in special_events) if special_events else None

    impact_factor = 1.0
    if is_vacation:
        impact_factor = 0.25
    elif is_holiday:
        impact_factor = 0.75
    for ev in special_events:
        impact_factor = max(impact_factor, ev.expected_impact_factor)

    # Check published menu for meal_session
    monday = target_date - timedelta(days=target_date.weekday())
    pub_menu = (
        db.query(WeeklyMenu)
        .filter(WeeklyMenu.week_start_date == monday, WeeklyMenu.status == "published")
        .order_by(WeeklyMenu.id.desc())
        .first()
    )
    menu_has_non_veg = False
    if pub_menu:
        menu_has_non_veg = any(
            mi.day_of_week == target_date.weekday()
            and mi.meal_session == meal_session
            and mi.food_type == "non_veg"
            for mi in pub_menu.items
        )

    # Count explicitly Present vs Absent vs Not Yet Marked (never count unmarked as absent or present!)
    present_hostel = 0
    absent_hostel = 0
    not_marked_hostel = 0
    veg_hostel = 0
    non_veg_hostel = 0

    for stu in hostel_students:
        att = att_by_student.get(stu.id)
        if not att or att.status == "not_marked":
            not_marked_hostel += 1
            continue
        if att.status == "absent":
            absent_hostel += 1
            continue
        # status == 'present'
        present_hostel += 1
        if stu.dietary_preference == "non_veg" and (menu_has_non_veg or not pub_menu):
            non_veg_hostel += 1
        else:
            veg_hostel += 1

    present_day_scholars = 0
    absent_day_scholars = 0
    not_marked_day_scholars = 0
    veg_day_scholar = 0
    non_veg_day_scholar = 0

    for stu in enrolled_day_for_session:
        att = att_by_student.get(stu.id)
        if not att or att.status == "not_marked":
            not_marked_day_scholars += 1
            continue
        if att.status == "absent":
            absent_day_scholars += 1
            continue
        present_day_scholars += 1
        if stu.dietary_preference == "non_veg" and (menu_has_non_veg or not pub_menu):
            non_veg_day_scholar += 1
        else:
            veg_day_scholar += 1

    expected_hostel_students = present_hostel
    expected_veg_mess = veg_hostel + veg_day_scholar
    expected_non_veg_mess = non_veg_hostel + non_veg_day_scholar

    # What-If Simulation overrides (non-persisted preview)
    is_simulation = any(
        v is not None for v in (simulated_present_hostel, simulated_away_hostel, simulated_additional_orders)
    )
    if simulated_away_hostel is not None:
        absent_hostel = min(total_hostel_students, simulated_away_hostel)
        expected_hostel_students = max(0, total_hostel_students - absent_hostel)
    if simulated_present_hostel is not None:
        expected_hostel_students = simulated_present_hostel
        absent_hostel = max(0, total_hostel_students - expected_hostel_students)

    if is_simulation:
        total_pref = max(1, veg_hostel + non_veg_hostel)
        veg_share = veg_hostel / total_pref if (veg_hostel + non_veg_hostel) > 0 else 0.65
        expected_veg_mess = round(expected_hostel_students * veg_share) + veg_day_scholar
        expected_non_veg_mess = max(0, (expected_hostel_students + present_day_scholars) - expected_veg_mess)

    # Additional confirmed canteen orders for target_date (avoid double counting enrolled mess meals)
    orders = (
        db.query(Order)
        .filter(Order.order_date == target_date, Order.status != "cancelled")
        .all()
    )

    present_enrolled_ids = {
        s.id for s in (hostel_students + enrolled_day_for_session)
        if att_by_student.get(s.id) and att_by_student[s.id].status == "present"
    }

    non_enrolled_day_orders = 0
    additional_canteen_bookings = 0
    order_veg_extra = 0
    order_non_veg_extra = 0

    for ord_obj in orders:
        stu_profile = ord_obj.student
        for oi in ord_obj.items:
            fi: FoodItem | None = oi.food_item
            if not fi:
                continue
            if fi.meal_session not in (meal_session, "all_day"):
                continue
            # Never double-count mess-included meals if student was already counted via attendance
            if fi.is_mess_included and stu_profile and stu_profile.id in present_enrolled_ids:
                continue
            if fi.food_type == "non_veg":
                order_non_veg_extra += oi.quantity
            else:
                order_veg_extra += oi.quantity
            if stu_profile and stu_profile.student_type == "day_scholar":
                non_enrolled_day_orders += oi.quantity
            else:
                additional_canteen_bookings += oi.quantity

    if simulated_additional_orders is not None:
        non_enrolled_day_orders = simulated_additional_orders
        additional_canteen_bookings = 0
        order_veg_extra = round(simulated_additional_orders * 0.6)
        order_non_veg_extra = simulated_additional_orders - order_veg_extra

    expected_veg_demand = expected_veg_mess + order_veg_extra
    expected_non_veg_demand = expected_non_veg_mess + order_non_veg_extra
    expected_total_demand = (
        expected_hostel_students
        + present_day_scholars
        + non_enrolled_day_orders
        + additional_canteen_bookings
    )

    if (is_holiday or is_vacation) and expected_total_demand > 0:
        # Apply event impact factor only to unconfirmed event adjustments when explicit attendance isn't zero
        expected_total_demand = max(0, round(expected_total_demand * impact_factor))
        veg_ratio = expected_veg_demand / max(1, expected_veg_demand + expected_non_veg_demand)
        expected_veg_demand = round(expected_total_demand * veg_ratio)
        expected_non_veg_demand = max(0, expected_total_demand - expected_veg_demand)
    elif special_events and expected_total_demand > 0:
        extra = round(expected_total_demand * (impact_factor - 1.0))
        expected_total_demand += extra
        expected_veg_demand += round(extra * 0.6)
        expected_non_veg_demand += extra - round(extra * 0.6)

    recommended_servings = math.ceil(expected_total_demand * (1.0 + (contingency_percent / 100.0)))
    additional_contingency_servings = max(0, recommended_servings - expected_total_demand)

    # 14-day historical consumption moving average
    lookback_start = target_date - timedelta(days=14)
    hist_rows = (
        db.query(FoodWastage)
        .filter(
            FoodWastage.meal_session == meal_session,
            FoodWastage.record_date >= lookback_start,
            FoodWastage.record_date < target_date,
        )
        .all()
    )
    daily_served: Dict[date, float] = {}
    for hr in hist_rows:
        daily_served[hr.record_date] = daily_served.get(hr.record_date, 0.0) + hr.served_quantity
    historical_moving_avg = (
        round(sum(daily_served.values()) / len(daily_served), 1) if daily_served else None
    )

    total_unmarked = not_marked_hostel + not_marked_day_scholars
    is_provisional = total_unmarked > 0

    breakdown = {
        "method": "Attendance-Based Deterministic Demand Estimation",
        "is_provisional": is_provisional,
        "total_hostel_students": total_hostel_students,
        "present_hostel_students": expected_hostel_students,
        "absent_hostel_students": absent_hostel,
        "not_marked_hostel_students": not_marked_hostel,
        "total_enrolled_day_scholars": total_enrolled_day_scholars,
        "present_day_scholars": present_day_scholars,
        "absent_day_scholars": absent_day_scholars,
        "not_marked_day_scholars": not_marked_day_scholars,
        "additional_canteen_orders": non_enrolled_day_orders + additional_canteen_bookings,
        "expected_veg_demand": expected_veg_demand,
        "expected_non_veg_demand": expected_non_veg_demand,
        "expected_total_demand": expected_total_demand,
        "contingency_percent": contingency_percent,
        "additional_contingency_servings": additional_contingency_servings,
        "recommended_servings": recommended_servings,
        "historical_moving_avg": historical_moving_avg,
        "historical_sample_days": len(daily_served),
        "published_menu_active": bool(pub_menu),
        "menu_has_non_veg_for_session": menu_has_non_veg,
        "attendance_completion_warning": (
            f"Provisional estimate: {not_marked_hostel} hostel student(s) and {not_marked_day_scholars} enrolled day scholar(s) "
            f"have unmarked attendance for {target_date}. Unmarked students are NOT counted as present or absent."
            if is_provisional
            else None
        ),
        "steps": [
            f"Present hostel students eligible for {meal_session}: {expected_hostel_students} (of {total_hostel_students} total; {absent_hostel} absent, {not_marked_hostel} unmarked)",
            f"Present day scholars enrolled for {meal_session}: +{present_day_scholars} (of {total_enrolled_day_scholars} enrolled; {absent_day_scholars} absent, {not_marked_day_scholars} unmarked)",
            f"Additional confirmed canteen orders (excluding mess meals already counted): +{non_enrolled_day_orders + additional_canteen_bookings}",
            f"Expected attendance-based demand: {expected_total_demand} servings (Veg: {expected_veg_demand}, Non-Veg: {expected_non_veg_demand})",
            f"Applied {contingency_percent}% contingency buffer with ceil(): {recommended_servings} recommended servings (+{additional_contingency_servings} buffer)",
        ],
    }

    return {
        "target_date": target_date,
        "meal_session": meal_session,
        "total_hostel_students": total_hostel_students,
        "students_away": absent_hostel,
        "expected_hostel_students": expected_hostel_students,
        "day_scholar_orders": present_day_scholars + non_enrolled_day_orders,
        "present_day_scholars": present_day_scholars,
        "total_enrolled_day_scholars": total_enrolled_day_scholars,
        "additional_canteen_bookings": additional_canteen_bookings,
        "expected_veg_demand": expected_veg_demand,
        "expected_non_veg_demand": expected_non_veg_demand,
        "expected_total_demand": expected_total_demand,
        "contingency_percent": contingency_percent,
        "additional_contingency_servings": additional_contingency_servings,
        "recommended_servings": recommended_servings,
        "historical_moving_avg": historical_moving_avg,
        "is_holiday": is_holiday,
        "is_vacation": is_vacation,
        "special_event_name": special_event_name,
        "not_marked_count": total_unmarked,
        "is_provisional": is_provisional,
        "calculation_breakdown": breakdown,
    }


def upsert_demand_estimate(
    db: Session,
    target_date: date,
    meal_session: str,
    contingency_percent: Optional[float] = None,
) -> DemandEstimate:
    data = compute_demand_estimate(db, target_date, meal_session, contingency_percent=contingency_percent)
    existing = (
        db.query(DemandEstimate)
        .filter(DemandEstimate.target_date == target_date, DemandEstimate.meal_session == meal_session)
        .first()
    )
    if existing:
        existing.total_hostel_students = data["total_hostel_students"]
        existing.students_away = data["students_away"]
        existing.expected_hostel_students = data["expected_hostel_students"]
        existing.day_scholar_orders = data["day_scholar_orders"]
        existing.additional_canteen_bookings = data["additional_canteen_bookings"]
        existing.expected_veg_demand = data["expected_veg_demand"]
        existing.expected_non_veg_demand = data["expected_non_veg_demand"]
        existing.expected_total_demand = data["expected_total_demand"]
        if contingency_percent is not None:
            existing.contingency_percent = data["contingency_percent"]
        existing.additional_contingency_servings = math.ceil(
            data["expected_total_demand"] * (1.0 + existing.contingency_percent / 100.0)
        ) - data["expected_total_demand"]
        existing.recommended_servings = data["expected_total_demand"] + existing.additional_contingency_servings
        existing.historical_moving_avg = data["historical_moving_avg"]
        existing.is_holiday = data["is_holiday"]
        existing.is_vacation = data["is_vacation"]
        existing.special_event_name = data["special_event_name"]
        existing.calculation_breakdown = json.dumps(data["calculation_breakdown"])
        db.flush()
        return existing

    est = DemandEstimate(
        target_date=target_date,
        meal_session=meal_session,
        total_hostel_students=data["total_hostel_students"],
        students_away=data["students_away"],
        expected_hostel_students=data["expected_hostel_students"],
        day_scholar_orders=data["day_scholar_orders"],
        additional_canteen_bookings=data["additional_canteen_bookings"],
        expected_veg_demand=data["expected_veg_demand"],
        expected_non_veg_demand=data["expected_non_veg_demand"],
        expected_total_demand=data["expected_total_demand"],
        contingency_percent=data["contingency_percent"],
        additional_contingency_servings=data["additional_contingency_servings"],
        recommended_servings=data["recommended_servings"],
        historical_moving_avg=data["historical_moving_avg"],
        is_holiday=data["is_holiday"],
        is_vacation=data["is_vacation"],
        special_event_name=data["special_event_name"],
        calculation_breakdown=json.dumps(data["calculation_breakdown"]),
    )
    db.add(est)
    db.flush()
    return est


def recalculate_date_all_sessions(db: Session, target_date: date) -> list[DemandEstimate]:
    results = []
    for session in ("breakfast", "lunch", "snacks", "dinner"):
        results.append(upsert_demand_estimate(db, target_date, session))
    return results

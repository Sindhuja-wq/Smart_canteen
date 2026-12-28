import json
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, require_admin
from app.models.food import FoodItem
from app.models.menu import MenuItem, WeeklyMenu
from app.models.operations import Inventory, Recipe
from app.models.user import User
from app.schemas.operations import MenuGenerateRequest, MenuUpdateRequest
from app.services.audit_service import log_audit, notify_users_bulk
from app.services.menu_service import (
    DAYS_OF_WEEK,
    FALLBACK_POOL,
    generate_weekly_menu,
    validate_menu_rules,
)

router = APIRouter(prefix="/menu", tags=["Weekly Menu Planner"])


def _serialize_menu(menu: WeeklyMenu) -> dict:
    days_grid = {d: {"day_index": d, "day_name": DAYS_OF_WEEK[d], "breakfast": [], "lunch": [], "snacks": [], "dinner": []} for d in range(7)}
    for it in sorted(menu.items, key=lambda x: (x.day_of_week, x.sort_order, x.id)):
        days_grid[it.day_of_week][it.meal_session].append({
            "id": it.id,
            "day_of_week": it.day_of_week,
            "meal_session": it.meal_session,
            "food_item_id": it.food_item_id,
            "custom_dish_name": it.custom_dish_name,
            "food_type": it.food_type,
            "protein_type": it.protein_type,
            "is_vegetarian_alt": it.is_vegetarian_alt,
            "image_url": it.food_item.image_url if it.food_item else None,
        })
    return {
        "id": menu.id,
        "week_start_date": menu.week_start_date,
        "week_end_date": menu.week_end_date,
        "title": menu.title,
        "status": menu.status,
        "non_veg_days": json.loads(menu.non_veg_days_config or "[1, 3, 5]"),
        "rules_warnings": json.loads(menu.rules_warnings or "[]"),
        "notes": menu.notes,
        "published_at": menu.published_at,
        "created_at": menu.created_at,
        "days": [days_grid[d] for d in range(7)],
    }


@router.get("")
def list_weekly_menus(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(WeeklyMenu)
    if current_user.role != "admin":
        q = q.filter(WeeklyMenu.status == "published")
    menus = q.order_by(WeeklyMenu.week_start_date.desc()).all()
    return [_serialize_menu(m) for m in menus]


@router.get("/current")
def get_current_menu(
    target_date: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ref_d = target_date or date.today()
    monday = ref_d - timedelta(days=ref_d.weekday())

    q = db.query(WeeklyMenu).filter(WeeklyMenu.week_start_date == monday)
    if current_user.role != "admin":
        q = q.filter(WeeklyMenu.status == "published")
    menu = q.order_by(WeeklyMenu.id.desc()).first()

    if not menu:
        fallback_q = db.query(WeeklyMenu)
        if current_user.role != "admin":
            fallback_q = fallback_q.filter(WeeklyMenu.status == "published")
        menu = fallback_q.order_by(WeeklyMenu.week_start_date.desc()).first()

    if not menu:
        return None
    return _serialize_menu(menu)


@router.get("/{menu_id}")
def get_menu_detail(
    menu_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    menu = db.query(WeeklyMenu).filter(WeeklyMenu.id == menu_id).first()
    if not menu:
        raise HTTPException(status_code=404, detail="Weekly menu not found")
    if current_user.role != "admin" and menu.status != "published":
        raise HTTPException(status_code=403, detail="Only published menus are visible to students")
    return _serialize_menu(menu)


@router.post("/generate", status_code=status.HTTP_201_CREATED)
def generate_new_weekly_menu(
    payload: MenuGenerateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    # Normalize week_start_date to Monday of that week
    monday = payload.week_start_date - timedelta(days=payload.week_start_date.weekday())
    menu = generate_weekly_menu(
        db,
        week_start_date=monday,
        created_by=admin.id,
        title=payload.title,
        non_veg_days=payload.non_veg_days,
        avoid_repeat_weeks=payload.avoid_repeat_weeks,
    )
    log_audit(db, admin.id, "GENERATE_WEEKLY_MENU", "weekly_menu", menu.id, menu.title)
    db.commit()
    db.refresh(menu)
    return _serialize_menu(menu)


@router.put("/{menu_id}")
def update_weekly_menu(
    menu_id: int,
    payload: MenuUpdateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    menu = db.query(WeeklyMenu).filter(WeeklyMenu.id == menu_id).first()
    if not menu:
        raise HTTPException(status_code=404, detail="Weekly menu not found")

    if payload.title is not None:
        menu.title = payload.title
    if payload.notes is not None:
        menu.notes = payload.notes
    if payload.non_veg_days is not None:
        menu.non_veg_days_config = json.dumps(sorted(list(set(payload.non_veg_days))))

    if payload.items is not None:
        db.query(MenuItem).filter(MenuItem.weekly_menu_id == menu.id).delete()
        db.flush()
        for idx, patch in enumerate(payload.items):
            db.add(
                MenuItem(
                    weekly_menu_id=menu.id,
                    day_of_week=patch.day_of_week,
                    meal_session=patch.meal_session,
                    food_item_id=patch.food_item_id,
                    custom_dish_name=patch.custom_dish_name,
                    food_type=patch.food_type,
                    protein_type=patch.protein_type,
                    is_vegetarian_alt=patch.is_vegetarian_alt,
                    sort_order=idx,
                )
            )
        db.flush()
        db.refresh(menu)

    nv_days = json.loads(menu.non_veg_days_config or "[1, 3, 5]")
    warnings = validate_menu_rules(menu.items, nv_days)
    menu.rules_warnings = json.dumps(warnings)
    log_audit(db, admin.id, "UPDATE_WEEKLY_MENU", "weekly_menu", menu.id, menu.title)
    db.commit()
    db.refresh(menu)
    return _serialize_menu(menu)


@router.post("/{menu_id}/regenerate-day")
def regenerate_specific_day(
    menu_id: int,
    day_of_week: int = Query(..., ge=0, le=6),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    menu = db.query(WeeklyMenu).filter(WeeklyMenu.id == menu_id).first()
    if not menu:
        raise HTTPException(status_code=404, detail="Weekly menu not found")

    # Remove existing veg items for that day (preserve non-veg or rotate cleanly)
    existing_day = [i for i in menu.items if i.day_of_week == day_of_week]
    existing_names = {i.custom_dish_name.lower() for i in existing_day}
    for it in existing_day:
        if it.food_type == "veg":
            db.delete(it)
    db.flush()

    active_veg = db.query(FoodItem).filter(
        FoodItem.is_archived == False, FoodItem.is_available == True, FoodItem.food_type == "veg"
    ).all()

    has_nv = any(i.day_of_week == day_of_week and i.food_type == "non_veg" for i in menu.items)
    for session in ("breakfast", "lunch", "snacks", "dinner"):
        cands = [f for f in active_veg if f.meal_session == session and f.name.lower() not in existing_names]
        if cands:
            pick = cands[(day_of_week + menu.id) % len(cands)]
            db.add(
                MenuItem(
                    weekly_menu_id=menu.id,
                    day_of_week=day_of_week,
                    meal_session=session,
                    food_item_id=pick.id,
                    custom_dish_name=pick.name,
                    food_type="veg",
                    is_vegetarian_alt=(session == "lunch" and has_nv),
                    sort_order=1,
                )
            )
        else:
            pool_key = "lunch_veg" if session == "lunch" else session
            pool = FALLBACK_POOL[pool_key]
            alt = next((p[0] for p in pool if p[0].lower() not in existing_names), pool[0][0])
            db.add(
                MenuItem(
                    weekly_menu_id=menu.id,
                    day_of_week=day_of_week,
                    meal_session=session,
                    food_item_id=None,
                    custom_dish_name=alt,
                    food_type="veg",
                    is_vegetarian_alt=(session == "lunch" and has_nv),
                    sort_order=1,
                )
            )

    db.flush()
    db.refresh(menu)
    nv_days = json.loads(menu.non_veg_days_config or "[1, 3, 5]")
    menu.rules_warnings = json.dumps(validate_menu_rules(menu.items, nv_days))
    log_audit(db, admin.id, "REGENERATE_MENU_DAY", "weekly_menu", menu.id, f"Day {DAYS_OF_WEEK[day_of_week]}")
    db.commit()
    db.refresh(menu)
    return _serialize_menu(menu)


@router.post("/{menu_id}/publish")
def publish_weekly_menu(
    menu_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    menu = db.query(WeeklyMenu).filter(WeeklyMenu.id == menu_id).first()
    if not menu:
        raise HTTPException(status_code=404, detail="Weekly menu not found")

    # Archive other published menus for the exact same week_start_date
    other_pub = (
        db.query(WeeklyMenu)
        .filter(
            WeeklyMenu.week_start_date == menu.week_start_date,
            WeeklyMenu.id != menu.id,
            WeeklyMenu.status == "published",
        )
        .all()
    )
    for om in other_pub:
        om.status = "archived"

    menu.status = "published"
    menu.published_at = datetime.now(timezone.utc)

    student_ids = [u.id for u in db.query(User).filter(User.role == "student", User.is_active == True).all()]
    notify_users_bulk(
        db,
        student_ids,
        title="Weekly Mess Menu Published",
        message=f"{menu.title} is now live. Check your upcoming meals in Weekly Menu.",
        notification_type="menu",
        link_url="/student/weekly-menu",
    )
    log_audit(db, admin.id, "PUBLISH_WEEKLY_MENU", "weekly_menu", menu.id, menu.title)
    db.commit()
    db.refresh(menu)
    return _serialize_menu(menu)


@router.get("/{menu_id}/ingredient-check")
def check_menu_ingredients(
    menu_id: int,
    expected_servings: int = Query(default=50, ge=1, le=2000),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    menu = db.query(WeeklyMenu).filter(WeeklyMenu.id == menu_id).first()
    if not menu:
        raise HTTPException(status_code=404, detail="Weekly menu not found")

    required: dict[int, dict] = {}
    for mi in menu.items:
        if not mi.food_item_id:
            continue
        recipes = db.query(Recipe).filter(Recipe.food_item_id == mi.food_item_id).all()
        for r in recipes:
            inv: Inventory | None = r.ingredient
            if not inv:
                continue
            entry = required.setdefault(
                inv.id,
                {
                    "inventory_id": inv.id,
                    "ingredient_name": inv.ingredient_name,
                    "unit": inv.unit,
                    "available_quantity": inv.available_quantity,
                    "required_quantity": 0.0,
                },
            )
            entry["required_quantity"] += round(r.quantity_per_serving * expected_servings, 2)

    alerts = []
    for item in required.values():
        shortage = max(0.0, round(item["required_quantity"] - item["available_quantity"], 2))
        item["shortage"] = shortage
        item["sufficient"] = shortage == 0
        if shortage > 0:
            alerts.append(item)

    return {"menu_id": menu.id, "expected_servings": expected_servings, "ingredients": list(required.values()), "shortages": alerts}

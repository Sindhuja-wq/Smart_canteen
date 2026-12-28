from datetime import date, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_admin
from app.models.food import FoodItem
from app.models.operations import IngredientUsage, Inventory, Recipe
from app.models.user import User
from app.schemas.operations import InventoryCreateRequest, InventoryUpdateRequest
from app.services.audit_service import log_audit, notify_admins

router = APIRouter(prefix="/inventory", tags=["Inventory Management"])


def _serialize_inv(inv: Inventory) -> dict:
    today = date.today()
    is_low = inv.available_quantity <= inv.min_threshold
    days_to_exp = (inv.expiry_date - today).days if inv.expiry_date else None
    is_expiring = days_to_exp is not None and days_to_exp <= 5
    return {
        "id": inv.id,
        "ingredient_name": inv.ingredient_name,
        "available_quantity": inv.available_quantity,
        "unit": inv.unit,
        "min_threshold": inv.min_threshold,
        "purchase_cost_per_unit": inv.purchase_cost_per_unit,
        "last_purchase_date": inv.last_purchase_date,
        "expiry_date": inv.expiry_date,
        "supplier_name": inv.supplier_name,
        "is_low_stock": is_low,
        "is_expiring_soon": is_expiring,
        "days_to_expiry": days_to_exp,
        "updated_at": inv.updated_at,
    }


@router.get("")
def list_inventory(
    low_stock_only: bool = False,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    items = db.query(Inventory).order_by(Inventory.ingredient_name.asc()).all()
    serialized = [_serialize_inv(i) for i in items]
    if low_stock_only:
        serialized = [i for i in serialized if i["is_low_stock"]]

    usage_history = (
        db.query(IngredientUsage)
        .order_by(IngredientUsage.usage_date.desc(), IngredientUsage.id.desc())
        .limit(30)
        .all()
    )
    usage_out = [
        {
            "id": u.id,
            "inventory_id": u.inventory_id,
            "ingredient_name": u.ingredient.ingredient_name if u.ingredient else "Ingredient",
            "quantity_used": u.quantity_used,
            "unit": u.ingredient.unit if u.ingredient else "",
            "usage_date": u.usage_date,
            "reason": u.reason,
        }
        for u in usage_history
    ]

    # Ingredient availability-based menu feasibility
    recipes = db.query(Recipe).all()
    by_food: dict[int, dict] = {}
    for r in recipes:
        fi = r.food_item
        inv = r.ingredient
        if not fi or not inv:
            continue
        max_serv = int(inv.available_quantity / r.quantity_per_serving) if r.quantity_per_serving > 0 else 999
        entry = by_food.setdefault(
            fi.id,
            {
                "food_item_id": fi.id,
                "food_name": fi.name,
                "max_possible_servings": max_serv,
                "limiting_ingredient": inv.ingredient_name,
            },
        )
        if max_serv < entry["max_possible_servings"]:
            entry["max_possible_servings"] = max_serv
            entry["limiting_ingredient"] = inv.ingredient_name

    return {
        "items": serialized,
        "low_stock_count": sum(1 for i in serialized if i["is_low_stock"]),
        "expiring_soon_count": sum(1 for i in serialized if i["is_expiring_soon"]),
        "usage_history": usage_out,
        "menu_suggestions": sorted(by_food.values(), key=lambda x: x["max_possible_servings"], reverse=True),
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def add_ingredient(
    payload: InventoryCreateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if db.query(Inventory).filter(Inventory.ingredient_name.ilike(payload.ingredient_name.strip())).first():
        raise HTTPException(status_code=409, detail="Ingredient already exists in inventory")

    inv = Inventory(
        ingredient_name=payload.ingredient_name.strip(),
        available_quantity=payload.available_quantity,
        unit=payload.unit,
        min_threshold=payload.min_threshold,
        purchase_cost_per_unit=payload.purchase_cost_per_unit,
        last_purchase_date=payload.last_purchase_date or date.today(),
        expiry_date=payload.expiry_date,
        supplier_name=payload.supplier_name,
    )
    db.add(inv)
    db.flush()
    log_audit(db, admin.id, "CREATE_INVENTORY", "inventory", inv.id, inv.ingredient_name)
    db.commit()
    db.refresh(inv)
    return _serialize_inv(inv)


@router.put("/{inv_id}")
def update_ingredient(
    inv_id: int,
    payload: InventoryUpdateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    inv = db.query(Inventory).filter(Inventory.id == inv_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Inventory item not found")

    if payload.usage_quantity is not None and payload.usage_quantity > 0:
        if payload.usage_quantity > inv.available_quantity:
            raise HTTPException(status_code=400, detail="Usage quantity exceeds available stock")
        inv.available_quantity = round(inv.available_quantity - payload.usage_quantity, 2)
        db.add(
            IngredientUsage(
                inventory_id=inv.id,
                quantity_used=payload.usage_quantity,
                usage_date=date.today(),
                reason=payload.usage_reason or "Kitchen preparation usage",
                recorded_by=admin.id,
            )
        )

    for field in ("available_quantity", "min_threshold", "purchase_cost_per_unit", "last_purchase_date", "expiry_date", "supplier_name"):
        val = getattr(payload, field)
        if val is not None:
            setattr(inv, field, val)

    if inv.available_quantity <= inv.min_threshold:
        notify_admins(
            db,
            title=f"Low Stock Alert: {inv.ingredient_name}",
            message=f"Only {inv.available_quantity} {inv.unit} left (threshold: {inv.min_threshold} {inv.unit}).",
            notification_type="alert",
            link_url="/admin/inventory",
        )

    log_audit(db, admin.id, "UPDATE_INVENTORY", "inventory", inv.id, inv.ingredient_name)
    db.commit()
    db.refresh(inv)
    return _serialize_inv(inv)


@router.get("/recipes")
def list_recipes(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.query(Recipe).all()
    return [
        {
            "id": r.id,
            "food_item_id": r.food_item_id,
            "food_name": r.food_item.name if r.food_item else "",
            "inventory_id": r.inventory_id,
            "ingredient_name": r.ingredient.ingredient_name if r.ingredient else "",
            "quantity_per_serving": r.quantity_per_serving,
            "unit": r.unit,
        }
        for r in rows
    ]


@router.post("/recipes", status_code=status.HTTP_201_CREATED)
def add_recipe_link(
    food_item_id: int = Query(...),
    inventory_id: int = Query(...),
    quantity_per_serving: float = Query(..., gt=0),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    fi = db.query(FoodItem).filter(FoodItem.id == food_item_id).first()
    inv = db.query(Inventory).filter(Inventory.id == inventory_id).first()
    if not fi or not inv:
        raise HTTPException(status_code=404, detail="Food item or ingredient not found")

    existing = db.query(Recipe).filter(Recipe.food_item_id == food_item_id, Recipe.inventory_id == inventory_id).first()
    if existing:
        existing.quantity_per_serving = quantity_per_serving
        existing.unit = inv.unit
    else:
        db.add(Recipe(food_item_id=food_item_id, inventory_id=inventory_id, quantity_per_serving=quantity_per_serving, unit=inv.unit))
    db.commit()
    return {"message": "Recipe requirement saved"}

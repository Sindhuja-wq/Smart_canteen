import secrets
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import UPLOAD_DIR
from app.core.database import get_db
from app.core.deps import get_current_user, require_admin
from app.models.engagement import Feedback
from app.models.food import FoodCategory, FoodItem
from app.models.user import User
from app.schemas.food import FoodCategoryOut, FoodItemCreate, FoodItemOut, FoodItemUpdate
from app.services.audit_service import log_audit

router = APIRouter(prefix="/food", tags=["Food Management"])

ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB


def _serialize_food_item(db: Session, item: FoodItem, rating_map: dict[int, tuple[float, int]]) -> FoodItemOut:
    avg_r, cnt = rating_map.get(item.id, (0.0, 0))
    return FoodItemOut(
        id=item.id,
        category_id=item.category_id,
        category_name=item.category.name if item.category else None,
        name=item.name,
        description=item.description,
        price=item.price,
        stock_quantity=item.stock_quantity,
        is_available=item.is_available,
        is_archived=item.is_archived,
        is_sold_out=(item.stock_quantity <= 0 or not item.is_available),
        food_type=item.food_type,
        protein_type=item.protein_type,
        meal_session=item.meal_session,
        meal_timing=item.meal_timing,
        preparation_time_mins=item.preparation_time_mins,
        ingredients=item.ingredients,
        allergens=item.allergens,
        image_url=item.image_url,
        is_special=item.is_special,
        is_mess_included=item.is_mess_included,
        avg_rating=round(avg_r, 1),
        review_count=cnt,
    )


def _get_rating_map(db: Session) -> dict[int, tuple[float, int]]:
    rows = (
        db.query(
            Feedback.food_item_id,
            func.avg(Feedback.overall_rating),
            func.count(Feedback.id),
        )
        .filter(Feedback.food_item_id.isnot(None))
        .group_by(Feedback.food_item_id)
        .all()
    )
    return {r[0]: (float(r[1]), int(r[2])) for r in rows}


@router.get("/categories", response_model=list[FoodCategoryOut])
def list_categories(db: Session = Depends(get_db)):
    return db.query(FoodCategory).order_by(FoodCategory.display_order).all()


@router.get("/items", response_model=list[FoodItemOut])
def list_food_items(
    category_id: Optional[int] = None,
    food_type: Optional[str] = None,
    meal_session: Optional[str] = None,
    search: Optional[str] = None,
    available_only: bool = False,
    include_archived: bool = False,
    sort_by: str = Query(default="name", pattern="^(name|price_asc|price_desc|stock|special)$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(FoodItem)
    if not (include_archived and current_user.role == "admin"):
        q = q.filter(FoodItem.is_archived == False)
    if category_id:
        q = q.filter(FoodItem.category_id == category_id)
    if food_type:
        q = q.filter(FoodItem.food_type == food_type)
    if meal_session:
        q = q.filter(FoodItem.meal_session == meal_session)
    if available_only:
        q = q.filter(FoodItem.is_available == True, FoodItem.stock_quantity > 0)
    if search:
        pattern = f"%{search.strip()}%"
        q = q.filter(FoodItem.name.ilike(pattern) | FoodItem.description.ilike(pattern))

    if sort_by == "price_asc":
        q = q.order_by(FoodItem.price.asc())
    elif sort_by == "price_desc":
        q = q.order_by(FoodItem.price.desc())
    elif sort_by == "stock":
        q = q.order_by(FoodItem.stock_quantity.asc())
    elif sort_by == "special":
        q = q.order_by(FoodItem.is_special.desc(), FoodItem.name.asc())
    else:
        q = q.order_by(FoodItem.name.asc())

    items = q.all()
    rating_map = _get_rating_map(db)
    return [_serialize_food_item(db, it, rating_map) for it in items]


@router.post("/items", response_model=FoodItemOut, status_code=status.HTTP_201_CREATED)
def create_food_item(
    payload: FoodItemCreate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cat = db.query(FoodCategory).filter(FoodCategory.id == payload.category_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="Food category not found")

    item = FoodItem(
        **payload.model_dump(),
        is_archived=False,
        is_demo=False,
    )
    if item.stock_quantity <= 0:
        item.is_available = False
    db.add(item)
    db.flush()
    log_audit(db, admin.id, "CREATE_FOOD_ITEM", "food_item", item.id, item.name)
    db.commit()
    db.refresh(item)
    return _serialize_food_item(db, item, _get_rating_map(db))


@router.put("/items/{item_id}", response_model=FoodItemOut)
def update_food_item(
    item_id: int,
    payload: FoodItemUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    item = db.query(FoodItem).filter(FoodItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Food item not found")

    data = payload.model_dump(exclude_unset=True)
    if "category_id" in data:
        if not db.query(FoodCategory).filter(FoodCategory.id == data["category_id"]).first():
            raise HTTPException(status_code=404, detail="Food category not found")

    for k, v in data.items():
        setattr(item, k, v)

    # Auto sold-out safeguard
    if item.stock_quantity <= 0:
        item.is_available = False

    log_audit(db, admin.id, "UPDATE_FOOD_ITEM", "food_item", item.id, f"Updated fields: {', '.join(data.keys())}")
    db.commit()
    db.refresh(item)
    return _serialize_food_item(db, item, _get_rating_map(db))


@router.delete("/items/{item_id}")
def archive_food_item(
    item_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    item = db.query(FoodItem).filter(FoodItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Food item not found")

    item.is_archived = True
    item.is_available = False
    log_audit(db, admin.id, "ARCHIVE_FOOD_ITEM", "food_item", item.id, item.name)
    db.commit()
    return {"message": f"'{item.name}' archived safely"}


@router.post("/upload-image")
async def upload_food_image(
    file: UploadFile = File(...),
    admin: User = Depends(require_admin),
):
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename")
    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTS:
        raise HTTPException(status_code=400, detail="Allowed image formats: JPG, PNG, WEBP")

    content = await file.read()
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="Image size exceeds 5 MB limit")

    safe_name = f"food_{secrets.token_hex(8)}{ext}"
    dest = UPLOAD_DIR / safe_name
    dest.write_bytes(content)
    return {"image_url": f"/uploads/{safe_name}"}

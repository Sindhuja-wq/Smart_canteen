from datetime import date, datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class OrderItemInput(BaseModel):
    food_item_id: int
    quantity: int = Field(..., ge=1, le=50)


class OrderCreateRequest(BaseModel):
    slot_id: int
    order_date: Optional[date] = None
    items: List[OrderItemInput] = Field(..., min_length=1)
    special_instructions: Optional[str] = Field(default=None, max_length=500)


class OrderStatusUpdateRequest(BaseModel):
    status: str = Field(..., pattern="^(pending|accepted|preparing|ready|collected|cancelled)$")
    cancel_reason: Optional[str] = None


class OrderPaymentUpdateRequest(BaseModel):
    payment_status: str = Field(..., pattern="^(paid|unpaid)$")


class TokenVerifyRequest(BaseModel):
    token_code: str = Field(..., min_length=4, max_length=30)


class MenuGenerateRequest(BaseModel):
    week_start_date: date
    title: Optional[str] = None
    non_veg_days: List[int] = Field(default=[1, 3, 5])  # 0=Mon .. 6=Sun
    avoid_repeat_weeks: int = Field(default=1, ge=1, le=4)


class MenuItemPatch(BaseModel):
    day_of_week: int = Field(..., ge=0, le=6)
    meal_session: str = Field(..., pattern="^(breakfast|lunch|snacks|dinner)$")
    food_item_id: Optional[int] = None
    custom_dish_name: str = Field(..., min_length=2, max_length=150)
    food_type: str = Field(default="veg", pattern="^(veg|non_veg|egg)$")
    protein_type: Optional[str] = None
    is_vegetarian_alt: bool = False


class MenuUpdateRequest(BaseModel):
    title: Optional[str] = None
    notes: Optional[str] = None
    non_veg_days: Optional[List[int]] = None
    items: Optional[List[MenuItemPatch]] = None


class DemandSimulateRequest(BaseModel):
    target_date: date
    meal_session: str = Field(..., pattern="^(breakfast|lunch|snacks|dinner)$")
    simulated_present_hostel: Optional[int] = Field(default=None, ge=0)
    simulated_away_hostel: Optional[int] = Field(default=None, ge=0)
    simulated_additional_orders: Optional[int] = Field(default=None, ge=0)
    contingency_percent: float = Field(default=5.0, ge=0.0, le=50.0)


class DemandOverrideRequest(BaseModel):
    target_date: date
    meal_session: str = Field(..., pattern="^(breakfast|lunch|snacks|dinner)$")
    overridden_servings: Optional[int] = Field(default=None, ge=0)
    override_reason: Optional[str] = None
    contingency_percent: Optional[float] = Field(default=None, ge=0.0, le=50.0)
    is_approved: bool = True


class WastageCreateRequest(BaseModel):
    record_date: date
    meal_session: str = Field(..., pattern="^(breakfast|lunch|snacks|dinner)$")
    food_item_id: Optional[int] = None
    dish_name: str = Field(..., min_length=2, max_length=150)
    prepared_quantity: float = Field(..., ge=0)
    served_quantity: float = Field(..., ge=0)
    remaining_quantity: Optional[float] = Field(default=None, ge=0)
    discarded_quantity: float = Field(..., ge=0)
    unit: str = Field(default="servings", max_length=30)
    estimated_cost_loss: float = Field(default=0.0, ge=0)
    reason: str = Field(default="Overestimation", max_length=255)


class InventoryCreateRequest(BaseModel):
    ingredient_name: str = Field(..., min_length=2, max_length=120)
    available_quantity: float = Field(..., ge=0)
    unit: str = Field(default="kg", max_length=30)
    min_threshold: float = Field(default=5.0, ge=0)
    purchase_cost_per_unit: float = Field(default=0.0, ge=0)
    last_purchase_date: Optional[date] = None
    expiry_date: Optional[date] = None
    supplier_name: Optional[str] = None


class InventoryUpdateRequest(BaseModel):
    available_quantity: Optional[float] = Field(default=None, ge=0)
    min_threshold: Optional[float] = Field(default=None, ge=0)
    purchase_cost_per_unit: Optional[float] = Field(default=None, ge=0)
    last_purchase_date: Optional[date] = None
    expiry_date: Optional[date] = None
    supplier_name: Optional[str] = None
    usage_quantity: Optional[float] = Field(default=None, ge=0)
    usage_reason: Optional[str] = None


class FeedbackCreateRequest(BaseModel):
    food_item_id: Optional[int] = None
    order_id: Optional[int] = None
    quality_rating: int = Field(..., ge=1, le=5)
    taste_rating: int = Field(..., ge=1, le=5)
    hygiene_rating: int = Field(..., ge=1, le=5)
    service_rating: int = Field(..., ge=1, le=5)
    comments: str = Field(default="", max_length=1500)
    is_complaint: bool = False


class ComplaintResponseRequest(BaseModel):
    complaint_status: str = Field(..., pattern="^(open|in_progress|resolved)$")
    admin_response: str = Field(..., min_length=2, max_length=1000)


class PollCreateRequest(BaseModel):
    title: str = Field(..., min_length=4, max_length=200)
    description: Optional[str] = None
    meal_session: str = Field(default="lunch", pattern="^(breakfast|lunch|snacks|dinner)$")
    target_week_start: Optional[date] = None
    deadline: datetime
    options: List[dict] = Field(..., min_length=2)


class VoteRequest(BaseModel):
    option_id: int


class AnnouncementCreateRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    message: str = Field(..., min_length=5, max_length=2000)
    category: str = Field(default="general", pattern="^(general|menu|holiday|event|urgent)$")
    target_audience: str = Field(default="all", pattern="^(all|hostel|day_scholar)$")
    is_pinned: bool = False

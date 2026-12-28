from datetime import date, datetime, timezone
from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class Inventory(Base):
    __tablename__ = "inventory"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    ingredient_name: Mapped[str] = mapped_column(String(120), unique=True, index=True, nullable=False)
    available_quantity: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    unit: Mapped[str] = mapped_column(String(30), nullable=False, default="kg")  # kg | L | pcs | g | ml
    min_threshold: Mapped[float] = mapped_column(Float, default=5.0, nullable=False)
    purchase_cost_per_unit: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    last_purchase_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    supplier_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Recipe(Base):
    __tablename__ = "recipes"
    __table_args__ = (UniqueConstraint("food_item_id", "inventory_id", name="uq_recipe_food_ingredient"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    food_item_id: Mapped[int] = mapped_column(ForeignKey("food_items.id", ondelete="CASCADE"), nullable=False)
    inventory_id: Mapped[int] = mapped_column(ForeignKey("inventory.id", ondelete="CASCADE"), nullable=False)
    quantity_per_serving: Mapped[float] = mapped_column(Float, nullable=False)
    unit: Mapped[str] = mapped_column(String(30), nullable=False, default="kg")

    food_item = relationship("FoodItem")
    ingredient = relationship("Inventory")


class IngredientUsage(Base):
    __tablename__ = "ingredient_usage"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    inventory_id: Mapped[int] = mapped_column(ForeignKey("inventory.id", ondelete="CASCADE"), index=True, nullable=False)
    quantity_used: Mapped[float] = mapped_column(Float, nullable=False)
    usage_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    reason: Mapped[str] = mapped_column(String(200), nullable=False, default="Daily meal preparation")
    recorded_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    ingredient = relationship("Inventory")


class DemandEstimate(Base):
    __tablename__ = "demand_estimates"
    __table_args__ = (UniqueConstraint("target_date", "meal_session", name="uq_demand_date_session"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    target_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    meal_session: Mapped[str] = mapped_column(String(20), nullable=False)  # breakfast | lunch | snacks | dinner
    total_hostel_students: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    students_away: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    expected_hostel_students: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    day_scholar_orders: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    additional_canteen_bookings: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    expected_veg_demand: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    expected_non_veg_demand: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    expected_total_demand: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    contingency_percent: Mapped[float] = mapped_column(Float, default=5.0, nullable=False)
    additional_contingency_servings: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    recommended_servings: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    overridden_servings: Mapped[int | None] = mapped_column(Integer, nullable=True)
    override_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_approved: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    approved_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    calculation_breakdown: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    historical_moving_avg: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_holiday: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_vacation: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    special_event_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class FoodWastage(Base):
    __tablename__ = "food_wastage"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    record_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    meal_session: Mapped[str] = mapped_column(String(20), nullable=False)  # breakfast | lunch | snacks | dinner
    food_item_id: Mapped[int | None] = mapped_column(ForeignKey("food_items.id", ondelete="SET NULL"), nullable=True)
    dish_name: Mapped[str] = mapped_column(String(150), nullable=False)
    prepared_quantity: Mapped[float] = mapped_column(Float, nullable=False)
    served_quantity: Mapped[float] = mapped_column(Float, nullable=False)
    remaining_quantity: Mapped[float] = mapped_column(Float, nullable=False)
    discarded_quantity: Mapped[float] = mapped_column(Float, nullable=False)
    unit: Mapped[str] = mapped_column(String(30), nullable=False, default="servings")
    surplus_quantity: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    surplus_percentage: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    actual_waste_percentage: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    estimated_cost_loss: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    reason: Mapped[str] = mapped_column(String(255), nullable=False, default="Overestimation")
    recorded_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    food_item = relationship("FoodItem")

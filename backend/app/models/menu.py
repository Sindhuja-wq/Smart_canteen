from datetime import date, datetime, timezone
from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class WeeklyMenu(Base):
    __tablename__ = "weekly_menus"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    week_start_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    week_end_date: Mapped[date] = mapped_column(Date, nullable=False)
    title: Mapped[str] = mapped_column(String(150), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft")  # draft | published | archived
    # JSON string: e.g. "[1, 3, 5]" for Tue/Thu/Sat (0=Mon..6=Sun)
    non_veg_days_config: Mapped[str] = mapped_column(String(100), nullable=False, default="[1, 3, 5]")
    rules_warnings: Mapped[str | None] = mapped_column(Text, nullable=True)  # JSON list of warnings
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    items: Mapped[list["MenuItem"]] = relationship(
        "MenuItem", back_populates="weekly_menu", cascade="all, delete-orphan"
    )


class MenuItem(Base):
    __tablename__ = "menu_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    weekly_menu_id: Mapped[int] = mapped_column(ForeignKey("weekly_menus.id", ondelete="CASCADE"), index=True, nullable=False)
    day_of_week: Mapped[int] = mapped_column(Integer, nullable=False)  # 0=Monday .. 6=Sunday
    meal_session: Mapped[str] = mapped_column(String(20), nullable=False)  # breakfast | lunch | snacks | dinner
    food_item_id: Mapped[int | None] = mapped_column(ForeignKey("food_items.id", ondelete="SET NULL"), nullable=True)
    custom_dish_name: Mapped[str] = mapped_column(String(150), nullable=False)
    food_type: Mapped[str] = mapped_column(String(20), nullable=False, default="veg")  # veg | non_veg | egg
    protein_type: Mapped[str | None] = mapped_column(String(20), nullable=True)
    is_vegetarian_alt: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    weekly_menu: Mapped["WeeklyMenu"] = relationship("WeeklyMenu", back_populates="items")
    food_item = relationship("FoodItem")

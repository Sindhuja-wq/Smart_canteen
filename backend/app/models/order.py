from datetime import date, datetime, timezone
from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class CollectionSlot(Base):
    __tablename__ = "collection_slots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    label: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)  # e.g. "12:30 PM - 12:45 PM"
    start_time: Mapped[str] = mapped_column(String(20), nullable=False)  # "12:30"
    end_time: Mapped[str] = mapped_column(String(20), nullable=False)  # "12:45"
    meal_session: Mapped[str] = mapped_column(String(20), nullable=False, default="lunch")
    max_capacity: Mapped[int] = mapped_column(Integer, default=40, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class Order(Base):
    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    order_number: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    student_id: Mapped[int] = mapped_column(ForeignKey("student_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    slot_id: Mapped[int | None] = mapped_column(ForeignKey("collection_slots.id", ondelete="SET NULL"), nullable=True)
    order_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    # pending | accepted | preparing | ready | collected | cancelled
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending", index=True)
    payment_status: Mapped[str] = mapped_column(String(20), nullable=False, default="unpaid")  # unpaid | paid
    payment_method: Mapped[str] = mapped_column(String(30), nullable=False, default="pay_at_counter")
    total_amount: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    special_instructions: Mapped[str | None] = mapped_column(Text, nullable=True)
    estimated_wait_mins: Mapped[int] = mapped_column(Integer, default=15, nullable=False)
    cancel_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ready_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    collected_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    student = relationship("StudentProfile")
    slot = relationship("CollectionSlot")
    items: Mapped[list["OrderItem"]] = relationship(
        "OrderItem", back_populates="order", cascade="all, delete-orphan"
    )
    token: Mapped["OrderToken | None"] = relationship(
        "OrderToken", back_populates="order", uselist=False, cascade="all, delete-orphan"
    )


class OrderItem(Base):
    __tablename__ = "order_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True, nullable=False)
    food_item_id: Mapped[int] = mapped_column(ForeignKey("food_items.id", ondelete="RESTRICT"), nullable=False)
    food_name_snapshot: Mapped[str] = mapped_column(String(120), nullable=False)
    unit_price: Mapped[float] = mapped_column(Float, nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    subtotal: Mapped[float] = mapped_column(Float, nullable=False)

    order: Mapped["Order"] = relationship("Order", back_populates="items")
    food_item = relationship("FoodItem")


class OrderToken(Base):
    __tablename__ = "order_tokens"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), unique=True, nullable=False)
    token_code: Mapped[str] = mapped_column(String(20), unique=True, index=True, nullable=False)
    qr_payload: Mapped[str] = mapped_column(Text, nullable=False)
    is_used: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    verified_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    order: Mapped["Order"] = relationship("Order", back_populates="token")

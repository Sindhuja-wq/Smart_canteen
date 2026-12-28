from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="student")  # admin | student
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    student_profile: Mapped["StudentProfile | None"] = relationship(
        "StudentProfile", back_populates="user", uselist=False
    )
    notifications: Mapped[list["Notification"]] = relationship(
        "Notification", back_populates="user", cascade="all, delete-orphan"
    )


class HostelBlock(Base):
    __tablename__ = "hostel_blocks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    code: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    total_rooms: Mapped[int] = mapped_column(Integer, default=60, nullable=False)
    warden_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    students: Mapped[list["StudentProfile"]] = relationship("StudentProfile", back_populates="hostel_block")


class StudentProfile(Base):
    __tablename__ = "student_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), unique=True, nullable=True)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False, default="")
    official_email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    register_number: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    department: Mapped[str] = mapped_column(String(100), nullable=False)
    year: Mapped[int] = mapped_column(Integer, nullable=False)  # 1..5
    section: Mapped[str] = mapped_column(String(20), nullable=False, default="A")
    student_type: Mapped[str] = mapped_column(String(20), nullable=False, default="hostel")  # hostel | day_scholar
    hostel_block_id: Mapped[int | None] = mapped_column(ForeignKey("hostel_blocks.id", ondelete="SET NULL"), nullable=True)
    room_number: Mapped[str | None] = mapped_column(String(20), nullable=True)
    dietary_preference: Mapped[str] = mapped_column(String(20), nullable=False, default="veg")  # veg | non_veg
    is_food_enrolled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    required_meal_sessions: Mapped[str] = mapped_column(String(120), nullable=False, default='["lunch"]')
    account_link_status: Mapped[str] = mapped_column(String(30), nullable=False, default="verified")  # unlinked | pending_admin_approval | verified
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_archived: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    user: Mapped["User | None"] = relationship("User", back_populates="student_profile")
    hostel_block: Mapped["HostelBlock | None"] = relationship("HostelBlock", back_populates="students")

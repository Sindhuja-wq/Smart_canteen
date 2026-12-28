from datetime import date
from typing import List, Optional
from pydantic import BaseModel, EmailStr, Field


class HostelBlockCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    code: str = Field(..., min_length=1, max_length=20)
    total_rooms: int = Field(default=60, ge=1)
    warden_name: Optional[str] = None
    description: Optional[str] = None


class HostelBlockOut(BaseModel):
    id: int
    name: str
    code: str
    total_rooms: int
    warden_name: Optional[str] = None
    description: Optional[str] = None
    student_count: int = 0

    class Config:
        from_attributes = True


class AdminStudentCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    register_number: str = Field(..., min_length=3, max_length=50)
    department: str = Field(..., min_length=2, max_length=100)
    year: int = Field(..., ge=1, le=5)
    section: str = Field(default="A", min_length=1, max_length=20)
    student_type: str = Field(default="hostel", pattern="^(hostel|day_scholar)$")
    hostel_block_id: Optional[int] = None
    room_number: Optional[str] = None
    dietary_preference: str = Field(default="veg", pattern="^(veg|non_veg)$")
    is_food_enrolled: bool = True
    required_meal_sessions: List[str] = Field(default=["lunch"])
    is_active: bool = True
    phone: Optional[str] = None


class AdminStudentUpdate(BaseModel):
    full_name: Optional[str] = None
    email: Optional[EmailStr] = None
    department: Optional[str] = None
    year: Optional[int] = Field(default=None, ge=1, le=5)
    section: Optional[str] = None
    student_type: Optional[str] = Field(default=None, pattern="^(hostel|day_scholar)$")
    hostel_block_id: Optional[int] = None
    room_number: Optional[str] = None
    dietary_preference: Optional[str] = Field(default=None, pattern="^(veg|non_veg)$")
    is_food_enrolled: Optional[bool] = None
    required_meal_sessions: Optional[List[str]] = None
    phone: Optional[str] = None
    is_active: Optional[bool] = None
    is_archived: Optional[bool] = None


class AttendanceMarkItem(BaseModel):
    student_id: int
    status: str = Field(..., pattern="^(present|absent)$")
    notes: Optional[str] = None


class BulkAttendanceMark(BaseModel):
    attendance_date: date
    records: List[AttendanceMarkItem]


class CalendarEventCreate(BaseModel):
    event_date: date
    title: str = Field(..., min_length=2, max_length=150)
    event_type: str = Field(default="special_event", pattern="^(holiday|vacation|special_event)$")
    expected_impact_factor: float = Field(default=1.0, ge=0.0, le=3.0)
    notes: Optional[str] = None

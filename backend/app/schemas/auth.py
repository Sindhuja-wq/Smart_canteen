from typing import List, Optional
from pydantic import BaseModel, EmailStr, Field


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6)
    portal: str = Field(default="student", pattern="^(student|admin)$")
    remember_me: bool = False


class StudentRegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    register_number: str = Field(..., min_length=3, max_length=50)
    email: EmailStr
    department: str = Field(..., min_length=2, max_length=100)
    year: int = Field(..., ge=1, le=5)
    section: str = Field(default="A", min_length=1, max_length=20)
    student_type: str = Field(..., pattern="^(hostel|day_scholar)$")
    hostel_block_id: Optional[int] = None
    room_number: Optional[str] = Field(default=None, max_length=20)
    dietary_preference: str = Field(default="veg", pattern="^(veg|non_veg)$")
    phone: Optional[str] = Field(default=None, max_length=20)
    password: str = Field(..., min_length=6, max_length=100)
    confirm_password: str = Field(..., min_length=6, max_length=100)


class StudentProfileOut(BaseModel):
    id: int
    register_number: str
    official_email: str
    department: str
    year: int
    section: str
    student_type: str
    hostel_block_id: Optional[int] = None
    hostel_block_name: Optional[str] = None
    room_number: Optional[str] = None
    dietary_preference: str
    is_food_enrolled: bool = True
    required_meal_sessions: List[str] = ["lunch"]
    account_link_status: str = "verified"
    phone: Optional[str] = None

    class Config:
        from_attributes = True


class UserOut(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    is_active: bool
    is_demo: bool
    student_profile: Optional[StudentProfileOut] = None

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    email: Optional[EmailStr] = None
    department: Optional[str] = Field(default=None, min_length=2, max_length=100)
    year: Optional[int] = Field(default=None, ge=1, le=5)
    section: Optional[str] = Field(default=None, min_length=1, max_length=20)
    dietary_preference: Optional[str] = Field(default=None, pattern="^(veg|non_veg)$")
    phone: Optional[str] = Field(default=None, max_length=20)
    room_number: Optional[str] = Field(default=None, max_length=20)

from typing import Optional
from pydantic import BaseModel, Field


class FoodCategoryOut(BaseModel):
    id: int
    name: str
    slug: str
    description: Optional[str] = None
    meal_timing: str
    display_order: int

    class Config:
        from_attributes = True


class FoodItemCreate(BaseModel):
    category_id: int
    name: str = Field(..., min_length=2, max_length=120)
    description: str = Field(default="", max_length=1000)
    price: float = Field(..., ge=0)
    stock_quantity: int = Field(default=50, ge=0)
    is_available: bool = True
    food_type: str = Field(default="veg", pattern="^(veg|non_veg|egg)$")
    protein_type: Optional[str] = Field(default=None, pattern="^(chicken|mutton|fish|egg|none)$")
    meal_session: str = Field(default="lunch", pattern="^(breakfast|lunch|snacks|dinner|all_day)$")
    meal_timing: str = Field(default="12:00 PM - 02:30 PM", max_length=80)
    preparation_time_mins: int = Field(default=12, ge=1, le=180)
    ingredients: Optional[str] = None
    allergens: Optional[str] = Field(default=None, max_length=255)
    image_url: Optional[str] = Field(default=None, max_length=500)
    is_special: bool = False
    is_mess_included: bool = False


class FoodItemUpdate(BaseModel):
    category_id: Optional[int] = None
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    description: Optional[str] = None
    price: Optional[float] = Field(default=None, ge=0)
    stock_quantity: Optional[int] = Field(default=None, ge=0)
    is_available: Optional[bool] = None
    is_archived: Optional[bool] = None
    food_type: Optional[str] = Field(default=None, pattern="^(veg|non_veg|egg)$")
    protein_type: Optional[str] = Field(default=None, pattern="^(chicken|mutton|fish|egg|none)$")
    meal_session: Optional[str] = Field(default=None, pattern="^(breakfast|lunch|snacks|dinner|all_day)$")
    meal_timing: Optional[str] = None
    preparation_time_mins: Optional[int] = Field(default=None, ge=1, le=180)
    ingredients: Optional[str] = None
    allergens: Optional[str] = None
    image_url: Optional[str] = None
    is_special: Optional[bool] = None
    is_mess_included: Optional[bool] = None


class FoodItemOut(BaseModel):
    id: int
    category_id: int
    category_name: Optional[str] = None
    name: str
    description: str
    price: float
    stock_quantity: int
    is_available: bool
    is_archived: bool
    is_sold_out: bool = False
    food_type: str
    protein_type: Optional[str] = None
    meal_session: str
    meal_timing: str
    preparation_time_mins: int
    ingredients: Optional[str] = None
    allergens: Optional[str] = None
    image_url: Optional[str] = None
    is_special: bool
    is_mess_included: bool
    avg_rating: float = 0.0
    review_count: int = 0

    class Config:
        from_attributes = True

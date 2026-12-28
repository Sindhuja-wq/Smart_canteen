from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.config import UPLOAD_DIR, settings
from app.core.database import Base, engine
import app.models  # noqa: F401
from app.routers import (
    attendance,
    auth,
    dashboard,
    demand,
    engagement,
    food,
    inventory,
    menu,
    orders,
    students,
    wastage,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="FoodBite API",
    description="FoodBite — Smart Canteen & Hostel Mess Management System API",
    version="1.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")

app.include_router(auth.router, prefix="/api")
app.include_router(food.router, prefix="/api")
app.include_router(students.router, prefix="/api")
app.include_router(attendance.router, prefix="/api")
app.include_router(menu.router, prefix="/api")
app.include_router(demand.router, prefix="/api")
app.include_router(orders.router, prefix="/api")
app.include_router(wastage.router, prefix="/api")
app.include_router(inventory.router, prefix="/api")
app.include_router(engagement.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")


@app.get("/api/health", tags=["Health"])
def health_check():
    return {"status": "healthy", "service": "FoodBite Backend", "version": "1.1.0"}

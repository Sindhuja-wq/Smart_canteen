import io
import os
import sys
from datetime import date, timedelta
from pathlib import Path

import openpyxl
import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

TEST_DB = BACKEND_DIR / "data" / "test_canteeniq.db"
if TEST_DB.exists():
    TEST_DB.unlink()

os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"

from app.core.database import Base, SessionLocal, engine  # noqa: E402
import app.models  # noqa: E402, F401
from app.main import app  # noqa: E402
from app.utils.seed import seed_base_catalog  # noqa: E402
from create_admin import create_admin_account  # noqa: E402


@pytest.fixture(scope="module")
def client_and_admin():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_base_catalog(db)
        create_admin_account(
            db=db,
            full_name="QA Personal Admin",
            email="qa.admin@customdomain.org",
            password="AdminPassword!123",
            confirm_password="AdminPassword!123",
        )
    finally:
        db.close()

    with TestClient(app) as client:
        yield client, {"email": "qa.admin@customdomain.org", "password": "AdminPassword!123"}

    engine.dispose()
    if TEST_DB.exists():
        TEST_DB.unlink()


def _ah(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def _xlsx_bytes(headers: list[str], rows: list[list]) -> bytes:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(headers)
    for r in rows:
        ws.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def test_health_auth_and_domain_rules(client_and_admin):
    client, admin_creds = client_and_admin

    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["service"] == "FoodBite Backend"

    # Admin login unrestricted by student email domain
    r_adm = client.post("/api/auth/login", json={
        "email": admin_creds["email"],
        "password": admin_creds["password"],
        "portal": "admin",
    })
    assert r_adm.status_code == 200
    admin_token = r_adm.json()["access_token"]

    # Reject non-@srishakthi.ac.in domains for student registration & login
    for bad_email in [
        "student@gmail.com",
        "student@yahoo.com",
        "student@outlook.com",
        "student@canteeniq.edu",
        "student@srishakthi.ac.in.example.com",
    ]:
        r_bad = client.post("/api/auth/register", json={
            "full_name": "Bad Domain",
            "register_number": "25BAD001",
            "email": bad_email,
            "department": "CSE",
            "year": 1,
            "section": "A",
            "student_type": "hostel",
            "hostel_block_id": 1,
            "room_number": "101",
            "dietary_preference": "veg",
            "password": "Password123",
            "confirm_password": "Password123",
        })
        assert r_bad.status_code == 400
        assert "@srishakthi.ac.in" in r_bad.json()["detail"]

        r_bad_login = client.post("/api/auth/login", json={
            "email": bad_email,
            "password": "Password123",
            "portal": "student",
        })
        assert r_bad_login.status_code == 400
        assert "@srishakthi.ac.in" in r_bad_login.json()["detail"]

    # Student with @srishakthi.ac.in registers cleanly (case-insensitive & trimmed)
    r_ok = client.post("/api/auth/register", json={
        "full_name": "Ananya Sri",
        "register_number": "25CSE001",
        "email": "  Ananya.25CSE001@SriShakthi.ac.in ",
        "department": "CSE",
        "year": 1,
        "section": "A",
        "student_type": "hostel",
        "hostel_block_id": 1,
        "room_number": "102",
        "dietary_preference": "veg",
        "password": "Password123",
        "confirm_password": "Password123",
    })
    assert r_ok.status_code == 201
    student_token = r_ok.json()["access_token"]
    assert r_ok.json()["user"]["email"] == "ananya.25cse001@srishakthi.ac.in"

    # RBAC check
    assert client.get("/api/dashboard/admin", headers=_ah(student_token)).status_code == 403
    assert client.get("/api/dashboard/admin", headers=_ah(admin_token)).status_code == 200

    # Leave management is completely removed / inaccessible
    assert client.get("/api/attendance/leaves", headers=_ah(admin_token)).status_code == 404
    assert client.get("/api/attendance/meal-availability", headers=_ah(student_token)).status_code == 404


def test_student_management_imports_and_secure_linking(client_and_admin):
    client, admin_creds = client_and_admin
    admin_token = client.post("/api/auth/login", json={
        "email": admin_creds["email"], "password": admin_creds["password"], "portal": "admin"
    }).json()["access_token"]

    # Manual hostel student creation
    r_h = client.post("/api/students", headers=_ah(admin_token), json={
        "register_number": "25CSE010",
        "full_name": "Karthik Hostel",
        "email": "karthik.25cse010@srishakthi.ac.in",
        "department": "CSE",
        "year": 2,
        "section": "A",
        "student_type": "hostel",
        "hostel_block_id": 1,
        "room_number": "204",
        "dietary_preference": "non_veg",
    })
    assert r_h.status_code == 201

    # Manual day scholar enrolled in food
    r_ds = client.post("/api/students", headers=_ah(admin_token), json={
        "register_number": "25ECE020",
        "full_name": "Divya DayScholar",
        "email": "divya.25ece020@srishakthi.ac.in",
        "department": "ECE",
        "year": 2,
        "section": "B",
        "student_type": "day_scholar",
        "dietary_preference": "veg",
        "is_food_enrolled": True,
        "required_meal_sessions": ["lunch", "snacks"],
    })
    assert r_ds.status_code == 201

    # Duplicate prevention
    r_dup = client.post("/api/students", headers=_ah(admin_token), json={
        "register_number": "25CSE010",
        "full_name": "Dup",
        "email": "other@srishakthi.ac.in",
        "department": "CSE",
        "year": 2,
        "section": "A",
        "student_type": "hostel",
        "hostel_block_id": 1,
        "room_number": "205",
        "dietary_preference": "veg",
    })
    assert r_dup.status_code == 409

    # Secure linking: attacker cannot claim 25CSE010 using a different email!
    r_hijack = client.post("/api/auth/register", json={
        "full_name": "Attacker",
        "register_number": "25CSE010",
        "email": "attacker@srishakthi.ac.in",
        "department": "CSE",
        "year": 2,
        "section": "A",
        "student_type": "hostel",
        "hostel_block_id": 1,
        "room_number": "204",
        "dietary_preference": "veg",
        "password": "Password123",
        "confirm_password": "Password123",
    })
    assert r_hijack.status_code == 403

    # Hostel CSV bulk import preview & confirm
    csv_hostel = (
        "register_number,full_name,email,department,year,section,hostel_block,room_number,food_preference\n"
        "25IT001,Meera Hostel,meera.25it001@srishakthi.ac.in,IT,1,A,BLK-B,101,Vegetarian\n"
        "25IT002,Bad Domain,bad@gmail.com,IT,1,A,BLK-B,102,Vegetarian\n"
    ).encode("utf-8")
    r_prev = client.post(
        "/api/students/import/preview?student_type=hostel",
        headers=_ah(admin_token),
        files={"file": ("hostel.csv", csv_hostel, "text/csv")},
    )
    assert r_prev.status_code == 200
    assert r_prev.json()["valid_count"] == 1
    assert r_prev.json()["invalid_count"] == 1

    r_conf = client.post(
        "/api/students/import/confirm",
        headers=_ah(admin_token),
        json={"rows": r_prev.json()["rows"], "conflict_mode": "skip"},
    )
    assert r_conf.status_code == 200
    assert r_conf.json()["created_count"] == 1

    # Day scholar XLSX bulk import preview & confirm
    xlsx_ds = _xlsx_bytes(
        ["register_number", "full_name", "email", "department", "year", "section", "food_preference", "meal_sessions"],
        [["25MECH05", "Surya Day", "surya.25mech05@srishakthi.ac.in", "MECH", 3, "A", "Non-Vegetarian", "Lunch"]],
    )
    r_prev_ds = client.post(
        "/api/students/import/preview?student_type=day_scholar",
        headers=_ah(admin_token),
        files={"file": ("dayscholars.xlsx", xlsx_ds, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert r_prev_ds.status_code == 200
    assert r_prev_ds.json()["valid_count"] == 1
    r_conf_ds = client.post(
        "/api/students/import/confirm",
        headers=_ah(admin_token),
        json={"rows": r_prev_ds.json()["rows"], "conflict_mode": "skip"},
    )
    assert r_conf_ds.status_code == 200
    assert r_conf_ds.json()["created_count"] == 1


def test_simplified_attendance_imports_and_demand_calculation(client_and_admin):
    client, admin_creds = client_and_admin
    admin_token = client.post("/api/auth/login", json={
        "email": admin_creds["email"], "password": admin_creds["password"], "portal": "admin"
    }).json()["access_token"]

    target_d = date.today()
    date_str_dmy = target_d.strftime("%d-%m-%Y")

    # Fetch hostel students & mark 25CSE001 Present, 25CSE010 Absent manually
    att_h = client.get("/api/attendance", headers=_ah(admin_token), params={"student_type": "hostel", "attendance_date": target_d.isoformat()}).json()
    id_by_reg = {r["register_number"]: r["student_id"] for r in att_h["records"]}

    r_mark = client.post("/api/attendance/mark", headers=_ah(admin_token), json={
        "attendance_date": target_d.isoformat(),
        "records": [
            {"student_id": id_by_reg["25CSE001"], "status": "present"},
            {"student_id": id_by_reg["25CSE010"], "status": "absent"},
        ],
    })
    assert r_mark.status_code == 200

    # Attendance CSV import for Day Scholars (Present/P & Absent/A)
    csv_att = (
        "register_number,date,attendance\n"
        f"25ECE020,{date_str_dmy},P\n"
        f"25MECH05,{date_str_dmy},A\n"
    ).encode("utf-8")
    r_att_prev = client.post(
        "/api/attendance/import/preview?student_type=day_scholar",
        headers=_ah(admin_token),
        files={"file": ("att.csv", csv_att, "text/csv")},
    )
    assert r_att_prev.status_code == 200
    assert r_att_prev.json()["summary"]["added"] == 2
    r_att_conf = client.post(
        "/api/attendance/import/confirm",
        headers=_ah(admin_token),
        json={"rows": r_att_prev.json()["rows"], "overwrite_existing": True},
    )
    assert r_att_conf.status_code == 200
    assert r_att_conf.json()["added_count"] == 2

    # Demand estimation: 1 Present hostel (25CSE001) + 1 Present day scholar enrolled for lunch (25ECE020) = 2
    # Notice 25IT001 is unmarked -> NOT counted as present or absent -> is_provisional == True!
    dem = client.get("/api/demand", headers=_ah(admin_token), params={"target_date": target_d.isoformat()}).json()
    lunch = next(s for s in dem["sessions"] if s["meal_session"] == "lunch")
    assert lunch["expected_hostel_students"] == 1
    assert lunch["present_day_scholars"] == 1
    assert lunch["expected_total_demand"] == 2
    assert lunch["is_provisional"] is True

    # Edit attendance via XLSX to mark 25CSE010 Present and confirm overwrite
    xlsx_att = _xlsx_bytes(
        ["register_number", "date", "attendance"],
        [["25CSE010", date_str_dmy, "Present"]],
    )
    r_ov_prev = client.post(
        "/api/attendance/import/preview?student_type=hostel",
        headers=_ah(admin_token),
        files={"file": ("att.xlsx", xlsx_att, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert r_ov_prev.status_code == 200
    assert r_ov_prev.json()["summary"]["updated"] == 1
    client.post(
        "/api/attendance/import/confirm",
        headers=_ah(admin_token),
        json={"rows": r_ov_prev.json()["rows"], "overwrite_existing": True},
    )

    dem2 = client.get("/api/demand", headers=_ah(admin_token), params={"target_date": target_d.isoformat()}).json()
    lunch2 = next(s for s in dem2["sessions"] if s["meal_session"] == "lunch")
    assert lunch2["expected_hostel_students"] == 2
    assert lunch2["expected_total_demand"] == 3


def test_ordering_menu_wastage_and_feedback_preserved(client_and_admin):
    client, admin_creds = client_and_admin
    admin_token = client.post("/api/auth/login", json={
        "email": admin_creds["email"], "password": admin_creds["password"], "portal": "admin"
    }).json()["access_token"]
    student_token = client.post("/api/auth/login", json={
        "email": "ananya.25cse001@srishakthi.ac.in", "password": "Password123", "portal": "student"
    }).json()["access_token"]

    # Ordering & single-use token verification
    items = client.get("/api/food/items", headers=_ah(student_token)).json()
    slots = client.get("/api/orders/slots").json()
    paid_item = next(i for i in items if not i["is_mess_included"])

    r_ord = client.post("/api/orders", headers=_ah(student_token), json={
        "slot_id": slots[0]["id"],
        "items": [{"food_item_id": paid_item["id"], "quantity": 1}],
    })
    assert r_ord.status_code == 201
    token_code = r_ord.json()["token_code"]

    assert client.post("/api/orders/verify-token", headers=_ah(admin_token), json={"token_code": token_code}).status_code == 200
    assert client.post("/api/orders/verify-token", headers=_ah(admin_token), json={"token_code": token_code}).status_code == 409

    # Weekly menu generator: 3 non-veg days + veg alternatives
    mon = date.today() - timedelta(days=date.today().weekday())
    w = client.post("/api/menu/generate", headers=_ah(admin_token), json={
        "week_start_date": mon.isoformat(),
        "non_veg_days": [1, 3, 5],
    }).json()
    nv_days = [d for d in w["days"] if any(i["food_type"] == "non_veg" for i in d["lunch"])]
    assert len(nv_days) == 3

    # Wastage calculation
    r_w = client.post("/api/wastage", headers=_ah(admin_token), json={
        "record_date": date.today().isoformat(),
        "meal_session": "lunch",
        "dish_name": "Meals",
        "prepared_quantity": 50,
        "served_quantity": 45,
        "discarded_quantity": 5,
        "unit": "servings",
        "estimated_cost_loss": 250,
        "reason": "QA",
    })
    assert r_w.status_code == 201
    assert r_w.json()["actual_waste_percentage"] == 10.0

    # Student feedback
    r_fb = client.post("/api/engagement/feedback", headers=_ah(student_token), json={
        "quality_rating": 5, "taste_rating": 5, "hygiene_rating": 5, "service_rating": 5,
        "comments": "Fresh and tasty!", "is_complaint": False,
    })
    assert r_fb.status_code == 201

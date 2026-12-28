import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

TEST_DB = BACKEND_DIR / "data" / "test_create_admin.db"
if TEST_DB.exists():
    TEST_DB.unlink()

os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"

from app.core.database import Base, SessionLocal, engine  # noqa: E402
import app.models  # noqa: E402, F401
from app.main import app  # noqa: E402
from app.models.user import User  # noqa: E402
from create_admin import create_admin_account  # noqa: E402


@pytest.fixture(scope="module")
def test_client():
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as client:
        yield client
    engine.dispose()
    if TEST_DB.exists():
        TEST_DB.unlink()


def test_create_admin_and_login_flow(test_client):
    db = SessionLocal()
    try:
        # 1. Create personal admin account using Argon2 & ADMIN role
        admin = create_admin_account(
            db=db,
            full_name="Personal Admin",
            email="personal.admin@canteeniq.edu",
            password="MySecureAdminPassword!9",
            confirm_password="MySecureAdminPassword!9",
        )
        assert admin.role == "admin"
        assert admin.is_demo is False
        assert admin.password_hash.startswith("$argon2")

        # 2. Prevent duplicate email addresses
        with pytest.raises(ValueError, match="already exists"):
            create_admin_account(
                db=db,
                full_name="Duplicate Admin",
                email="PERSONAL.ADMIN@canteeniq.edu",
                password="AnotherPassword123",
                confirm_password="AnotherPassword123",
            )

        # 3. Reject mismatched passwords
        with pytest.raises(ValueError, match="do not match"):
            create_admin_account(
                db=db,
                full_name="Mismatch Admin",
                email="mismatch@canteeniq.edu",
                password="Password123",
                confirm_password="Password456",
            )
    finally:
        db.close()

    # 4. Verify the newly created administrator can log in via Admin Login endpoint
    r_login = test_client.post(
        "/api/auth/login",
        json={
            "email": "personal.admin@canteeniq.edu",
            "password": "MySecureAdminPassword!9",
            "portal": "admin",
            "remember_me": False,
        },
    )
    assert r_login.status_code == 200
    token = r_login.json()["access_token"]
    assert r_login.json()["user"]["role"] == "admin"

    # 5. Verify access to protected admin endpoint
    r_dash = test_client.get(
        "/api/dashboard/admin",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert r_dash.status_code == 200

    # 6. Verify admin cannot sign in via student portal (blocked by @srishakthi.ac.in domain check -> 400)
    r_wrong_portal = test_client.post(
        "/api/auth/login",
        json={
            "email": "personal.admin@canteeniq.edu",
            "password": "MySecureAdminPassword!9",
            "portal": "student",
        },
    )
    assert r_wrong_portal.status_code == 400

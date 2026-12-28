"""Interactive CLI utility to create a personal FoodBite administrator account."""

import getpass
import sys
from pathlib import Path

from email_validator import EmailNotValidError, validate_email
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

# Ensure backend/ is on sys.path whether executed from project root or backend/
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import Base, SessionLocal, engine  # noqa: E402
from app.core.security import hash_password  # noqa: E402
import app.models  # noqa: E402, F401
from app.models.user import User  # noqa: E402
from app.services.audit_service import log_audit  # noqa: E402


def create_admin_account(
    db: Session,
    full_name: str,
    email: str,
    password: str,
    confirm_password: str,
) -> User:
    """Validate inputs, enforce uniqueness, hash password with Argon2, and persist an admin user."""
    clean_name = full_name.strip()
    if len(clean_name) < 2 or len(clean_name) > 150:
        raise ValueError("Full name must be between 2 and 150 characters.")

    try:
        validated = validate_email(email.strip(), check_deliverability=False)
        clean_email = validated.normalized.lower()
    except EmailNotValidError as exc:
        raise ValueError(f"Invalid email address: {exc}") from exc

    if len(password) < 6:
        raise ValueError("Password must be at least 6 characters long.")
    if password != confirm_password:
        raise ValueError("Password and confirm password do not match.")

    existing = db.query(User).filter(User.email == clean_email).first()
    if existing:
        raise ValueError(f"An account with email '{clean_email}' already exists.")

    admin_user = User(
        email=clean_email,
        password_hash=hash_password(password),
        full_name=clean_name,
        role="admin",
        is_active=True,
        is_demo=False,
    )
    db.add(admin_user)
    try:
        db.flush()
        log_audit(
            db,
            admin_user.id,
            "CREATE_ADMIN_CLI",
            "user",
            admin_user.id,
            f"Created personal admin account: {clean_email}",
        )
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ValueError(f"An account with email '{clean_email}' already exists.") from exc

    db.refresh(admin_user)
    return admin_user


def main() -> int:
    print("=" * 56)
    print("  FoodBite - Create Personal Administrator Account")
    print("=" * 56)

    Base.metadata.create_all(bind=engine)

    try:
        full_name = input("Admin full name: ").strip()
        email = input("Email address: ").strip()
        password = getpass.getpass("Password (hidden, min 6 chars): ")
        confirm_password = getpass.getpass("Confirm password (hidden): ")
    except (KeyboardInterrupt, EOFError):
        print("\nCancelled. No changes were made.")
        return 1

    db = SessionLocal()
    try:
        admin_user = create_admin_account(
            db=db,
            full_name=full_name,
            email=email,
            password=password,
            confirm_password=confirm_password,
        )
    except ValueError as err:
        print(f"\n[ERROR] {err}")
        return 1
    finally:
        db.close()

    print("\n" + "-" * 56)
    print("Administrator account created successfully!")
    print(f"  ID    : {admin_user.id}")
    print(f"  Name  : {admin_user.full_name}")
    print(f"  Email : {admin_user.email}")
    print(f"  Role  : {admin_user.role}")
    print("You can now sign in on the Admin Login page (/admin/login).")
    print("-" * 56)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

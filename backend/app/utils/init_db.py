import argparse
import sys
from pathlib import Path

# Ensure backend/ is in sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))

from app.core.database import Base, SessionLocal, engine
import app.models  # noqa: F401
from app.utils.cleanup_demo import migrate_student_profiles_schema
from app.utils.seed import seed_base_catalog, seed_database

import sqlite3
from app.core.config import DATA_DIR


def main():
    parser = argparse.ArgumentParser(description="Initialize FoodBite database.")
    parser.add_argument(
        "--with-demo",
        action="store_true",
        help="Optionally load fictional demonstration records (not run automatically).",
    )
    args = parser.parse_args()

    print("Initializing FoodBite SQLite database...")
    Base.metadata.create_all(bind=engine)

    db_file = DATA_DIR / "canteeniq.db"
    if db_file.exists():
        conn = sqlite3.connect(db_file)
        try:
            migrate_student_profiles_schema(conn)
            conn.commit()
        finally:
            conn.close()

    db = SessionLocal()
    try:
        if args.with_demo:
            res = seed_database(db)
            print(f"Database status (with demo): {res['status']}")
            print(f"  Demo Admin   : {res['admin_email']} / {res['admin_password']}")
            print(f"  Demo Student : {res['student_email']} / {res['student_password']}")
        else:
            res = seed_base_catalog(db)
            print(f"Base catalog initialization: {res['status']}")
            print("No fake students, orders, attendance, or wastage records were created.")
            print("To create your personal administrator account, run:")
            print("  backend\\.venv\\Scripts\\python.exe backend\\create_admin.py")
    finally:
        db.close()


if __name__ == "__main__":
    main()

"""Safely backup SQLite DB, migrate student_profiles schema, and remove confirmed demonstration records."""

import shutil
import sqlite3
import sys
from datetime import datetime
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import DATA_DIR  # noqa: E402


def create_verified_backup(db_path: Path) -> Path:
    backup_dir = DATA_DIR / "backups"
    backup_dir.mkdir(parents=True, exist_ok=True)
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    backup_path = backup_dir / f"canteeniq_backup_{ts}.db"
    shutil.copy2(db_path, backup_path)

    conn = sqlite3.connect(backup_path)
    try:
        tables = conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table'"
        ).fetchall()
        if not tables:
            raise RuntimeError("Backup verification failed: no tables found")
    finally:
        conn.close()
    return backup_path


def migrate_student_profiles_schema(conn: sqlite3.Connection) -> None:
    """Safely migrate student_profiles to support unlinked admin-managed records & new fields."""
    cols = {
        row[1]: row for row in conn.execute("PRAGMA table_info(student_profiles)").fetchall()
    }
    if not cols:
        return

    # Check if user_id is still NOT NULL (notnull == 1) or new columns missing
    needs_rebuild = (
        cols.get("user_id", (None, None, None, 1))[3] == 1
        or "full_name" not in cols
        or "official_email" not in cols
        or "section" not in cols
        or "is_food_enrolled" not in cols
        or "required_meal_sessions" not in cols
        or "account_link_status" not in cols
        or "is_active" not in cols
        or "is_archived" not in cols
    )
    if not needs_rebuild:
        return

    conn.execute("PRAGMA foreign_keys=OFF")
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS student_profiles_new (
            id INTEGER PRIMARY KEY,
            user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL,
            full_name VARCHAR(150) NOT NULL DEFAULT '',
            official_email VARCHAR(255) NOT NULL UNIQUE,
            register_number VARCHAR(50) NOT NULL UNIQUE,
            department VARCHAR(100) NOT NULL,
            year INTEGER NOT NULL,
            section VARCHAR(20) NOT NULL DEFAULT 'A',
            student_type VARCHAR(20) NOT NULL DEFAULT 'hostel',
            hostel_block_id INTEGER REFERENCES hostel_blocks(id) ON DELETE SET NULL,
            room_number VARCHAR(20),
            dietary_preference VARCHAR(20) NOT NULL DEFAULT 'veg',
            is_food_enrolled BOOLEAN NOT NULL DEFAULT 1,
            required_meal_sessions VARCHAR(120) NOT NULL DEFAULT '["lunch"]',
            account_link_status VARCHAR(30) NOT NULL DEFAULT 'verified',
            phone VARCHAR(20),
            is_active BOOLEAN NOT NULL DEFAULT 1,
            is_archived BOOLEAN NOT NULL DEFAULT 0,
            is_demo BOOLEAN NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL
        )
        """
    )

    # Copy existing rows preserving user_id, email, full_name from users
    existing_rows = conn.execute(
        """
        SELECT sp.id, sp.user_id, COALESCE(u.full_name, ''), COALESCE(u.email, sp.register_number || '@srishakthi.ac.in'),
               sp.register_number, sp.department, sp.year, sp.student_type,
               sp.hostel_block_id, sp.room_number,
               CASE WHEN sp.dietary_preference = 'non_veg' THEN 'non_veg' ELSE 'veg' END,
               sp.phone, sp.is_demo, sp.created_at, sp.updated_at
        FROM student_profiles sp
        LEFT JOIN users u ON u.id = sp.user_id
        """
    ).fetchall()

    for row in existing_rows:
        conn.execute(
            """
            INSERT INTO student_profiles_new (
                id, user_id, full_name, official_email, register_number, department, year,
                section, student_type, hostel_block_id, room_number, dietary_preference,
                is_food_enrolled, required_meal_sessions, account_link_status,
                phone, is_active, is_archived, is_demo, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'A', ?, ?, ?, ?, 1, '["lunch"]', 'verified', ?, 1, 0, ?, ?, ?)
            """,
            row,
        )

    conn.execute("DROP TABLE student_profiles")
    conn.execute("ALTER TABLE student_profiles_new RENAME TO student_profiles")
    conn.execute("CREATE INDEX IF NOT EXISTS ix_student_profiles_id ON student_profiles (id)")
    conn.execute("CREATE UNIQUE INDEX IF NOT EXISTS ix_student_profiles_register_number ON student_profiles (register_number)")
    conn.execute("CREATE UNIQUE INDEX IF NOT EXISTS ix_student_profiles_official_email ON student_profiles (official_email)")
    conn.execute("PRAGMA foreign_keys=ON")


def cleanup_demo_records(db_path: Path | None = None) -> dict:
    db_file = db_path or (DATA_DIR / "canteeniq.db")
    if not db_file.exists():
        return {"status": "no_database"}

    backup_path = create_verified_backup(db_file)
    conn = sqlite3.connect(db_file)
    conn.row_factory = sqlite3.Row
    removed = {}

    try:
        migrate_student_profiles_schema(conn)

        # Normalize any legacy attendance statuses to present/absent/not_marked
        conn.execute(
            "UPDATE hostel_attendance SET status='absent' WHERE status IN ('on_leave', 'temporarily_away')"
        )

        # Count non-demo admin users before deciding on demo admin
        non_demo_admins = conn.execute(
            "SELECT COUNT(*) FROM users WHERE role='admin' AND is_demo=0 AND is_active=1"
        ).fetchone()[0]

        # Delete confirmed demo operational records
        demo_deletes = [
            ("order_tokens", "DELETE FROM order_tokens WHERE order_id IN (SELECT id FROM orders WHERE is_demo=1)"),
            ("order_items", "DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE is_demo=1)"),
            ("orders", "DELETE FROM orders WHERE is_demo=1"),
            ("hostel_attendance", "DELETE FROM hostel_attendance WHERE is_demo=1"),
            ("leave_requests", "DELETE FROM leave_requests WHERE is_demo=1"),
            ("food_wastage", "DELETE FROM food_wastage WHERE is_demo=1"),
            ("feedback", "DELETE FROM feedback WHERE is_demo=1"),
            ("votes", "DELETE FROM votes WHERE student_id IN (SELECT id FROM student_profiles WHERE is_demo=1)"),
            (
                "poll_options",
                "DELETE FROM poll_options WHERE poll_id IN (SELECT id FROM menu_polls WHERE title LIKE '%Which special dish would you prefer next Sunday Lunch%')",
            ),
            (
                "menu_polls",
                "DELETE FROM menu_polls WHERE title LIKE '%Which special dish would you prefer next Sunday Lunch%'",
            ),
            (
                "notifications",
                "DELETE FROM notifications WHERE user_id IN (SELECT id FROM users WHERE is_demo=1)",
            ),
            (
                "announcements",
                "DELETE FROM announcements WHERE created_by IN (SELECT id FROM users WHERE is_demo=1)",
            ),
            (
                "calendar_events",
                "DELETE FROM calendar_events WHERE title = 'Annual Tech Fest Symposium'",
            ),
            (
                "demand_estimates",
                "DELETE FROM demand_estimates WHERE approved_by IS NULL AND overridden_servings IS NULL",
            ),
            (
                "menu_items",
                "DELETE FROM menu_items WHERE weekly_menu_id IN (SELECT id FROM weekly_menus WHERE is_demo=1)",
            ),
            ("weekly_menus", "DELETE FROM weekly_menus WHERE is_demo=1"),
            ("student_profiles", "DELETE FROM student_profiles WHERE is_demo=1"),
            ("student_users", "DELETE FROM users WHERE role='student' AND is_demo=1"),
        ]

        for label, sql in demo_deletes:
            try:
                cur = conn.execute(sql)
                removed[label] = cur.rowcount
            except sqlite3.OperationalError:
                removed[label] = 0

        # Remove or disable demo admin ONLY if a non-demo admin exists
        if non_demo_admins >= 1:
            cur = conn.execute("DELETE FROM users WHERE role='admin' AND is_demo=1")
            removed["demo_admin"] = cur.rowcount
        else:
            removed["demo_admin"] = 0

        # Update branding setting if present
        conn.execute(
            "UPDATE settings SET value='FoodBite Campus Dining' WHERE key='canteen_name' AND value LIKE 'CanteenIQ%'"
        )

        # Count preserved records
        preserved_users = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        preserved_food = conn.execute("SELECT COUNT(*) FROM food_items").fetchone()[0]
        conn.commit()
    finally:
        conn.close()

    return {
        "status": "cleaned",
        "backup_path": str(backup_path.resolve()),
        "non_demo_admins_found": non_demo_admins,
        "demo_admin_preserved_for_access": non_demo_admins == 0,
        "removed": removed,
        "preserved_users": preserved_users,
        "preserved_food_items": preserved_food,
    }


if __name__ == "__main__":
    res = cleanup_demo_records()
    print("FoodBite Demo Data Cleanup Report:")
    print(f"  Backup Path : {res.get('backup_path')}")
    print(f"  Non-demo Admins Found : {res.get('non_demo_admins_found')}")
    print(f"  Demo Admin Preserved  : {res.get('demo_admin_preserved_for_access')}")
    print(f"  Preserved Users       : {res.get('preserved_users')}")
    print(f"  Preserved Food Items  : {res.get('preserved_food_items')}")
    print("  Removed Counts:")
    for k, v in res.get("removed", {}).items():
        if v:
            print(f"    - {k}: {v}")

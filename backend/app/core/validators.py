from datetime import date, datetime
from email_validator import EmailNotValidError, validate_email

ALLOWED_STUDENT_EMAIL_DOMAIN = "srishakthi.ac.in"
STUDENT_DOMAIN_ERROR = (
    "Please use your official college email address ending with @srishakthi.ac.in."
)


def normalize_and_validate_student_email(email: str) -> str:
    """Trim, lowercase, validate email syntax, and enforce exact @srishakthi.ac.in domain."""
    cleaned = (email or "").strip().lower()
    try:
        info = validate_email(cleaned, check_deliverability=False)
        normalized = info.normalized.lower()
    except EmailNotValidError as exc:
        raise ValueError(STUDENT_DOMAIN_ERROR) from exc

    local_part, sep, domain_part = normalized.partition("@")
    if not sep or not local_part or domain_part != ALLOWED_STUDENT_EMAIL_DOMAIN:
        raise ValueError(STUDENT_DOMAIN_ERROR)
    return normalized


def normalize_food_preference(value: str) -> str:
    raw = (value or "").strip().lower().replace("-", "_").replace(" ", "_")
    if raw in ("veg", "vegetarian", "v"):
        return "veg"
    if raw in ("non_veg", "nonveg", "non_vegetarian", "nv"):
        return "non_veg"
    raise ValueError("Invalid food preference. Allowed: Vegetarian or Non-Vegetarian.")


def normalize_attendance_value(value: str) -> str:
    raw = (value or "").strip().lower()
    if raw in ("present", "p"):
        return "present"
    if raw in ("absent", "a"):
        return "absent"
    raise ValueError("Invalid attendance value. Allowed: Present (P) or Absent (A).")


def parse_flexible_date(value: str) -> date:
    raw = (value or "").strip()
    for fmt in ("%d-%m-%Y", "%Y-%m-%d", "%d/%m/%Y"):
        try:
            return datetime.strptime(raw, fmt).date()
        except ValueError:
            continue
    raise ValueError(f"Invalid date '{raw}'. Use DD-MM-YYYY or YYYY-MM-DD.")

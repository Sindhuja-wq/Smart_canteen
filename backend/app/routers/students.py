import csv
import io
import json
from typing import List, Optional

import openpyxl
from fastapi import APIRouter, Body, Depends, File, HTTPException, Query, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_admin
from app.core.validators import normalize_and_validate_student_email, normalize_food_preference
from app.models.user import HostelBlock, StudentProfile, User
from app.schemas.attendance import AdminStudentCreate, AdminStudentUpdate, HostelBlockCreate, HostelBlockOut
from app.services.audit_service import log_audit, notify_user

router = APIRouter(prefix="/students", tags=["Student Management"])

HOSTEL_TEMPLATE_HEADERS = [
    "register_number",
    "full_name",
    "email",
    "department",
    "year",
    "section",
    "hostel_block",
    "room_number",
    "food_preference",
]

DAY_SCHOLAR_TEMPLATE_HEADERS = [
    "register_number",
    "full_name",
    "email",
    "department",
    "year",
    "section",
    "food_preference",
    "meal_sessions",
]

VALID_MEAL_SESSIONS = {"breakfast", "lunch", "snacks", "dinner"}


def _parse_sessions_list(raw: str | None) -> List[str]:
    if not raw:
        return ["lunch"]
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(x).lower() for x in parsed if str(x).lower() in VALID_MEAL_SESSIONS] or ["lunch"]
    except ValueError:
        pass
    parts = [s.strip().lower().replace("evening snacks", "snacks") for s in str(raw).split(",") if s.strip()]
    valid = [p for p in parts if p in VALID_MEAL_SESSIONS]
    return valid or ["lunch"]


def _serialize_student(sp: StudentProfile) -> dict:
    return {
        "id": sp.id,
        "user_id": sp.user_id,
        "full_name": sp.full_name or (sp.user.full_name if sp.user else ""),
        "email": sp.official_email or (sp.user.email if sp.user else ""),
        "is_active": sp.is_active,
        "is_archived": sp.is_archived,
        "is_demo": sp.is_demo,
        "register_number": sp.register_number,
        "department": sp.department,
        "year": sp.year,
        "section": sp.section,
        "student_type": sp.student_type,
        "hostel_block_id": sp.hostel_block_id,
        "hostel_block_name": sp.hostel_block.name if sp.hostel_block else None,
        "hostel_block_code": sp.hostel_block.code if sp.hostel_block else None,
        "room_number": sp.room_number,
        "dietary_preference": sp.dietary_preference,
        "food_preference": "Vegetarian" if sp.dietary_preference == "veg" else "Non-Vegetarian",
        "is_food_enrolled": sp.is_food_enrolled,
        "required_meal_sessions": _parse_sessions_list(sp.required_meal_sessions),
        "account_link_status": sp.account_link_status,
        "phone": sp.phone,
    }


def _read_spreadsheet_rows(filename: str, content: bytes) -> tuple[list[str], list[dict]]:
    fname = filename.lower()
    if fname.endswith(".csv"):
        text = content.decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(text))
        headers = [str(h or "").strip().lower() for h in (reader.fieldnames or [])]
        rows = []
        for r in reader:
            cleaned = {str(k or "").strip().lower(): (str(v).strip() if v is not None else "") for k, v in r.items()}
            if any(cleaned.values()):
                rows.append(cleaned)
        return headers, rows
    if fname.endswith(".xlsx"):
        wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True)
        ws = wb.active
        header_row = next(ws.iter_rows(min_row=1, max_row=1), [])
        headers = [str(cell.value or "").strip().lower() for cell in header_row]
        rows = []
        for row in ws.iter_rows(min_row=2, values_only=True):
            if not any(row):
                continue
            item = {
                headers[i]: (str(row[i]).strip() if i < len(row) and row[i] is not None else "")
                for i in range(len(headers))
                if headers[i]
            }
            rows.append(item)
        return headers, rows
    raise HTTPException(status_code=400, detail="Unsupported file format. Upload .csv or .xlsx")


def _build_xlsx_bytes(headers: list[str], rows: list[list]) -> bytes:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(headers)
    for row in rows:
        ws.append(row)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


@router.get("/blocks", response_model=list[HostelBlockOut])
def list_blocks(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    blocks = db.query(HostelBlock).order_by(HostelBlock.name).all()
    out = []
    for b in blocks:
        cnt = (
            db.query(StudentProfile)
            .filter(StudentProfile.hostel_block_id == b.id, StudentProfile.is_archived == False)
            .count()
        )
        out.append(
            HostelBlockOut(
                id=b.id,
                name=b.name,
                code=b.code,
                total_rooms=b.total_rooms,
                warden_name=b.warden_name,
                description=b.description,
                student_count=cnt,
            )
        )
    return out


@router.post("/blocks", response_model=HostelBlockOut, status_code=status.HTTP_201_CREATED)
def create_block(payload: HostelBlockCreate, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    if db.query(HostelBlock).filter((HostelBlock.name == payload.name) | (HostelBlock.code == payload.code)).first():
        raise HTTPException(status_code=409, detail="Hostel block name or code already exists")
    block = HostelBlock(**payload.model_dump())
    db.add(block)
    db.flush()
    log_audit(db, admin.id, "CREATE_HOSTEL_BLOCK", "hostel_block", block.id, block.name)
    db.commit()
    db.refresh(block)
    return HostelBlockOut(
        id=block.id,
        name=block.name,
        code=block.code,
        total_rooms=block.total_rooms,
        warden_name=block.warden_name,
        description=block.description,
        student_count=0,
    )


@router.get("")
def list_students(
    student_type: Optional[str] = None,
    food_enrolled_only: bool = False,
    department: Optional[str] = None,
    year: Optional[int] = None,
    section: Optional[str] = None,
    hostel_block_id: Optional[int] = None,
    food_preference: Optional[str] = None,
    is_active: Optional[bool] = None,
    include_archived: bool = False,
    search: Optional[str] = None,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    all_active = db.query(StudentProfile).filter(StudentProfile.is_archived == False).all()
    summary = {
        "total_students": len(all_active),
        "hostel_students": sum(1 for s in all_active if s.student_type == "hostel"),
        "day_scholars_requiring_food": sum(
            1 for s in all_active if s.student_type == "day_scholar" and s.is_food_enrolled
        ),
        "veg_students": sum(1 for s in all_active if s.dietary_preference == "veg"),
        "non_veg_students": sum(1 for s in all_active if s.dietary_preference == "non_veg"),
        "pending_links": sum(1 for s in all_active if s.account_link_status == "pending_admin_approval"),
    }

    q = db.query(StudentProfile)
    if not include_archived:
        q = q.filter(StudentProfile.is_archived == False)
    if student_type:
        q = q.filter(StudentProfile.student_type == student_type)
    if food_enrolled_only:
        q = q.filter(StudentProfile.is_food_enrolled == True)
    if department:
        q = q.filter(StudentProfile.department == department)
    if year:
        q = q.filter(StudentProfile.year == year)
    if section:
        q = q.filter(StudentProfile.section == section.upper())
    if hostel_block_id:
        q = q.filter(StudentProfile.hostel_block_id == hostel_block_id)
    if food_preference:
        q = q.filter(StudentProfile.dietary_preference == food_preference)
    if is_active is not None:
        q = q.filter(StudentProfile.is_active == is_active)
    if search:
        pat = f"%{search.strip()}%"
        q = q.filter(
            StudentProfile.full_name.ilike(pat)
            | StudentProfile.official_email.ilike(pat)
            | StudentProfile.register_number.ilike(pat)
            | StudentProfile.room_number.ilike(pat)
        )

    students = q.order_by(StudentProfile.register_number.asc()).all()
    return {"summary": summary, "items": [_serialize_student(s) for s in students]}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_student(payload: AdminStudentCreate, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    try:
        clean_email = normalize_and_validate_student_email(str(payload.email))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    clean_reg = payload.register_number.upper().strip()

    if db.query(StudentProfile).filter(StudentProfile.register_number == clean_reg).first():
        raise HTTPException(status_code=409, detail="Register number already exists")
    if (
        db.query(StudentProfile).filter(StudentProfile.official_email == clean_email).first()
        or db.query(User).filter(User.email == clean_email).first()
    ):
        raise HTTPException(status_code=409, detail="Official college email already registered")

    if payload.student_type == "hostel":
        if not payload.hostel_block_id or not payload.room_number:
            raise HTTPException(status_code=400, detail="Hostel block and room number are required for hostel students")
        if not db.query(HostelBlock).filter(HostelBlock.id == payload.hostel_block_id).first():
            raise HTTPException(status_code=404, detail="Hostel block not found")

    sessions_clean = [s for s in payload.required_meal_sessions if s in VALID_MEAL_SESSIONS] or ["lunch"]
    if payload.student_type == "hostel":
        sessions_clean = ["breakfast", "lunch", "snacks", "dinner"]

    sp = StudentProfile(
        user_id=None,
        full_name=payload.full_name.strip(),
        official_email=clean_email,
        register_number=clean_reg,
        department=payload.department.strip().upper(),
        year=payload.year,
        section=payload.section.strip().upper(),
        student_type=payload.student_type,
        hostel_block_id=payload.hostel_block_id if payload.student_type == "hostel" else None,
        room_number=payload.room_number.strip() if (payload.student_type == "hostel" and payload.room_number) else None,
        dietary_preference=payload.dietary_preference,
        is_food_enrolled=True if payload.student_type == "hostel" else payload.is_food_enrolled,
        required_meal_sessions=json.dumps(sessions_clean),
        account_link_status="unlinked",
        phone=payload.phone,
        is_active=payload.is_active,
        is_archived=False,
        is_demo=False,
    )
    db.add(sp)
    db.flush()
    log_audit(db, admin.id, "ADMIN_CREATE_STUDENT", "student_profile", clean_reg)
    db.commit()
    db.refresh(sp)
    return _serialize_student(sp)


@router.put("/{student_id}")
def update_student(
    student_id: int,
    payload: AdminStudentUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    sp = db.query(StudentProfile).filter(StudentProfile.id == student_id).first()
    if not sp:
        raise HTTPException(status_code=404, detail="Student not found")

    if payload.email is not None:
        try:
            clean_email = normalize_and_validate_student_email(str(payload.email))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        dup_sp = db.query(StudentProfile).filter(StudentProfile.official_email == clean_email, StudentProfile.id != sp.id).first()
        dup_u = db.query(User).filter(User.email == clean_email, User.id != (sp.user_id or -1)).first()
        if dup_sp or dup_u:
            raise HTTPException(status_code=409, detail="Official email already used by another account")
        sp.official_email = clean_email
        if sp.user:
            sp.user.email = clean_email

    if payload.full_name is not None:
        sp.full_name = payload.full_name.strip()
        if sp.user:
            sp.user.full_name = sp.full_name

    if payload.is_active is not None:
        sp.is_active = payload.is_active
        if sp.user:
            sp.user.is_active = payload.is_active

    if payload.is_archived is not None:
        sp.is_archived = payload.is_archived
        if payload.is_archived:
            sp.is_active = False

    for field in ("department", "year", "section", "student_type", "hostel_block_id", "room_number", "dietary_preference", "is_food_enrolled", "phone"):
        val = getattr(payload, field)
        if val is not None:
            setattr(sp, field, val.strip().upper() if field in ("department", "section") and isinstance(val, str) else val)

    if payload.required_meal_sessions is not None:
        sessions_clean = [s for s in payload.required_meal_sessions if s in VALID_MEAL_SESSIONS] or ["lunch"]
        sp.required_meal_sessions = json.dumps(sessions_clean)

    # Changing student_type cleanly without creating duplicate records
    if sp.student_type == "day_scholar":
        sp.hostel_block_id = None
        sp.room_number = None
    elif sp.student_type == "hostel":
        if not sp.hostel_block_id or not sp.room_number:
            raise HTTPException(status_code=400, detail="Hostel block and room number are required for hostel students")
        sp.is_food_enrolled = True
        sp.required_meal_sessions = json.dumps(["breakfast", "lunch", "snacks", "dinner"])

    log_audit(db, admin.id, "ADMIN_UPDATE_STUDENT", "student_profile", sp.register_number)
    db.commit()
    db.refresh(sp)
    return _serialize_student(sp)


@router.post("/{student_id}/approve-link")
def approve_account_link(student_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    sp = db.query(StudentProfile).filter(StudentProfile.id == student_id).first()
    if not sp:
        raise HTTPException(status_code=404, detail="Student not found")
    if not sp.user_id:
        raise HTTPException(status_code=400, detail="No registered user account is linked to this student yet")
    sp.account_link_status = "verified"
    notify_user(
        db,
        sp.user_id,
        title="Campus Account Verified",
        message=f"Administrator approved linking your account to register number {sp.register_number}.",
        notification_type="security",
        link_url="/student/home",
    )
    log_audit(db, admin.id, "APPROVE_STUDENT_LINK", "student_profile", sp.register_number)
    db.commit()
    return _serialize_student(sp)


@router.get("/template")
def download_student_template(
    student_type: str = Query(default="hostel", pattern="^(hostel|day_scholar)$"),
    file_format: str = Query(default="csv", pattern="^(csv|xlsx)$"),
    admin: User = Depends(require_admin),
):
    if student_type == "hostel":
        headers = HOSTEL_TEMPLATE_HEADERS
        sample_rows = [
            ["25CSE001", "Ananya S", "ananya.25cse001@srishakthi.ac.in", "CSE", 1, "A", "BLK-B", "105", "Vegetarian"],
            ["25ECE014", "Karthik R", "karthik.25ece014@srishakthi.ac.in", "ECE", 2, "B", "BLK-A", "204", "Non-Vegetarian"],
        ]
        fname = f"foodbite_hostel_students_template.{file_format}"
    else:
        headers = DAY_SCHOLAR_TEMPLATE_HEADERS
        sample_rows = [
            ["25CSD001", "Divya K", "divya.25csd001@srishakthi.ac.in", "CSE", 1, "A", "Vegetarian", "Lunch"],
            ["25ITD009", "Prakash V", "prakash.25itd009@srishakthi.ac.in", "IT", 3, "B", "Non-Vegetarian", "Breakfast,Lunch,Snacks"],
        ]
        fname = f"foodbite_day_scholars_template.{file_format}"

    if file_format == "xlsx":
        data = _build_xlsx_bytes(headers, sample_rows)
        return Response(
            content=data,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f"attachment; filename={fname}"},
        )

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    writer.writerows(sample_rows)
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={fname}"},
    )


@router.get("/export")
def export_students(
    student_type: str = Query(default="hostel", pattern="^(hostel|day_scholar)$"),
    file_format: str = Query(default="csv", pattern="^(csv|xlsx)$"),
    department: Optional[str] = None,
    year: Optional[int] = None,
    section: Optional[str] = None,
    hostel_block_id: Optional[int] = None,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    q = db.query(StudentProfile).filter(
        StudentProfile.is_archived == False,
        StudentProfile.student_type == student_type,
    )
    if student_type == "day_scholar":
        q = q.filter(StudentProfile.is_food_enrolled == True)
    if department:
        q = q.filter(StudentProfile.department == department)
    if year:
        q = q.filter(StudentProfile.year == year)
    if section:
        q = q.filter(StudentProfile.section == section.upper())
    if hostel_block_id and student_type == "hostel":
        q = q.filter(StudentProfile.hostel_block_id == hostel_block_id)

    rows_db = q.order_by(StudentProfile.register_number.asc()).all()
    if student_type == "hostel":
        headers = HOSTEL_TEMPLATE_HEADERS
        data_rows = [
            [
                s.register_number,
                s.full_name,
                s.official_email,
                s.department,
                s.year,
                s.section,
                s.hostel_block.code if s.hostel_block else "",
                s.room_number or "",
                "Vegetarian" if s.dietary_preference == "veg" else "Non-Vegetarian",
            ]
            for s in rows_db
        ]
    else:
        headers = DAY_SCHOLAR_TEMPLATE_HEADERS
        data_rows = [
            [
                s.register_number,
                s.full_name,
                s.official_email,
                s.department,
                s.year,
                s.section,
                "Vegetarian" if s.dietary_preference == "veg" else "Non-Vegetarian",
                ",".join(x.title() for x in _parse_sessions_list(s.required_meal_sessions)),
            ]
            for s in rows_db
        ]

    fname = f"foodbite_{student_type}_students.{file_format}"
    if file_format == "xlsx":
        return Response(
            content=_build_xlsx_bytes(headers, data_rows),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f"attachment; filename={fname}"},
        )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    writer.writerows(data_rows)
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={fname}"},
    )


def _validate_import_row(
    idx: int,
    raw: dict,
    student_type: str,
    blocks_lookup: dict[str, HostelBlock],
    seen_regs: set[str],
    seen_emails: set[str],
    existing_by_reg: dict[str, StudentProfile],
    existing_by_email: dict[str, StudentProfile],
) -> dict:
    errors: list[str] = []
    reg = (raw.get("register_number") or "").upper().strip()
    name = (raw.get("full_name") or "").strip()
    email_raw = (raw.get("email") or "").strip()
    dept = (raw.get("department") or "").strip().upper()
    year_raw = (raw.get("year") or "").strip()
    section = (raw.get("section") or "A").strip().upper() or "A"
    pref_raw = (raw.get("food_preference") or "").strip()

    if not reg:
        errors.append("Missing register_number")
    if not name:
        errors.append("Missing full_name")
    if not dept:
        errors.append("Missing department")

    clean_email = ""
    try:
        clean_email = normalize_and_validate_student_email(email_raw)
    except ValueError as exc:
        errors.append(str(exc))

    try:
        yr = int(year_raw)
        if not 1 <= yr <= 5:
            errors.append("Year must be between 1 and 5")
    except ValueError:
        yr = 0
        errors.append("Invalid academic year")

    try:
        pref = normalize_food_preference(pref_raw)
    except ValueError as exc:
        pref = "veg"
        errors.append(str(exc))

    block_id = None
    block_label = ""
    room_number = None
    meal_sessions = ["breakfast", "lunch", "snacks", "dinner"]

    if student_type == "hostel":
        hb_raw = (raw.get("hostel_block") or raw.get("hostel_block_code") or "").strip()
        room_number = (raw.get("room_number") or "").strip()
        if not hb_raw:
            errors.append("Missing hostel_block")
        else:
            matched_block = blocks_lookup.get(hb_raw.upper())
            if not matched_block:
                errors.append(f"Unknown hostel_block '{hb_raw}'")
            else:
                block_id = matched_block.id
                block_label = matched_block.code
        if not room_number:
            errors.append("Missing room_number")
    else:
        ms_raw = (raw.get("meal_sessions") or "Lunch").strip()
        parsed_ms = _parse_sessions_list(ms_raw)
        meal_sessions = parsed_ms

    # File-level duplicate check
    if reg and reg in seen_regs:
        errors.append(f"Duplicate register_number '{reg}' inside file")
    if clean_email and clean_email in seen_emails:
        errors.append(f"Duplicate email '{clean_email}' inside file")
    if reg:
        seen_regs.add(reg)
    if clean_email:
        seen_emails.add(clean_email)

    existing_match = existing_by_reg.get(reg) or (existing_by_email.get(clean_email) if clean_email else None)
    is_duplicate = existing_match is not None

    # Detect cross-conflict where register_number and email belong to two different existing records
    if reg in existing_by_reg and clean_email in existing_by_email:
        if existing_by_reg[reg].id != existing_by_email[clean_email].id:
            errors.append("Register number and email conflict with two different existing student records")

    return {
        "row_number": idx,
        "valid": len(errors) == 0,
        "is_duplicate": is_duplicate,
        "existing_student_id": existing_match.id if existing_match else None,
        "errors": errors,
        "data": {
            "register_number": reg,
            "full_name": name,
            "email": clean_email or email_raw,
            "department": dept,
            "year": yr,
            "section": section,
            "student_type": student_type,
            "hostel_block_id": block_id,
            "hostel_block": block_label,
            "room_number": room_number,
            "dietary_preference": pref,
            "food_preference": "Vegetarian" if pref == "veg" else "Non-Vegetarian",
            "meal_sessions": meal_sessions,
        },
    }


@router.post("/import/preview")
async def preview_student_import(
    student_type: str = Query(..., pattern="^(hostel|day_scholar)$"),
    file: UploadFile = File(...),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing file")
    content = await file.read()
    headers, raw_rows = _read_spreadsheet_rows(file.filename, content)

    required_cols = (
        {"register_number", "full_name", "email", "department", "year", "hostel_block", "room_number", "food_preference"}
        if student_type == "hostel"
        else {"register_number", "full_name", "email", "department", "year", "food_preference"}
    )
    missing_headers = sorted(required_cols - set(headers))
    if missing_headers:
        raise HTTPException(
            status_code=400,
            detail=f"Missing required column header(s): {', '.join(missing_headers)}",
        )

    blocks = db.query(HostelBlock).all()
    blocks_lookup: dict[str, HostelBlock] = {}
    for b in blocks:
        blocks_lookup[b.code.upper()] = b
        blocks_lookup[b.name.upper()] = b

    all_students = db.query(StudentProfile).all()
    existing_by_reg = {s.register_number.upper(): s for s in all_students}
    existing_by_email = {s.official_email.lower(): s for s in all_students}

    seen_regs: set[str] = set()
    seen_emails: set[str] = set()
    preview_rows = [
        _validate_import_row(
            idx, r, student_type, blocks_lookup, seen_regs, seen_emails, existing_by_reg, existing_by_email
        )
        for idx, r in enumerate(raw_rows, start=2)
    ]

    valid_count = sum(1 for r in preview_rows if r["valid"])
    invalid_count = len(preview_rows) - valid_count
    duplicate_count = sum(1 for r in preview_rows if r["valid"] and r["is_duplicate"])

    return {
        "student_type": student_type,
        "total_rows": len(preview_rows),
        "valid_count": valid_count,
        "invalid_count": invalid_count,
        "duplicate_count": duplicate_count,
        "rows": preview_rows,
    }


@router.post("/import/confirm")
def confirm_student_import(
    payload: dict = Body(...),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = payload.get("rows", [])
    conflict_mode = payload.get("conflict_mode", "skip")  # skip | update
    if conflict_mode not in ("skip", "update"):
        raise HTTPException(status_code=400, detail="conflict_mode must be 'skip' or 'update'")

    created = 0
    updated = 0
    skipped = 0

    try:
        for entry in rows:
            if not entry.get("valid"):
                skipped += 1
                continue
            d = entry["data"]
            reg = d["register_number"].upper().strip()
            email = d["email"].lower().strip()
            existing = db.query(StudentProfile).filter(
                (StudentProfile.register_number == reg) | (StudentProfile.official_email == email)
            ).first()

            if existing:
                if conflict_mode == "skip":
                    skipped += 1
                    continue
                existing.full_name = d["full_name"]
                existing.official_email = email
                existing.department = d["department"]
                existing.year = d["year"]
                existing.section = d["section"]
                existing.student_type = d["student_type"]
                existing.hostel_block_id = d["hostel_block_id"] if d["student_type"] == "hostel" else None
                existing.room_number = d["room_number"] if d["student_type"] == "hostel" else None
                existing.dietary_preference = d["dietary_preference"]
                existing.is_food_enrolled = True
                existing.required_meal_sessions = json.dumps(d["meal_sessions"])
                existing.is_archived = False
                existing.is_active = True
                if existing.user:
                    existing.user.full_name = d["full_name"]
                    existing.user.email = email
                updated += 1
            else:
                db.add(
                    StudentProfile(
                        user_id=None,
                        full_name=d["full_name"],
                        official_email=email,
                        register_number=reg,
                        department=d["department"],
                        year=d["year"],
                        section=d["section"],
                        student_type=d["student_type"],
                        hostel_block_id=d["hostel_block_id"] if d["student_type"] == "hostel" else None,
                        room_number=d["room_number"] if d["student_type"] == "hostel" else None,
                        dietary_preference=d["dietary_preference"],
                        is_food_enrolled=True,
                        required_meal_sessions=json.dumps(d["meal_sessions"]),
                        account_link_status="unlinked",
                        is_active=True,
                        is_archived=False,
                        is_demo=False,
                    )
                )
                created += 1

        log_audit(
            db,
            admin.id,
            "BULK_IMPORT_STUDENTS",
            "student_profile",
            None,
            f"Mode={conflict_mode}, created={created}, updated={updated}, skipped={skipped}",
        )
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Import transaction failed: {exc}")

    return {"created_count": created, "updated_count": updated, "skipped_count": skipped}

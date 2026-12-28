import csv
import io
import json
from datetime import date, timedelta
from typing import Optional

import openpyxl
from fastapi import APIRouter, Body, Depends, File, HTTPException, Query, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, require_admin
from app.core.validators import normalize_attendance_value, parse_flexible_date
from app.models.attendance import CalendarEvent, HostelAttendance
from app.models.user import StudentProfile, User
from app.schemas.attendance import BulkAttendanceMark, CalendarEventCreate
from app.services.audit_service import log_audit
from app.services.demand_service import recalculate_date_all_sessions

router = APIRouter(prefix="/attendance", tags=["Attendance Management"])


def _build_xlsx(headers: list[str], rows: list[list]) -> bytes:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(headers)
    for r in rows:
        ws.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _parse_sessions(raw: str | None) -> list[str]:
    if not raw:
        return ["lunch"]
    try:
        val = json.loads(raw)
        if isinstance(val, list):
            return val
    except ValueError:
        pass
    return [s.strip() for s in str(raw).split(",") if s.strip()] or ["lunch"]


def _get_filtered_students(
    db: Session,
    student_type: str,
    department: Optional[str],
    year: Optional[int],
    section: Optional[str],
    hostel_block_id: Optional[int],
    search: Optional[str],
) -> list[StudentProfile]:
    q = db.query(StudentProfile).filter(
        StudentProfile.is_archived == False,
        StudentProfile.is_active == True,
        StudentProfile.student_type == student_type,
        StudentProfile.is_food_enrolled == True,
    )
    if department:
        q = q.filter(StudentProfile.department == department)
    if year:
        q = q.filter(StudentProfile.year == year)
    if section:
        q = q.filter(StudentProfile.section == section.upper())
    if hostel_block_id and student_type == "hostel":
        q = q.filter(StudentProfile.hostel_block_id == hostel_block_id)
    if search:
        pat = f"%{search.strip()}%"
        q = q.filter(
            StudentProfile.full_name.ilike(pat) | StudentProfile.register_number.ilike(pat)
        )
    return q.order_by(StudentProfile.register_number.asc()).all()


@router.get("")
def get_daily_attendance(
    attendance_date: date = Query(default_factory=date.today),
    student_type: str = Query(default="hostel", pattern="^(hostel|day_scholar)$"),
    department: Optional[str] = None,
    year: Optional[int] = None,
    section: Optional[str] = None,
    hostel_block_id: Optional[int] = None,
    search: Optional[str] = None,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    students = _get_filtered_students(
        db, student_type, department, year, section, hostel_block_id, search
    )
    stu_ids = [s.id for s in students]
    att_rows = (
        db.query(HostelAttendance)
        .filter(
            HostelAttendance.attendance_date == attendance_date,
            HostelAttendance.student_id.in_(stu_ids) if stu_ids else False,
        )
        .all()
    )
    att_map = {a.student_id: a for a in att_rows}

    records = []
    counts = {"present": 0, "absent": 0, "not_marked": 0}
    for idx, stu in enumerate(students, start=1):
        att = att_map.get(stu.id)
        eff_status = att.status if (att and att.status in ("present", "absent")) else "not_marked"
        counts[eff_status] += 1
        records.append({
            "serial_no": idx,
            "student_id": stu.id,
            "full_name": stu.full_name or (stu.user.full_name if stu.user else ""),
            "register_number": stu.register_number,
            "department": stu.department,
            "year": stu.year,
            "section": stu.section,
            "student_type": stu.student_type,
            "hostel_block_name": stu.hostel_block.name if stu.hostel_block else None,
            "room_number": stu.room_number,
            "dietary_preference": stu.dietary_preference,
            "food_preference": "Vegetarian" if stu.dietary_preference == "veg" else "Non-Vegetarian",
            "required_meal_sessions": _parse_sessions(stu.required_meal_sessions),
            "attendance_date": attendance_date,
            "status": eff_status,
            "notes": att.notes if att else None,
        })

    not_marked = counts["not_marked"]
    warning = (
        f"Attendance incomplete: {not_marked} student(s) in this group have not yet been marked for {attendance_date}. "
        "Unmarked students are NOT counted as absent or present."
        if not_marked > 0
        else None
    )

    return {
        "attendance_date": attendance_date,
        "student_type": student_type,
        "total_students": len(students),
        "summary": counts,
        "unmarked_warning": warning,
        "records": records,
    }


@router.post("/mark")
def mark_bulk_attendance(
    payload: BulkAttendanceMark,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    updated = 0
    for rec in payload.records:
        existing = (
            db.query(HostelAttendance)
            .filter(
                HostelAttendance.student_id == rec.student_id,
                HostelAttendance.attendance_date == payload.attendance_date,
            )
            .first()
        )
        if existing:
            existing.status = rec.status
            existing.notes = rec.notes
            existing.marked_by = admin.id
        else:
            db.add(
                HostelAttendance(
                    student_id=rec.student_id,
                    attendance_date=payload.attendance_date,
                    status=rec.status,
                    notes=rec.notes,
                    marked_by=admin.id,
                )
            )
        updated += 1

    db.flush()
    recalculate_date_all_sessions(db, payload.attendance_date)
    log_audit(
        db,
        admin.id,
        "MARK_ATTENDANCE",
        "hostel_attendance",
        str(payload.attendance_date),
        f"Saved {updated} attendance records and recalculated demand",
    )
    db.commit()
    return {"message": f"Saved {updated} attendance record(s) and refreshed demand estimates", "attendance_date": payload.attendance_date}


@router.get("/history")
def attendance_history(
    days: int = Query(default=7, ge=1, le=60),
    student_type: str = Query(default="hostel", pattern="^(hostel|day_scholar)$"),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    today = date.today()
    students = db.query(StudentProfile).filter(
        StudentProfile.is_archived == False,
        StudentProfile.is_active == True,
        StudentProfile.student_type == student_type,
        StudentProfile.is_food_enrolled == True,
    ).all()
    stu_ids = [s.id for s in students]
    total_cnt = len(stu_ids)

    history = []
    for i in range(days - 1, -1, -1):
        d = today - timedelta(days=i)
        rows = (
            db.query(HostelAttendance)
            .filter(
                HostelAttendance.attendance_date == d,
                HostelAttendance.student_id.in_(stu_ids) if stu_ids else False,
            )
            .all()
        )
        present = sum(1 for r in rows if r.status == "present")
        absent = sum(1 for r in rows if r.status == "absent")
        history.append({
            "date": d.isoformat(),
            "present": present,
            "absent": absent,
            "not_marked": max(0, total_cnt - (present + absent)),
        })
    return history


@router.get("/template")
def download_attendance_template(
    attendance_date: date = Query(default_factory=date.today),
    student_type: str = Query(default="hostel", pattern="^(hostel|day_scholar)$"),
    file_format: str = Query(default="csv", pattern="^(csv|xlsx)$"),
    department: Optional[str] = None,
    year: Optional[int] = None,
    section: Optional[str] = None,
    hostel_block_id: Optional[int] = None,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Download a prefilled attendance template for the selected student group."""
    students = _get_filtered_students(db, student_type, department, year, section, hostel_block_id, None)
    date_str = attendance_date.strftime("%d-%m-%Y")
    headers = ["register_number", "full_name", "date", "attendance"]
    rows = [[s.register_number, s.full_name, date_str, ""] for s in students]
    if not rows:
        rows = [["25CSE001", "Sample Student", date_str, "Present"]]

    fname = f"foodbite_attendance_{student_type}_{attendance_date.isoformat()}.{file_format}"
    if file_format == "xlsx":
        return Response(
            content=_build_xlsx(headers, rows),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f"attachment; filename={fname}"},
        )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    writer.writerows(rows)
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={fname}"},
    )


@router.get("/export")
def export_attendance(
    attendance_date: date = Query(default_factory=date.today),
    student_type: str = Query(default="hostel", pattern="^(hostel|day_scholar)$"),
    file_format: str = Query(default="csv", pattern="^(csv|xlsx)$"),
    department: Optional[str] = None,
    year: Optional[int] = None,
    section: Optional[str] = None,
    hostel_block_id: Optional[int] = None,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    students = _get_filtered_students(db, student_type, department, year, section, hostel_block_id, None)
    stu_ids = [s.id for s in students]
    att_rows = (
        db.query(HostelAttendance)
        .filter(
            HostelAttendance.attendance_date == attendance_date,
            HostelAttendance.student_id.in_(stu_ids) if stu_ids else False,
        )
        .all()
    )
    att_map = {a.student_id: a.status for a in att_rows}
    headers = ["register_number", "full_name", "department", "year", "food_preference", "date", "attendance"]
    date_str = attendance_date.strftime("%d-%m-%Y")
    rows = [
        [
            s.register_number,
            s.full_name,
            s.department,
            s.year,
            "Vegetarian" if s.dietary_preference == "veg" else "Non-Vegetarian",
            date_str,
            att_map.get(s.id, "Not Marked").replace("_", " ").title(),
        ]
        for s in students
    ]
    fname = f"foodbite_attendance_export_{student_type}_{attendance_date.isoformat()}.{file_format}"
    if file_format == "xlsx":
        return Response(
            content=_build_xlsx(headers, rows),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f"attachment; filename={fname}"},
        )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    writer.writerows(rows)
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={fname}"},
    )


def _read_attendance_file(filename: str, content: bytes) -> tuple[list[str], list[dict]]:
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
            rows.append({
                headers[i]: (str(row[i]).strip() if i < len(row) and row[i] is not None else "")
                for i in range(len(headers))
                if headers[i]
            })
        return headers, rows
    raise HTTPException(status_code=400, detail="Unsupported format. Upload .csv or .xlsx")


@router.post("/import/preview")
async def preview_attendance_import(
    student_type: str = Query(..., pattern="^(hostel|day_scholar)$"),
    file: UploadFile = File(...),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing file")
    content = await file.read()
    headers, raw_rows = _read_attendance_file(file.filename, content)

    missing = sorted({"register_number", "date", "attendance"} - set(headers))
    if missing:
        raise HTTPException(status_code=400, detail=f"Missing required column header(s): {', '.join(missing)}")

    all_students = db.query(StudentProfile).filter(StudentProfile.is_archived == False).all()
    by_reg = {s.register_number.upper(): s for s in all_students}

    seen_pairs: set[tuple[str, str]] = set()
    preview_rows = []
    counts = {"added": 0, "updated": 0, "skipped": 0, "rejected": 0}

    for idx, r in enumerate(raw_rows, start=2):
        errors: list[str] = []
        reg = (r.get("register_number") or "").upper().strip()
        date_raw = (r.get("date") or "").strip()
        att_raw = (r.get("attendance") or "").strip()

        if not reg:
            errors.append("Missing register_number")
        if not date_raw:
            errors.append("Missing date")
        if not att_raw:
            errors.append("Missing attendance value")

        stu = by_reg.get(reg)
        if reg and not stu:
            errors.append(f"Unknown register number '{reg}'")
        elif stu:
            if stu.student_type != student_type:
                errors.append(
                    f"Incorrect group membership: {reg} is '{stu.student_type}', expected '{student_type}'"
                )
            elif student_type == "day_scholar" and not stu.is_food_enrolled:
                errors.append(f"{reg} is not enrolled in Day Scholar food list")

        parsed_d = None
        if date_raw:
            try:
                parsed_d = parse_flexible_date(date_raw)
            except ValueError as exc:
                errors.append(str(exc))

        norm_att = None
        if att_raw:
            try:
                norm_att = normalize_attendance_value(att_raw)
            except ValueError as exc:
                errors.append(str(exc))

        if reg and parsed_d:
            pair = (reg, parsed_d.isoformat())
            if pair in seen_pairs:
                errors.append(f"Duplicate attendance entry in file for {reg} on {parsed_d}")
            seen_pairs.add(pair)

        existing_att = None
        if stu and parsed_d:
            existing_att = (
                db.query(HostelAttendance)
                .filter(HostelAttendance.student_id == stu.id, HostelAttendance.attendance_date == parsed_d)
                .first()
            )
            if existing_att and existing_att.status not in ("present", "absent"):
                existing_att = None

        valid = len(errors) == 0
        action = "rejected"
        if valid:
            if existing_att:
                action = "update"
                counts["updated"] += 1
            else:
                action = "add"
                counts["added"] += 1
        else:
            counts["rejected"] += 1

        preview_rows.append({
            "row_number": idx,
            "valid": valid,
            "action": action,
            "errors": errors,
            "data": {
                "student_id": stu.id if stu else None,
                "register_number": reg,
                "full_name": stu.full_name if stu else (r.get("full_name") or ""),
                "date": parsed_d.isoformat() if parsed_d else date_raw,
                "status": norm_att or att_raw,
                "existing_status": existing_att.status if existing_att else None,
            },
        })

    return {
        "student_type": student_type,
        "total_rows": len(preview_rows),
        "summary": counts,
        "rows": preview_rows,
    }


@router.post("/import/confirm")
def confirm_attendance_import(
    payload: dict = Body(...),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = payload.get("rows", [])
    overwrite_existing = bool(payload.get("overwrite_existing", False))
    added = 0
    updated = 0
    skipped = 0
    affected_dates: set[date] = set()

    try:
        for entry in rows:
            if not entry.get("valid"):
                skipped += 1
                continue
            d = entry["data"]
            stu_id = d["student_id"]
            att_d = date.fromisoformat(d["date"])
            status_val = d["status"]

            existing = (
                db.query(HostelAttendance)
                .filter(HostelAttendance.student_id == stu_id, HostelAttendance.attendance_date == att_d)
                .first()
            )
            if existing and existing.status in ("present", "absent"):
                if not overwrite_existing:
                    skipped += 1
                    continue
                existing.status = status_val
                existing.marked_by = admin.id
                updated += 1
            elif existing:
                existing.status = status_val
                existing.marked_by = admin.id
                added += 1
            else:
                db.add(
                    HostelAttendance(
                        student_id=stu_id,
                        attendance_date=att_d,
                        status=status_val,
                        marked_by=admin.id,
                    )
                )
                added += 1
            affected_dates.add(att_d)

        db.flush()
        for ad in affected_dates:
            recalculate_date_all_sessions(db, ad)

        log_audit(
            db,
            admin.id,
            "BULK_IMPORT_ATTENDANCE",
            "hostel_attendance",
            None,
            f"Added={added}, updated={updated}, skipped={skipped}",
        )
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Attendance import failed: {exc}")

    return {"added_count": added, "updated_count": updated, "skipped_count": skipped}


@router.get("/events")
def list_calendar_events(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(CalendarEvent).order_by(CalendarEvent.event_date.asc()).all()


@router.post("/events", status_code=status.HTTP_201_CREATED)
def create_calendar_event(
    payload: CalendarEventCreate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ev = CalendarEvent(**payload.model_dump())
    db.add(ev)
    db.flush()
    recalculate_date_all_sessions(db, payload.event_date)
    log_audit(db, admin.id, "CREATE_CALENDAR_EVENT", "calendar_event", ev.id, ev.title)
    db.commit()
    db.refresh(ev)
    return ev


@router.delete("/events/{event_id}")
def delete_calendar_event(
    event_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ev = db.query(CalendarEvent).filter(CalendarEvent.id == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    edate = ev.event_date
    db.delete(ev)
    db.flush()
    recalculate_date_all_sessions(db, edate)
    db.commit()
    return {"message": "Calendar event removed"}

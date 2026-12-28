import json
from datetime import timedelta
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.deps import get_current_user, require_student
from app.core.security import create_access_token, hash_password, verify_password
from app.core.validators import normalize_and_validate_student_email
from app.models.user import HostelBlock, StudentProfile, User
from app.schemas.auth import (
    LoginRequest,
    ProfileUpdateRequest,
    StudentProfileOut,
    StudentRegisterRequest,
    TokenResponse,
    UserOut,
)
from app.services.audit_service import log_audit, notify_admins

router = APIRouter(prefix="/auth", tags=["Authentication"])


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


def _serialize_user(user: User) -> UserOut:
    sp_out = None
    if user.student_profile:
        sp = user.student_profile
        sp_out = StudentProfileOut(
            id=sp.id,
            register_number=sp.register_number,
            official_email=sp.official_email,
            department=sp.department,
            year=sp.year,
            section=sp.section,
            student_type=sp.student_type,
            hostel_block_id=sp.hostel_block_id,
            hostel_block_name=sp.hostel_block.name if sp.hostel_block else None,
            room_number=sp.room_number,
            dietary_preference=sp.dietary_preference,
            is_food_enrolled=sp.is_food_enrolled,
            required_meal_sessions=_parse_sessions(sp.required_meal_sessions),
            account_link_status=sp.account_link_status,
            phone=sp.phone,
        )
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        is_active=user.is_active,
        is_demo=user.is_demo,
        student_profile=sp_out,
    )


@router.get("/blocks")
def list_public_hostel_blocks(db: Session = Depends(get_db)):
    blocks = db.query(HostelBlock).order_by(HostelBlock.name).all()
    return [{"id": b.id, "name": b.name, "code": b.code} for b in blocks]


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    clean_email = str(payload.email).strip().lower()

    # Enforce @srishakthi.ac.in strictly for student portal login (never for admin)
    if payload.portal == "student":
        try:
            clean_email = normalize_and_validate_student_email(clean_email)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    user = db.query(User).filter(User.email == clean_email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated. Contact administrator.",
        )
    if user.role != payload.portal:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"This account belongs to the {user.role.title()} portal. Please switch login tab.",
        )

    expire_mins = (
        settings.ACCESS_TOKEN_EXPIRE_MINUTES * 7
        if payload.remember_me
        else settings.ACCESS_TOKEN_EXPIRE_MINUTES
    )
    token = create_access_token(
        subject=user.id,
        role=user.role,
        expires_delta=timedelta(minutes=expire_mins),
        extra={"email": user.email},
    )
    log_audit(db, user.id, "USER_LOGIN", "user", user.id, f"Portal: {payload.portal}")
    db.commit()

    return TokenResponse(access_token=token, user=_serialize_user(user))


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register_student(payload: StudentRegisterRequest, db: Session = Depends(get_db)):
    if payload.password != payload.confirm_password:
        raise HTTPException(status_code=400, detail="Passwords do not match")

    try:
        clean_email = normalize_and_validate_student_email(str(payload.email))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    clean_reg = payload.register_number.upper().strip()

    if db.query(User).filter(User.email == clean_email).first():
        raise HTTPException(status_code=409, detail="Email address is already registered")

    existing_by_reg = db.query(StudentProfile).filter(StudentProfile.register_number == clean_reg).first()
    existing_by_email = db.query(StudentProfile).filter(StudentProfile.official_email == clean_email).first()

    # Prevent claiming another student's record using only a register number or mismatched email
    if existing_by_reg:
        if existing_by_reg.user_id is not None:
            raise HTTPException(status_code=409, detail="Register number is already registered")
        if existing_by_reg.official_email != clean_email:
            raise HTTPException(
                status_code=403,
                detail="This register number is associated with a different official college email. Contact administrator to link your account.",
            )

    if existing_by_email and existing_by_email.register_number != clean_reg:
        raise HTTPException(
            status_code=403,
            detail="This official college email is associated with a different register number. Contact administrator.",
        )

    if payload.student_type == "hostel" and not existing_by_reg:
        if not payload.hostel_block_id or not payload.room_number:
            raise HTTPException(
                status_code=400,
                detail="Hostel block and room number are required for hostel students",
            )
        block = db.query(HostelBlock).filter(HostelBlock.id == payload.hostel_block_id).first()
        if not block:
            raise HTTPException(status_code=404, detail="Selected hostel block not found")

    user = User(
        email=clean_email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        role="student",  # Public registration is strictly student-only
        is_active=True,
        is_demo=False,
    )
    db.add(user)
    db.flush()

    if existing_by_reg:
        # Secure linking: official email matched pre-imported student record -> require admin approval before full access
        existing_by_reg.user_id = user.id
        existing_by_reg.account_link_status = "pending_admin_approval"
        existing_by_reg.phone = payload.phone.strip() if payload.phone else existing_by_reg.phone
        notify_admins(
            db,
            title="Student Account Link Approval Required",
            message=f"{user.full_name} ({clean_reg} / {clean_email}) registered and requested link to existing campus record.",
            notification_type="security",
            link_url="/admin/students",
        )
        log_audit(db, user.id, "STUDENT_LINK_REQUEST", "student_profile", clean_reg)
    else:
        profile = StudentProfile(
            user_id=user.id,
            full_name=payload.full_name.strip(),
            official_email=clean_email,
            register_number=clean_reg,
            department=payload.department.strip(),
            year=payload.year,
            section=payload.section.strip().upper(),
            student_type=payload.student_type,
            hostel_block_id=payload.hostel_block_id if payload.student_type == "hostel" else None,
            room_number=payload.room_number.strip() if (payload.student_type == "hostel" and payload.room_number) else None,
            dietary_preference=payload.dietary_preference,
            is_food_enrolled=(payload.student_type == "hostel"),
            required_meal_sessions='["breakfast","lunch","snacks","dinner"]' if payload.student_type == "hostel" else '["lunch"]',
            account_link_status="verified",
            phone=payload.phone.strip() if payload.phone else None,
            is_active=True,
            is_archived=False,
            is_demo=False,
        )
        db.add(profile)
        log_audit(db, user.id, "STUDENT_REGISTER", "student_profile", clean_reg)

    db.commit()
    db.refresh(user)

    token = create_access_token(subject=user.id, role="student", extra={"email": user.email})
    return TokenResponse(access_token=token, user=_serialize_user(user))


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return _serialize_user(current_user)


@router.put("/profile", response_model=UserOut)
def update_my_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    sp = current_user.student_profile
    if payload.email is not None:
        try:
            clean_email = normalize_and_validate_student_email(str(payload.email))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        existing_u = db.query(User).filter(User.email == clean_email, User.id != current_user.id).first()
        existing_sp = (
            db.query(StudentProfile)
            .filter(StudentProfile.official_email == clean_email, StudentProfile.id != (sp.id if sp else -1))
            .first()
        )
        if existing_u or existing_sp:
            raise HTTPException(status_code=409, detail="Email address is already in use")
        current_user.email = clean_email
        if sp:
            sp.official_email = clean_email

    if payload.full_name is not None:
        clean_name = payload.full_name.strip()
        current_user.full_name = clean_name
        if sp:
            sp.full_name = clean_name

    if sp:
        if payload.department is not None:
            sp.department = payload.department.strip()
        if payload.year is not None:
            sp.year = payload.year
        if payload.section is not None:
            sp.section = payload.section.strip().upper()
        if payload.dietary_preference is not None:
            sp.dietary_preference = payload.dietary_preference
        if payload.phone is not None:
            sp.phone = payload.phone.strip()
        if payload.room_number is not None and sp.student_type == "hostel":
            sp.room_number = payload.room_number.strip()
    db.commit()
    db.refresh(current_user)
    return _serialize_user(current_user)

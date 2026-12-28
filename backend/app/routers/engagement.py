from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, require_admin, require_student
from app.models.engagement import Announcement, Feedback, MenuPoll, Notification, PollOption, Vote
from app.models.user import User
from app.schemas.operations import (
    AnnouncementCreateRequest,
    ComplaintResponseRequest,
    FeedbackCreateRequest,
    PollCreateRequest,
    VoteRequest,
)
from app.services.audit_service import log_audit, notify_user, notify_users_bulk

router = APIRouter(prefix="/engagement", tags=["Feedback, Voting & Notifications"])


# --- FEEDBACK & COMPLAINTS ---
@router.get("/feedback")
def list_feedback(
    food_item_id: Optional[int] = None,
    complaints_only: bool = False,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Feedback)
    if current_user.role == "student":
        if not current_user.student_profile:
            return {"items": [], "stats": {"total": 0, "avg_overall": 0, "open_complaints": 0}}
        q = q.filter(Feedback.student_id == current_user.student_profile.id)
    if food_item_id:
        q = q.filter(Feedback.food_item_id == food_item_id)
    if complaints_only:
        q = q.filter(Feedback.is_complaint == True)

    rows = q.order_by(Feedback.created_at.desc()).all()
    items = [
        {
            "id": f.id,
            "student_id": f.student_id,
            "student_name": (f.student.full_name or (f.student.user.full_name if f.student.user else "Student")) if f.student else "Student",
            "register_number": f.student.register_number if f.student else "",
            "food_item_id": f.food_item_id,
            "food_name": f.food_item.name if f.food_item else "General Dining",
            "order_id": f.order_id,
            "quality_rating": f.quality_rating,
            "taste_rating": f.taste_rating,
            "hygiene_rating": f.hygiene_rating,
            "service_rating": f.service_rating,
            "overall_rating": f.overall_rating,
            "comments": f.comments,
            "is_complaint": f.is_complaint,
            "complaint_status": f.complaint_status,
            "admin_response": f.admin_response,
            "responded_at": f.responded_at,
            "created_at": f.created_at,
        }
        for f in rows
    ]

    total = len(rows)
    avg_overall = round(sum(f.overall_rating for f in rows) / total, 2) if total else 0.0
    avg_quality = round(sum(f.quality_rating for f in rows) / total, 2) if total else 0.0
    avg_taste = round(sum(f.taste_rating for f in rows) / total, 2) if total else 0.0
    avg_hygiene = round(sum(f.hygiene_rating for f in rows) / total, 2) if total else 0.0
    avg_service = round(sum(f.service_rating for f in rows) / total, 2) if total else 0.0
    open_complaints = sum(1 for f in rows if f.is_complaint and f.complaint_status != "resolved")

    return {
        "items": items,
        "stats": {
            "total": total,
            "avg_overall": avg_overall,
            "avg_quality": avg_quality,
            "avg_taste": avg_taste,
            "avg_hygiene": avg_hygiene,
            "avg_service": avg_service,
            "open_complaints": open_complaints,
        },
    }


@router.post("/feedback", status_code=status.HTTP_201_CREATED)
def submit_feedback(
    payload: FeedbackCreateRequest,
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    sp = current_user.student_profile
    if not sp:
        raise HTTPException(status_code=400, detail="Student profile missing")

    overall = round(
        (payload.quality_rating + payload.taste_rating + payload.hygiene_rating + payload.service_rating) / 4.0,
        2,
    )
    fb = Feedback(
        student_id=sp.id,
        food_item_id=payload.food_item_id,
        order_id=payload.order_id,
        quality_rating=payload.quality_rating,
        taste_rating=payload.taste_rating,
        hygiene_rating=payload.hygiene_rating,
        service_rating=payload.service_rating,
        overall_rating=overall,
        comments=payload.comments.strip(),
        is_complaint=payload.is_complaint,
        complaint_status="open" if payload.is_complaint else "resolved",
        is_demo=False,
    )
    db.add(fb)
    db.commit()
    db.refresh(fb)
    return {"id": fb.id, "overall_rating": fb.overall_rating, "message": "Thank you for your feedback!"}


@router.put("/feedback/{feedback_id}/respond")
def respond_to_complaint(
    feedback_id: int,
    payload: ComplaintResponseRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    fb = db.query(Feedback).filter(Feedback.id == feedback_id).first()
    if not fb:
        raise HTTPException(status_code=404, detail="Feedback record not found")

    fb.complaint_status = payload.complaint_status
    fb.admin_response = payload.admin_response.strip()
    fb.responded_by = admin.id
    fb.responded_at = datetime.now(timezone.utc)

    if fb.student:
        notify_user(
            db,
            fb.student.user_id,
            title="Response to Your Feedback",
            message=f"Admin replied ({payload.complaint_status}): {payload.admin_response}",
            notification_type="feedback",
            link_url="/student/feedback",
        )
    log_audit(db, admin.id, "RESPOND_FEEDBACK", "feedback", fb.id, payload.complaint_status)
    db.commit()
    return {"message": "Response recorded"}


# --- MENU VOTING POLLS ---
def _serialize_poll(poll: MenuPoll, student_id: Optional[int]) -> dict:
    total_votes = len(poll.votes)
    my_vote = next((v.option_id for v in poll.votes if student_id and v.student_id == student_id), None)
    options_out = []
    for opt in poll.options:
        v_cnt = len(opt.votes)
        pct = round((v_cnt / total_votes) * 100, 1) if total_votes > 0 else 0.0
        options_out.append({
            "id": opt.id,
            "option_label": opt.option_label,
            "food_type": opt.food_type,
            "food_item_id": opt.food_item_id,
            "vote_count": v_cnt,
            "percentage": pct,
        })
    return {
        "id": poll.id,
        "title": poll.title,
        "description": poll.description,
        "meal_session": poll.meal_session,
        "target_week_start": poll.target_week_start,
        "deadline": poll.deadline,
        "status": poll.status,
        "approved_option_id": poll.approved_option_id,
        "total_votes": total_votes,
        "my_voted_option_id": my_vote,
        "options": options_out,
        "created_at": poll.created_at,
    }


@router.get("/polls")
def list_polls(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    polls = db.query(MenuPoll).order_by(MenuPoll.created_at.desc()).all()
    stu_id = current_user.student_profile.id if current_user.student_profile else None
    return [_serialize_poll(p, stu_id) for p in polls]


@router.post("/polls", status_code=status.HTTP_201_CREATED)
def create_poll(
    payload: PollCreateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    poll = MenuPoll(
        title=payload.title.strip(),
        description=payload.description,
        meal_session=payload.meal_session,
        target_week_start=payload.target_week_start,
        deadline=payload.deadline,
        status="active",
        created_by=admin.id,
    )
    db.add(poll)
    db.flush()

    for opt in payload.options:
        label = str(opt.get("option_label", "")).strip()
        if not label:
            continue
        db.add(
            PollOption(
                poll_id=poll.id,
                option_label=label,
                food_type=opt.get("food_type", "veg"),
                food_item_id=opt.get("food_item_id"),
            )
        )

    student_ids = [u.id for u in db.query(User).filter(User.role == "student", User.is_active == True).all()]
    notify_users_bulk(
        db,
        student_ids,
        title="New Menu Voting Poll",
        message=f"Vote now: {poll.title}",
        notification_type="poll",
        link_url="/student/voting",
    )
    log_audit(db, admin.id, "CREATE_MENU_POLL", "menu_poll", poll.id, poll.title)
    db.commit()
    db.refresh(poll)
    return _serialize_poll(poll, None)


@router.post("/polls/{poll_id}/vote")
def cast_vote(
    poll_id: int,
    payload: VoteRequest,
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    sp = current_user.student_profile
    if not sp:
        raise HTTPException(status_code=400, detail="Student profile missing")

    poll = db.query(MenuPoll).filter(MenuPoll.id == poll_id).first()
    if not poll:
        raise HTTPException(status_code=404, detail="Poll not found")
    if poll.status != "active":
        raise HTTPException(status_code=400, detail="This poll is no longer active")

    deadline_cmp = poll.deadline.replace(tzinfo=timezone.utc) if poll.deadline.tzinfo is None else poll.deadline
    if datetime.now(timezone.utc) > deadline_cmp:
        raise HTTPException(status_code=400, detail="Voting deadline has passed")

    existing = db.query(Vote).filter(Vote.poll_id == poll_id, Vote.student_id == sp.id).first()
    if existing:
        raise HTTPException(status_code=409, detail="You have already voted in this poll")

    opt = db.query(PollOption).filter(PollOption.id == payload.option_id, PollOption.poll_id == poll_id).first()
    if not opt:
        raise HTTPException(status_code=404, detail="Poll option not found")

    db.add(Vote(poll_id=poll_id, option_id=opt.id, student_id=sp.id))
    db.commit()
    db.refresh(poll)
    return _serialize_poll(poll, sp.id)


@router.post("/polls/{poll_id}/approve")
def approve_poll_winner(
    poll_id: int,
    option_id: int = Query(...),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    poll = db.query(MenuPoll).filter(MenuPoll.id == poll_id).first()
    if not poll:
        raise HTTPException(status_code=404, detail="Poll not found")
    opt = db.query(PollOption).filter(PollOption.id == option_id, PollOption.poll_id == poll_id).first()
    if not opt:
        raise HTTPException(status_code=404, detail="Option not found")

    poll.status = "approved"
    poll.approved_option_id = opt.id
    log_audit(db, admin.id, "APPROVE_POLL_DISH", "menu_poll", poll.id, opt.option_label)
    db.commit()
    db.refresh(poll)
    return _serialize_poll(poll, None)


# --- ANNOUNCEMENTS ---
@router.get("/announcements")
def list_announcements(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = db.query(Announcement)
    if current_user.role == "student" and current_user.student_profile:
        stype = current_user.student_profile.student_type
        q = q.filter(Announcement.target_audience.in_(["all", stype]))
    rows = q.order_by(Announcement.is_pinned.desc(), Announcement.created_at.desc()).all()
    return rows


@router.post("/announcements", status_code=status.HTTP_201_CREATED)
def create_announcement(
    payload: AnnouncementCreateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ann = Announcement(**payload.model_dump(), created_by=admin.id)
    db.add(ann)
    db.flush()

    q = db.query(User).filter(User.role == "student", User.is_active == True)
    users = q.all()
    target_ids = [
        u.id
        for u in users
        if payload.target_audience == "all"
        or (u.student_profile and u.student_profile.student_type == payload.target_audience)
    ]
    notify_users_bulk(
        db,
        target_ids,
        title=ann.title,
        message=ann.message,
        notification_type="announcement",
        link_url="/student/notifications",
    )
    log_audit(db, admin.id, "CREATE_ANNOUNCEMENT", "announcement", ann.id, ann.title)
    db.commit()
    db.refresh(ann)
    return ann


@router.delete("/announcements/{ann_id}")
def delete_announcement(ann_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    ann = db.query(Announcement).filter(Announcement.id == ann_id).first()
    if not ann:
        raise HTTPException(status_code=404, detail="Announcement not found")
    db.delete(ann)
    db.commit()
    return {"message": "Announcement deleted"}


# --- NOTIFICATIONS ---
@router.get("/notifications")
def list_my_notifications(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(50)
        .all()
    )
    unread_count = sum(1 for r in rows if not r.is_read)
    return {"unread_count": unread_count, "items": rows}


@router.put("/notifications/{note_id}/read")
def mark_notification_read(
    note_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    note = db.query(Notification).filter(Notification.id == note_id, Notification.user_id == current_user.id).first()
    if not note:
        raise HTTPException(status_code=404, detail="Notification not found")
    note.is_read = True
    db.commit()
    return {"message": "Marked as read"}


@router.put("/notifications/read-all")
def mark_all_notifications_read(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.query(Notification).filter(Notification.user_id == current_user.id, Notification.is_read == False).update({"is_read": True})
    db.commit()
    return {"message": "All notifications marked as read"}

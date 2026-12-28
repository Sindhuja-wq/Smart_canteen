from typing import Iterable, Optional
from sqlalchemy.orm import Session

from app.models.engagement import AuditLog, Notification
from app.models.user import User


def log_audit(
    db: Session,
    user_id: Optional[int],
    action: str,
    entity_type: str,
    entity_id: Optional[str | int] = None,
    details: Optional[str] = None,
) -> None:
    entry = AuditLog(
        user_id=user_id,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        details=details,
    )
    db.add(entry)


def notify_user(
    db: Session,
    user_id: int,
    title: str,
    message: str,
    notification_type: str = "info",
    link_url: Optional[str] = None,
) -> Notification:
    note = Notification(
        user_id=user_id,
        title=title,
        message=message,
        notification_type=notification_type,
        link_url=link_url,
    )
    db.add(note)
    return note


def notify_admins(
    db: Session,
    title: str,
    message: str,
    notification_type: str = "alert",
    link_url: Optional[str] = None,
) -> None:
    admins = db.query(User).filter(User.role == "admin", User.is_active == True).all()
    for admin in admins:
        notify_user(db, admin.id, title, message, notification_type, link_url)


def notify_users_bulk(
    db: Session,
    user_ids: Iterable[int],
    title: str,
    message: str,
    notification_type: str = "info",
    link_url: Optional[str] = None,
) -> None:
    for uid in user_ids:
        notify_user(db, uid, title, message, notification_type, link_url)

import json
import secrets
from datetime import date, datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, require_admin, require_student
from app.models.food import FoodItem
from app.models.order import CollectionSlot, Order, OrderItem, OrderToken
from app.models.user import User
from app.schemas.operations import (
    OrderCreateRequest,
    OrderPaymentUpdateRequest,
    OrderStatusUpdateRequest,
    TokenVerifyRequest,
)
from app.services.audit_service import log_audit, notify_admins, notify_user
from app.services.demand_service import recalculate_date_all_sessions

router = APIRouter(prefix="/orders", tags=["Orders & Kitchen Queue"])


def _serialize_order(o: Order) -> dict:
    stu_name = "Student"
    if o.student:
        stu_name = o.student.full_name or (o.student.user.full_name if o.student.user else "Student")
    return {
        "id": o.id,
        "order_number": o.order_number,
        "student_id": o.student_id,
        "student_name": stu_name,
        "register_number": o.student.register_number if o.student else "",
        "student_type": o.student.student_type if o.student else "hostel",
        "slot_id": o.slot_id,
        "slot_label": o.slot.label if o.slot else "Walk-in",
        "slot_start_time": o.slot.start_time if o.slot else "00:00",
        "order_date": o.order_date,
        "status": o.status,
        "payment_status": o.payment_status,
        "payment_method": o.payment_method,
        "total_amount": o.total_amount,
        "special_instructions": o.special_instructions,
        "estimated_wait_mins": o.estimated_wait_mins,
        "cancel_reason": o.cancel_reason,
        "token_code": o.token.token_code if o.token else None,
        "token_used": o.token.is_used if o.token else False,
        "qr_payload": o.token.qr_payload if o.token else None,
        "items": [
            {
                "id": oi.id,
                "food_item_id": oi.food_item_id,
                "food_name": oi.food_name_snapshot,
                "unit_price": oi.unit_price,
                "quantity": oi.quantity,
                "subtotal": oi.subtotal,
            }
            for oi in o.items
        ],
        "created_at": o.created_at,
        "updated_at": o.updated_at,
    }


@router.get("/slots")
def list_collection_slots(
    target_date: date = Query(default_factory=date.today),
    db: Session = Depends(get_db),
):
    slots = db.query(CollectionSlot).filter(CollectionSlot.is_active == True).order_by(CollectionSlot.start_time).all()
    out = []
    for sl in slots:
        booked = (
            db.query(Order)
            .filter(Order.slot_id == sl.id, Order.order_date == target_date, Order.status != "cancelled")
            .count()
        )
        out.append({
            "id": sl.id,
            "label": sl.label,
            "start_time": sl.start_time,
            "end_time": sl.end_time,
            "meal_session": sl.meal_session,
            "max_capacity": sl.max_capacity,
            "current_bookings": booked,
            "remaining_capacity": max(0, sl.max_capacity - booked),
        })
    return out


@router.post("", status_code=status.HTTP_201_CREATED)
def place_order(
    payload: OrderCreateRequest,
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    sp = current_user.student_profile
    if not sp:
        raise HTTPException(status_code=400, detail="Student profile missing")
    if sp.account_link_status != "verified":
        raise HTTPException(
            status_code=403,
            detail="Your campus student record link is pending administrator approval.",
        )

    order_date = payload.order_date or date.today()
    slot = db.query(CollectionSlot).filter(CollectionSlot.id == payload.slot_id, CollectionSlot.is_active == True).first()
    if not slot:
        raise HTTPException(status_code=404, detail="Selected collection slot not found")

    slot_bookings = (
        db.query(Order)
        .filter(Order.slot_id == slot.id, Order.order_date == order_date, Order.status != "cancelled")
        .count()
    )
    if slot_bookings >= slot.max_capacity:
        raise HTTPException(status_code=400, detail="Selected collection slot is full. Please choose another slot.")

    # Aggregate quantities per food_item_id to prevent overselling
    requested_qty: dict[int, int] = {}
    for item_in in payload.items:
        requested_qty[item_in.food_item_id] = requested_qty.get(item_in.food_item_id, 0) + item_in.quantity

    total_amount = 0.0
    max_prep = 8
    order_items_objs: list[OrderItem] = []

    for fid, qty in requested_qty.items():
        fi = db.query(FoodItem).filter(FoodItem.id == fid, FoodItem.is_archived == False).first()
        if not fi:
            raise HTTPException(status_code=404, detail=f"Food item #{fid} not found")
        if not fi.is_available or fi.stock_quantity <= 0:
            raise HTTPException(status_code=400, detail=f"'{fi.name}' is currently Sold Out")
        if fi.stock_quantity < qty:
            raise HTTPException(
                status_code=400,
                detail=f"Only {fi.stock_quantity} serving(s) of '{fi.name}' remaining in stock",
            )

        # Deduct stock atomically
        fi.stock_quantity -= qty
        if fi.stock_quantity == 0:
            fi.is_available = False

        # Server-side price calculation (never trust client totals)
        subtotal = round(fi.price * qty, 2)
        total_amount = round(total_amount + subtotal, 2)
        max_prep = max(max_prep, fi.preparation_time_mins)
        order_items_objs.append(
            OrderItem(
                food_item_id=fi.id,
                food_name_snapshot=fi.name,
                unit_price=fi.price,
                quantity=qty,
                subtotal=subtotal,
            )
        )

    order_num = f"FB-{order_date.strftime('%Y%m%d')}-{secrets.token_hex(2).upper()}{slot.id}"
    # Ensure uniqueness
    while db.query(Order).filter(Order.order_number == order_num).first():
        order_num = f"FB-{order_date.strftime('%Y%m%d')}-{secrets.token_hex(3).upper()}"

    active_queue = db.query(Order).filter(Order.order_date == order_date, Order.status.in_(["pending", "accepted", "preparing"])).count()
    est_wait = max_prep + min(20, active_queue * 2)

    order = Order(
        order_number=order_num,
        student_id=sp.id,
        slot_id=slot.id,
        order_date=order_date,
        status="pending",
        payment_status="unpaid",
        payment_method="pay_at_counter",
        total_amount=total_amount,
        special_instructions=payload.special_instructions,
        estimated_wait_mins=est_wait,
        is_demo=False,
    )
    order.items = order_items_objs
    db.add(order)
    db.flush()

    token_code = f"TK-{secrets.token_hex(3).upper()}"
    while db.query(OrderToken).filter(OrderToken.token_code == token_code).first():
        token_code = f"TK-{secrets.token_hex(3).upper()}"

    qr_payload = json.dumps({
        "order_number": order.order_number,
        "token": token_code,
        "student": sp.register_number,
        "slot": slot.label,
    })
    db.add(OrderToken(order_id=order.id, token_code=token_code, qr_payload=qr_payload, is_used=False))

    db.flush()
    recalculate_date_all_sessions(db, order_date)
    notify_admins(
        db,
        title="New Canteen Order",
        message=f"Order {order.order_number} (₹{total_amount:.0f}) placed by {current_user.full_name} for {slot.label}.",
        notification_type="order",
        link_url="/admin/kitchen",
    )
    db.commit()
    db.refresh(order)
    return _serialize_order(order)


@router.get("/my")
def get_my_orders(
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    sp = current_user.student_profile
    if not sp:
        return []
    if sp.account_link_status != "verified":
        raise HTTPException(
            status_code=403,
            detail="Your account link is pending administrator approval before accessing student records.",
        )
    orders = db.query(Order).filter(Order.student_id == sp.id).order_by(Order.created_at.desc()).all()
    return [_serialize_order(o) for o in orders]


@router.get("")
def list_all_orders(
    status_filter: Optional[str] = None,
    order_date: Optional[date] = None,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    q = db.query(Order).outerjoin(CollectionSlot, Order.slot_id == CollectionSlot.id)
    if status_filter:
        q = q.filter(Order.status == status_filter)
    if order_date:
        q = q.filter(Order.order_date == order_date)
    # Prioritize earliest collection slot deadline, then FIFO created_at
    orders = q.order_by(Order.order_date.desc(), CollectionSlot.start_time.asc(), Order.created_at.asc()).all()
    return [_serialize_order(o) for o in orders]


@router.put("/{order_id}/status")
def update_order_status(
    order_id: int,
    payload: OrderStatusUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    # Students may ONLY cancel their own order BEFORE preparation starts (status == 'pending')
    if current_user.role == "student":
        sp = current_user.student_profile
        if not sp or order.student_id != sp.id:
            raise HTTPException(status_code=403, detail="Unauthorized order access")
        if payload.status != "cancelled":
            raise HTTPException(status_code=403, detail="Only kitchen staff can advance order preparation status")
        if order.status != "pending":
            raise HTTPException(status_code=400, detail="Orders can only be cancelled before preparation begins")

    if order.status == "cancelled":
        raise HTTPException(status_code=400, detail="Order is already cancelled")
    if order.status == "collected" and payload.status != "collected":
        raise HTTPException(status_code=400, detail="Collected order cannot be reverted")

    now = datetime.now(timezone.utc)
    if payload.status == "cancelled":
        # Automatic stock restoration on valid cancellation
        for oi in order.items:
            fi = db.query(FoodItem).filter(FoodItem.id == oi.food_item_id).first()
            if fi:
                fi.stock_quantity += oi.quantity
                if fi.stock_quantity > 0 and not fi.is_archived:
                    fi.is_available = True
        order.cancel_reason = payload.cancel_reason or "Cancelled"
        recalculate_date_all_sessions(db, order.order_date)

    order.status = payload.status
    if payload.status == "accepted" and not order.accepted_at:
        order.accepted_at = now
    elif payload.status == "ready" and not order.ready_at:
        order.ready_at = now
    elif payload.status == "collected":
        order.collected_at = now
        if order.token and not order.token.is_used:
            order.token.is_used = True
            order.token.used_at = now
            order.token.verified_by = current_user.id

    if order.student:
        status_titles = {
            "accepted": "Order Accepted",
            "preparing": "Order Being Prepared",
            "ready": "Food Ready for Collection!",
            "collected": "Order Collected",
            "cancelled": "Order Cancelled",
        }
        notify_user(
            db,
            order.student.user_id,
            title=status_titles.get(payload.status, "Order Updated"),
            message=f"Order {order.order_number} status is now '{payload.status.title()}'.",
            notification_type="order",
            link_url="/student/orders",
        )

    if current_user.role == "admin":
        log_audit(db, current_user.id, "UPDATE_ORDER_STATUS", "order", order.order_number, payload.status)

    db.commit()
    db.refresh(order)
    return _serialize_order(order)


@router.put("/{order_id}/payment")
def update_order_payment(
    order_id: int,
    payload: OrderPaymentUpdateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.status == "cancelled" and payload.payment_status == "paid":
        raise HTTPException(status_code=400, detail="Cannot mark a cancelled order as paid")

    order.payment_status = payload.payment_status
    log_audit(db, admin.id, "UPDATE_PAYMENT_STATUS", "order", order.order_number, payload.payment_status)
    db.commit()
    db.refresh(order)
    return _serialize_order(order)


@router.post("/verify-token")
def verify_and_redeem_token(
    payload: TokenVerifyRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    clean_code = payload.token_code.strip().upper()
    token_obj = db.query(OrderToken).filter(OrderToken.token_code == clean_code).first()
    if not token_obj:
        raise HTTPException(status_code=404, detail="Invalid collection token code")

    if token_obj.is_used:
        raise HTTPException(
            status_code=409,
            detail=f"Token {clean_code} has ALREADY been redeemed at {token_obj.used_at}",
        )

    order = token_obj.order
    if not order or order.status == "cancelled":
        raise HTTPException(status_code=400, detail="Cannot redeem token for a cancelled order")

    now = datetime.now(timezone.utc)
    token_obj.is_used = True
    token_obj.used_at = now
    token_obj.verified_by = admin.id

    order.status = "collected"
    order.collected_at = now
    if order.payment_status != "paid":
        order.payment_status = "paid"

    if order.student:
        notify_user(
            db,
            order.student.user_id,
            title="Order Collected",
            message=f"Token {clean_code} verified. Enjoy your meal! Please share your feedback.",
            notification_type="order",
            link_url="/student/orders",
        )

    log_audit(db, admin.id, "REDEEM_TOKEN", "order_token", clean_code, f"Order {order.order_number}")
    db.commit()
    db.refresh(order)
    return {"message": f"Token {clean_code} verified and order marked as collected", "order": _serialize_order(order)}

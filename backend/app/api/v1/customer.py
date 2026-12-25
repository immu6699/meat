from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, NotFoundError
from app.core.security import get_current_user
from app.db.session import get_db
from app.models.order import Notification
from app.models.user import Address, CustomerProfile, DeviceToken, User
from app.schemas.auth import (
    AddressCreateRequest,
    AddressResponse,
    DeviceTokenRequest,
    MessageResponse,
    NotificationResponse,
    ProfileUpdateRequest,
    UserSummary,
)

router = APIRouter(prefix="/customer", tags=["Customer Profile"])


@router.get("/profile", response_model=UserSummary)
def get_profile(user: User = Depends(get_current_user)):
    return UserSummary.model_validate(user)


@router.patch("/profile", response_model=UserSummary)
def update_profile(
    payload: ProfileUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.email is not None:
        email = payload.email.lower().strip()
        existing = db.scalars(select(User).where(User.email == email, User.id != user.id)).first()
        if existing:
            raise ConflictError("Email is already associated with another account.")
        user.email = email
    if payload.preferred_language is not None or payload.marketing_opt_in is not None:
        profile = db.scalars(select(CustomerProfile).where(CustomerProfile.user_id == user.id)).first()
        if not profile:
            profile = CustomerProfile(user_id=user.id)
            db.add(profile)
        if payload.preferred_language is not None:
            profile.preferred_language = payload.preferred_language
        if payload.marketing_opt_in is not None:
            profile.marketing_opt_in = payload.marketing_opt_in
    db.commit()
    db.refresh(user)
    return UserSummary.model_validate(user)


@router.get("/addresses", response_model=list[AddressResponse])
def list_addresses(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Address).where(Address.user_id == user.id).order_by(Address.is_default.desc(), Address.id.desc())
    ).all()
    return [AddressResponse.model_validate(a) for a in rows]


@router.post("/addresses", response_model=AddressResponse, status_code=201)
def create_address(
    payload: AddressCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.is_default:
        for existing in db.scalars(select(Address).where(Address.user_id == user.id)).all():
            existing.is_default = False
    addr = Address(user_id=user.id, **payload.model_dump())
    db.add(addr)
    db.commit()
    db.refresh(addr)
    return AddressResponse.model_validate(addr)


@router.put("/addresses/{address_id}", response_model=AddressResponse)
def update_address(
    address_id: int,
    payload: AddressCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    addr = db.scalars(
        select(Address).where(Address.id == address_id, Address.user_id == user.id)
    ).first()
    if not addr:
        raise NotFoundError("Address not found.")
    if payload.is_default:
        for existing in db.scalars(select(Address).where(Address.user_id == user.id, Address.id != address_id)).all():
            existing.is_default = False
    for k, v in payload.model_dump().items():
        setattr(addr, k, v)
    db.commit()
    db.refresh(addr)
    return AddressResponse.model_validate(addr)


@router.delete("/addresses/{address_id}", response_model=MessageResponse)
def delete_address(
    address_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    addr = db.scalars(
        select(Address).where(Address.id == address_id, Address.user_id == user.id)
    ).first()
    if not addr:
        raise NotFoundError("Address not found.")
    db.delete(addr)
    db.commit()
    return MessageResponse(message="Address removed.")


@router.post("/device-tokens", response_model=MessageResponse)
def register_device_token(
    payload: DeviceTokenRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = db.scalars(
        select(DeviceToken).where(
            DeviceToken.user_id == user.id,
            DeviceToken.token == payload.token,
        )
    ).first()
    if existing:
        existing.is_active = True
        existing.platform = payload.platform
    else:
        db.add(DeviceToken(user_id=user.id, token=payload.token, platform=payload.platform))
    db.commit()
    return MessageResponse(message="Push token registered.")


@router.get("/notifications", response_model=list[NotificationResponse])
def list_notifications(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Notification)
        .where(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(50)
    ).all()
    return [NotificationResponse.model_validate(n) for n in rows]


@router.post("/notifications/{notification_id}/read", response_model=MessageResponse)
def mark_notification_read(
    notification_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notif = db.scalars(
        select(Notification).where(Notification.id == notification_id, Notification.user_id == user.id)
    ).first()
    if not notif:
        raise NotFoundError("Notification not found.")
    notif.is_read = True
    db.commit()
    return MessageResponse(message="Marked as read.")

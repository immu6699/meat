from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class MessageResponse(BaseModel):
    message: str


class OTPRequest(BaseModel):
    phone: str = Field(..., min_length=8, max_length=20)
    channel: str = Field(default="sms", pattern="^(sms|email)$")


class OTPRequestResponse(BaseModel):
    message: str
    expires_in_seconds: int
    provider: str
    debug_otp: Optional[str] = None


class OTPVerifyRequest(BaseModel):
    phone: str = Field(..., min_length=8, max_length=20)
    code: str = Field(..., min_length=4, max_length=8)
    full_name: Optional[str] = Field(default=None, max_length=120)
    device_name: Optional[str] = Field(default=None, max_length=120)


class EmailRegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    phone: Optional[str] = Field(default=None, min_length=8, max_length=20)
    password: str = Field(..., min_length=8, max_length=128)


class EmailLoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)
    device_name: Optional[str] = Field(default=None, max_length=120)


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class UserSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    phone: Optional[str] = None
    email: Optional[str] = None
    role: str
    is_active: bool
    is_phone_verified: bool
    is_email_verified: bool
    last_login_at: Optional[datetime] = None


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserSummary


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    email: Optional[EmailStr] = None
    preferred_language: Optional[str] = Field(default=None, max_length=16)
    marketing_opt_in: Optional[bool] = None


class AddressCreateRequest(BaseModel):
    label: str = Field(default="Home", max_length=60)
    recipient_name: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., min_length=8, max_length=20)
    line1: str = Field(..., min_length=3, max_length=200)
    line2: Optional[str] = Field(default=None, max_length=200)
    landmark: Optional[str] = Field(default=None, max_length=160)
    city: str = Field(..., min_length=2, max_length=80)
    state: str = Field(..., min_length=2, max_length=80)
    pincode: str = Field(..., min_length=4, max_length=16)
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    is_default: bool = False


class AddressResponse(AddressCreateRequest):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime


class DeviceTokenRequest(BaseModel):
    token: str = Field(..., min_length=10, max_length=255)
    platform: str = Field(..., pattern="^(ios|android|web)$")


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: Optional[int] = None
    channel: str
    title: str
    message: str
    is_read: bool
    created_at: datetime

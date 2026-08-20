"""
Pydantic models for the AI verification engine.
"""

from pydantic import BaseModel, Field
from typing import Optional, List
from enum import Enum


class ReelStatus(str, Enum):
    PENDING = "PENDING"
    AUTO_APPROVED = "AUTO_APPROVED"
    REJECTED = "REJECTED"
    NEEDS_REVIEW = "NEEDS_REVIEW"


class PresignRequest(BaseModel):
    filename: str
    content_type: str
    file_size: int = Field(..., gt=0, le=100 * 1024 * 1024)  # max 100MB
    vendor_id: str


class PresignResponse(BaseModel):
    upload_url: str
    reel_id: str
    object_key: str
    expires_in: int = 60


class VerifyRequest(BaseModel):
    reel_id: str


class VerifyResponse(BaseModel):
    status: str
    message: str


class GeminiVerificationResult(BaseModel):
    confidence_score: float = Field(..., ge=0.0, le=1.0)
    brand_logos_detected: bool = False
    serial_markings_detected: bool = False
    serial_markings_text: Optional[str] = None
    maker_presence_detected: bool = False
    liveness_indicators: List[str] = []
    craft_type: Optional[str] = None
    authenticity_notes: Optional[str] = None


class ReelMetadata(BaseModel):
    keyframe_count: Optional[int] = None
    brand_logos_detected: Optional[bool] = None
    serial_markings_detected: Optional[bool] = None
    serial_markings_text: Optional[str] = None
    maker_presence_detected: Optional[bool] = None
    liveness_indicators: Optional[List[str]] = None
    exif_data: Optional[dict] = None
    processing_duration_ms: Optional[int] = None
    error_message: Optional[str] = None
    admin_approved_by: Optional[str] = None
    admin_approved_at: Optional[str] = None
    admin_rejected_by: Optional[str] = None
    admin_rejected_at: Optional[str] = None

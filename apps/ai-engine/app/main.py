"""
Karigar Kart — AI Verification Engine
FastAPI + Celery + FFmpeg + Gemini 2.5 Flash
"""

from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
import os

app = FastAPI(
    title="Karigar Kart AI Engine",
    description="Video verification pipeline for maker process reels",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("NEXT_PUBLIC_APP_URL", "http://localhost:3000")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Health Check ─────────────────────────────────────────────

@app.get("/health")
async def health():
    return {"status": "ok", "service": "karigar-ai-engine"}


# ── Models ───────────────────────────────────────────────────

class PresignRequest(BaseModel):
    filename: str
    content_type: str
    file_size: int
    vendor_id: str


class PresignResponse(BaseModel):
    upload_url: str
    reel_id: str
    object_key: str
    expires_in: int


class VerifyRequest(BaseModel):
    reel_id: str


class VerifyResponse(BaseModel):
    status: str
    message: str


# ── Presigned Upload URL ─────────────────────────────────────

ALLOWED_TYPES = {"video/mp4", "video/quicktime"}
MAX_SIZE_BYTES = 100 * 1024 * 1024  # 100 MB
PRESIGN_EXPIRY = 60  # seconds


@app.post("/api/reels/presign", response_model=PresignResponse)
async def create_presigned_url(req: PresignRequest):
    """Generate a presigned URL for direct-to-storage video upload."""

    # Validate content type
    if req.content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type: {req.content_type}. Allowed: {', '.join(ALLOWED_TYPES)}"
        )

    # Validate file size
    if req.file_size > MAX_SIZE_BYTES:
        raise HTTPException(
            status_code=400,
            detail=f"File too large. Maximum: {MAX_SIZE_BYTES // (1024*1024)} MB"
        )

    if req.file_size <= 0:
        raise HTTPException(status_code=400, detail="Invalid file size")

    # Generate reel ID and object key
    import uuid
    reel_id = str(uuid.uuid4())
    ext = "mp4" if req.content_type == "video/mp4" else "mov"
    object_key = f"reels/{req.vendor_id}/{reel_id}.{ext}"

    # Generate presigned URL (using boto3 or dev mock)
    upload_url = await _generate_presigned_url(object_key, req.content_type)

    # Create PENDING reel record in database
    await _create_pending_reel(reel_id, req.vendor_id, object_key)

    return PresignResponse(
        upload_url=upload_url,
        reel_id=reel_id,
        object_key=object_key,
        expires_in=PRESIGN_EXPIRY,
    )


@app.post("/api/reels/verify", response_model=VerifyResponse)
async def trigger_verification(req: VerifyRequest):
    """Queue a verification job for an uploaded reel."""

    from app.workers.verification_worker import verify_reel_task

    try:
        verify_reel_task.delay(req.reel_id)
        return VerifyResponse(status="QUEUED", message="Verification job queued successfully")
    except Exception as e:
        return VerifyResponse(status="ERROR", message=f"Failed to queue: {str(e)}")


# ── Internal Helpers ─────────────────────────────────────────

async def _generate_presigned_url(object_key: str, content_type: str) -> str:
    """Generate S3/R2 presigned upload URL."""
    import boto3
    from botocore.config import Config

    bucket = os.getenv("AWS_S3_BUCKET", "karigar-kart-media")
    region = os.getenv("AWS_REGION", "ap-south-1")
    r2_endpoint = os.getenv("CLOUDFLARE_R2_ENDPOINT")

    # Check if we're using R2 or S3
    if r2_endpoint:
        s3_client = boto3.client(
            "s3",
            endpoint_url=r2_endpoint,
            aws_access_key_id=os.getenv("AWS_ACCESS_KEY_ID"),
            aws_secret_access_key=os.getenv("AWS_SECRET_ACCESS_KEY"),
            config=Config(signature_version="s3v4"),
        )
    else:
        # Try S3, fall back to MinIO for local dev
        endpoint = os.getenv("S3_ENDPOINT", None)
        s3_client = boto3.client(
            "s3",
            endpoint_url=endpoint or f"http://localhost:9000",
            aws_access_key_id=os.getenv("AWS_ACCESS_KEY_ID", "minioadmin"),
            aws_secret_access_key=os.getenv("AWS_SECRET_ACCESS_KEY", "minioadmin"),
            region_name=region,
            config=Config(signature_version="s3v4"),
        )

    url = s3_client.generate_presigned_url(
        "put_object",
        Params={
            "Bucket": bucket,
            "Key": object_key,
            "ContentType": content_type,
        },
        ExpiresIn=PRESIGN_EXPIRY,
    )

    return url


async def _create_pending_reel(reel_id: str, vendor_id: str, object_key: str):
    """Create a PENDING reel record in the database via Supabase."""
    from supabase import create_client

    url = os.getenv("NEXT_PUBLIC_SUPABASE_URL", "")
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")

    if not url or not key:
        print(f"[AI Engine] DEV MODE: Would create reel {reel_id} for vendor {vendor_id}")
        return

    client = create_client(url, key)
    client.table("verification_reels").insert({
        "id": reel_id,
        "vendor_id": vendor_id,
        "video_url": object_key,
        "status": "PENDING",
    }).execute()

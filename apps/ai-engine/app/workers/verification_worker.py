"""
Verification Worker — Celery task for AI reel verification.

Pipeline:
1. Download raw media from S3/R2
2. Validate asset integrity
3. Check EXIF data
4. Extract 3-5 keyframes via FFmpeg
5. Send keyframes to Gemini 2.5 Flash
6. Validate structured response
7. Persist confidence and metadata
8. AUTO_APPROVED (>= 0.85) or NEEDS_REVIEW (< 0.85)
"""

import os
import json
import time
import uuid
import tempfile
from typing import Optional
from celery import Celery

app = Celery("karigar_ai")
app.config_from_object("celeryconfig")

CONFIDENCE_THRESHOLD = 0.85
MAX_RETRIES = 3


@app.task(
    bind=True,
    max_retries=MAX_RETRIES,
    default_retry_delay=10,
    name="app.workers.verification_worker.verify_reel_task",
)
def verify_reel_task(self, reel_id: str):
    """
    Main verification task.
    Downloads video, extracts frames, runs Gemini inference,
    and updates reel status based on confidence score.
    """
    from app.pipeline.ffmpeg_extractor import extract_keyframes
    from app.pipeline.exif_validator import validate_exif
    from app.pipeline.gemini_verifier import verify_with_gemini

    start_time = time.time()

    try:
        # 1. Download video from storage
        print(f"[Verify] Starting verification for reel {reel_id}")
        video_path = _download_video(reel_id)

        if not video_path:
            raise Exception(f"Failed to download video for reel {reel_id}")

        # 2. Validate asset
        _validate_video(video_path)

        # 3. Check EXIF integrity
        exif_data = validate_exif(video_path)

        # 4. Extract 3-5 keyframes
        keyframe_paths = extract_keyframes(video_path, num_frames=5)

        if not keyframe_paths or len(keyframe_paths) < 3:
            raise Exception("Failed to extract sufficient keyframes")

        # 5. Run Gemini 2.5 Flash verification
        gemini_result = verify_with_gemini(keyframe_paths)

        # 6. Validate response structure
        confidence = gemini_result.get("confidence_score", 0.0)
        metadata = {
            "keyframe_count": len(keyframe_paths),
            "brand_logos_detected": gemini_result.get("brand_logos_detected", False),
            "serial_markings_detected": gemini_result.get("serial_markings_detected", False),
            "serial_markings_text": gemini_result.get("serial_markings_text"),
            "maker_presence_detected": gemini_result.get("maker_presence_detected", False),
            "liveness_indicators": gemini_result.get("liveness_indicators", []),
            "exif_data": exif_data,
            "processing_duration_ms": int((time.time() - start_time) * 1000),
        }

        # 7. Determine status based on threshold
        if confidence >= CONFIDENCE_THRESHOLD:
            status = "AUTO_APPROVED"
        else:
            status = "NEEDS_REVIEW"

        # 8. Persist results
        _update_reel_status(reel_id, status, confidence, metadata)

        # 9. If auto-approved, set vendor as verified
        if status == "AUTO_APPROVED":
            _set_vendor_verified(reel_id)

        print(f"[Verify] Reel {reel_id}: {status} (confidence: {confidence:.4f})")

        # Cleanup temp files
        _cleanup_temp_files(video_path, keyframe_paths)

        return {
            "reel_id": reel_id,
            "status": status,
            "confidence": confidence,
        }

    except Exception as exc:
        print(f"[Verify] Error processing reel {reel_id}: {exc}")

        if self.request.retries < MAX_RETRIES:
            # Retry transient failures
            raise self.retry(exc=exc)
        else:
            # Max retries exhausted — route to NEEDS_REVIEW
            _update_reel_status(
                reel_id,
                "NEEDS_REVIEW",
                0.0,
                {
                    "error_message": str(exc),
                    "processing_duration_ms": int((time.time() - start_time) * 1000),
                },
            )
            return {
                "reel_id": reel_id,
                "status": "NEEDS_REVIEW",
                "error": str(exc),
            }


def _download_video(reel_id: str) -> Optional[str]:
    """Download video from S3/R2 to a temp file."""
    import boto3
    from botocore.config import Config

    # Get reel info from database
    reel = _get_reel(reel_id)
    if not reel:
        return None

    video_url = reel.get("video_url", "")
    bucket = os.getenv("AWS_S3_BUCKET", "karigar-kart-media")

    # Setup S3 client
    endpoint = os.getenv("S3_ENDPOINT", "http://localhost:9000")
    s3_client = boto3.client(
        "s3",
        endpoint_url=endpoint,
        aws_access_key_id=os.getenv("AWS_ACCESS_KEY_ID", "minioadmin"),
        aws_secret_access_key=os.getenv("AWS_SECRET_ACCESS_KEY", "minioadmin"),
        config=Config(signature_version="s3v4"),
    )

    # Download to temp file
    tmp_path = os.path.join(tempfile.gettempdir(), f"reel_{reel_id}.mp4")

    try:
        s3_client.download_file(bucket, video_url, tmp_path)
        return tmp_path
    except Exception as e:
        print(f"[Verify] Download failed: {e}")

        # Dev fallback: create a dummy file for testing
        if os.getenv("DEV_MODE", "true").lower() == "true":
            print(f"[Verify] DEV MODE: Creating dummy video file")
            with open(tmp_path, "wb") as f:
                f.write(b"dummy_video_data")
            return tmp_path

        return None


def _validate_video(path: str):
    """Validate video file integrity."""
    size = os.path.getsize(path)
    if size > 100 * 1024 * 1024:
        raise Exception("Video exceeds 100MB limit")
    if size < 100:
        print(f"[Verify] Warning: Video file is very small ({size} bytes)")


def _get_reel(reel_id: str) -> Optional[dict]:
    """Fetch reel record from database."""
    url = os.getenv("NEXT_PUBLIC_SUPABASE_URL", "")
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")

    if not url or not key:
        # Dev fallback
        return {"id": reel_id, "video_url": f"reels/dev/{reel_id}.mp4", "vendor_id": "dev-vendor"}

    from supabase import create_client
    client = create_client(url, key)
    result = client.table("verification_reels").select("*").eq("id", reel_id).single().execute()
    return result.data


def _update_reel_status(reel_id: str, status: str, confidence: float, metadata: dict):
    """Update reel status and metadata in database."""
    url = os.getenv("NEXT_PUBLIC_SUPABASE_URL", "")
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")

    if not url or not key:
        print(f"[Verify] DEV MODE: Would update reel {reel_id} to {status} ({confidence:.4f})")
        return

    from supabase import create_client
    client = create_client(url, key)
    client.table("verification_reels").update({
        "status": status,
        "confidence_score": confidence,
        "extracted_metadata": metadata,
    }).eq("id", reel_id).execute()


def _set_vendor_verified(reel_id: str):
    """Set the vendor as verified after auto-approval."""
    url = os.getenv("NEXT_PUBLIC_SUPABASE_URL", "")
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")

    if not url or not key:
        print(f"[Verify] DEV MODE: Would set vendor verified for reel {reel_id}")
        return

    from supabase import create_client
    client = create_client(url, key)

    # Get vendor ID from reel
    reel = client.table("verification_reels").select("vendor_id").eq("id", reel_id).single().execute()
    if reel.data:
        client.table("profiles").update({
            "vendor_verified": True,
        }).eq("id", reel.data["vendor_id"]).execute()


def _cleanup_temp_files(video_path: str, keyframe_paths: list):
    """Clean up temporary files."""
    import shutil
    try:
        if os.path.exists(video_path):
            os.remove(video_path)
        for path in keyframe_paths:
            if os.path.exists(path):
                os.remove(path)
    except Exception as e:
        print(f"[Verify] Cleanup warning: {e}")

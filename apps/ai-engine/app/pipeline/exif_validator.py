"""
EXIF Validator — Check video/image EXIF integrity.
"""

from typing import Optional, Dict, Any
from PIL import Image
from PIL.ExifTags import TAGS
import os


def validate_exif(file_path: str) -> Dict[str, Any]:
    """
    Validate EXIF integrity of a media file.
    
    Extracts available EXIF data and checks for:
    - Creation timestamp
    - Device information
    - GPS coordinates (if available)
    - Image dimensions
    
    Returns a dictionary of extracted EXIF data.
    """
    exif_data: Dict[str, Any] = {
        "has_exif": False,
        "creation_date": None,
        "device_make": None,
        "device_model": None,
        "gps_available": False,
        "dimensions": None,
    }

    try:
        # For video files, try to extract metadata via ffprobe
        if file_path.endswith((".mp4", ".mov", ".avi")):
            return _extract_video_metadata(file_path)

        # For image files, use PIL
        with Image.open(file_path) as img:
            exif_data["dimensions"] = f"{img.width}x{img.height}"

            raw_exif = img.getexif()
            if raw_exif:
                exif_data["has_exif"] = True

                for tag_id, value in raw_exif.items():
                    tag_name = TAGS.get(tag_id, tag_id)

                    if tag_name == "DateTime":
                        exif_data["creation_date"] = str(value)
                    elif tag_name == "Make":
                        exif_data["device_make"] = str(value)
                    elif tag_name == "Model":
                        exif_data["device_model"] = str(value)
                    elif tag_name == "GPSInfo":
                        exif_data["gps_available"] = True

    except Exception as e:
        print(f"[EXIF] Error reading EXIF from {file_path}: {e}")
        exif_data["error"] = str(e)

    return exif_data


def _extract_video_metadata(video_path: str) -> Dict[str, Any]:
    """Extract metadata from video files using ffprobe."""
    import subprocess
    import json

    metadata: Dict[str, Any] = {
        "has_exif": False,
        "creation_date": None,
        "device_make": None,
        "device_model": None,
        "gps_available": False,
        "dimensions": None,
        "duration": None,
        "codec": None,
    }

    try:
        result = subprocess.run(
            [
                "ffprobe",
                "-v", "quiet",
                "-print_format", "json",
                "-show_format",
                "-show_streams",
                video_path,
            ],
            capture_output=True,
            text=True,
            timeout=30,
        )

        if result.returncode == 0:
            probe_data = json.loads(result.stdout)

            # Format-level tags
            fmt = probe_data.get("format", {})
            tags = fmt.get("tags", {})

            metadata["has_exif"] = bool(tags)
            metadata["creation_date"] = tags.get("creation_time")
            metadata["duration"] = float(fmt.get("duration", 0))

            # Stream info
            for stream in probe_data.get("streams", []):
                if stream.get("codec_type") == "video":
                    metadata["dimensions"] = f"{stream.get('width')}x{stream.get('height')}"
                    metadata["codec"] = stream.get("codec_name")
                    break

            # Device info from tags
            metadata["device_make"] = tags.get("com.apple.quicktime.make") or tags.get("make")
            metadata["device_model"] = tags.get("com.apple.quicktime.model") or tags.get("model")

    except Exception as e:
        print(f"[EXIF] Video metadata extraction error: {e}")
        metadata["error"] = str(e)

    return metadata

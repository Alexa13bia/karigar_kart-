"""
FFmpeg Keyframe Extractor — Extract representative frames from video.
"""

import os
import tempfile
import subprocess
from typing import List, Optional


def extract_keyframes(video_path: str, num_frames: int = 5) -> List[str]:
    """
    Extract 3-5 representative keyframes from a video using FFmpeg.
    
    Uses scene detection filter to find the most representative frames,
    falling back to uniform time distribution if scene detection fails.
    """
    output_dir = tempfile.mkdtemp(prefix="karigar_frames_")
    frame_paths: List[str] = []

    try:
        # First, get video duration
        duration = _get_duration(video_path)

        if duration is None or duration <= 0:
            print("[FFmpeg] Could not determine video duration, using fallback")
            return _extract_uniform_frames(video_path, output_dir, num_frames)

        # Try scene-based extraction first
        frame_paths = _extract_scene_frames(video_path, output_dir, num_frames)

        # If we didn't get enough frames, fill with uniform distribution
        if len(frame_paths) < 3:
            print(f"[FFmpeg] Scene detection found only {len(frame_paths)} frames, adding uniform frames")
            remaining = num_frames - len(frame_paths)
            additional = _extract_uniform_frames(video_path, output_dir, remaining, offset=len(frame_paths))
            frame_paths.extend(additional)

        # Ensure we have at least 3 frames
        if len(frame_paths) < 3:
            print(f"[FFmpeg] Warning: Only extracted {len(frame_paths)} frames")

        return frame_paths[:num_frames]

    except Exception as e:
        print(f"[FFmpeg] Error extracting keyframes: {e}")
        # Final fallback
        return _extract_uniform_frames(video_path, output_dir, num_frames)


def _get_duration(video_path: str) -> Optional[float]:
    """Get video duration in seconds using ffprobe."""
    try:
        result = subprocess.run(
            [
                "ffprobe",
                "-v", "quiet",
                "-show_entries", "format=duration",
                "-of", "csv=p=0",
                video_path,
            ],
            capture_output=True,
            text=True,
            timeout=30,
        )
        if result.returncode == 0 and result.stdout.strip():
            return float(result.stdout.strip())
    except (subprocess.TimeoutExpired, ValueError) as e:
        print(f"[FFmpeg] Duration check failed: {e}")
    return None


def _extract_scene_frames(
    video_path: str,
    output_dir: str,
    num_frames: int
) -> List[str]:
    """Extract frames at scene change points."""
    output_pattern = os.path.join(output_dir, "scene_%03d.jpg")

    try:
        result = subprocess.run(
            [
                "ffmpeg",
                "-i", video_path,
                "-vf", f"select='gt(scene\\,0.3)',setpts=N/FRAME_RATE/TB",
                "-frames:v", str(num_frames),
                "-q:v", "2",
                "-vsync", "vfr",
                output_pattern,
            ],
            capture_output=True,
            text=True,
            timeout=60,
        )

        frames = sorted([
            os.path.join(output_dir, f)
            for f in os.listdir(output_dir)
            if f.startswith("scene_") and f.endswith(".jpg")
        ])

        return frames

    except subprocess.TimeoutExpired:
        print("[FFmpeg] Scene extraction timed out")
        return []


def _extract_uniform_frames(
    video_path: str,
    output_dir: str,
    num_frames: int,
    offset: int = 0
) -> List[str]:
    """Extract frames at uniform time intervals."""
    frames: List[str] = []

    try:
        duration = _get_duration(video_path) or 30.0
        interval = duration / (num_frames + 1)

        for i in range(num_frames):
            timestamp = interval * (i + 1)
            output_path = os.path.join(output_dir, f"uniform_{offset + i:03d}.jpg")

            result = subprocess.run(
                [
                    "ffmpeg",
                    "-ss", str(timestamp),
                    "-i", video_path,
                    "-frames:v", "1",
                    "-q:v", "2",
                    output_path,
                ],
                capture_output=True,
                text=True,
                timeout=30,
            )

            if result.returncode == 0 and os.path.exists(output_path):
                frames.append(output_path)

    except Exception as e:
        print(f"[FFmpeg] Uniform extraction error: {e}")

    return frames

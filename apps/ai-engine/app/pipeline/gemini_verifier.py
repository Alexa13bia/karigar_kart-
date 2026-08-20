"""
Gemini Verifier — Multimodal AI verification using Gemini 2.5 Flash.

Checks for:
- Brand logo visibility
- Sequential limited-edition markings (e.g., #04/50, 1/100)
- Maker presence / liveness evidence
"""

import os
import json
import base64
from typing import Dict, Any, List, Optional


# Strict output schema for Gemini verification
VERIFICATION_SCHEMA = {
    "type": "object",
    "properties": {
        "confidence_score": {
            "type": "number",
            "description": "Overall confidence score from 0.0 to 1.0",
            "minimum": 0.0,
            "maximum": 1.0,
        },
        "brand_logos_detected": {
            "type": "boolean",
            "description": "Whether any brand logos are visible in the frames",
        },
        "serial_markings_detected": {
            "type": "boolean",
            "description": "Whether sequential limited-edition markings are visible",
        },
        "serial_markings_text": {
            "type": "string",
            "description": "Extracted text of serial/edition markings if detected",
        },
        "maker_presence_detected": {
            "type": "boolean",
            "description": "Whether a human maker/artisan is visible in the frames",
        },
        "liveness_indicators": {
            "type": "array",
            "items": {"type": "string"},
            "description": "List of liveness indicators observed (hand movement, tool use, etc.)",
        },
        "craft_type": {
            "type": "string",
            "description": "Type of craft observed (pottery, woodwork, textile, etc.)",
        },
        "authenticity_notes": {
            "type": "string",
            "description": "Brief notes on authenticity assessment",
        },
    },
    "required": [
        "confidence_score",
        "brand_logos_detected",
        "serial_markings_detected",
        "maker_presence_detected",
        "liveness_indicators",
    ],
}

VERIFICATION_PROMPT = """You are an expert authenticity verifier for a handmade artisan marketplace.
Analyze these keyframes extracted from a maker's process reel video.

Evaluate the following criteria:

1. **Brand Logo Visibility**: Are there any commercial brand logos visible? Brand logos from established manufacturers (not the artisan's own mark) should REDUCE confidence as they suggest mass-produced items.

2. **Sequential/Limited-Edition Markings**: Look for markings like "#04/50", "1/100", or similar numbering that indicates limited-edition handmade production. This INCREASES confidence.

3. **Maker Presence & Liveness**: Is a human artisan/maker visible? Are there signs of active crafting (hand movements, tool usage, work-in-progress)? This INCREASES confidence.

4. **Authenticity Indicators**: Look for:
   - Raw materials being worked
   - Traditional/artisan tools
   - Workshop/studio environment
   - Progressive stages of creation
   - Unique, non-uniform finishing (hallmark of handmade)

5. **Red Flags**: Watch for:
   - Factory/industrial settings
   - Machine-produced uniformity
   - Stock photos or screen recordings
   - AI-generated content artifacts

Score the confidence from 0.0 to 1.0:
- 0.85+ : Strong evidence of authentic handmade process
- 0.60-0.84 : Some indicators but needs human review
- Below 0.60 : Insufficient evidence or red flags detected

Respond with ONLY valid JSON matching the required schema. No markdown, no explanations."""


def verify_with_gemini(keyframe_paths: List[str]) -> Dict[str, Any]:
    """
    Send keyframes to Gemini 2.5 Flash for verification analysis.
    Returns structured verification result.
    """
    api_key = os.getenv("GEMINI_API_KEY", "")

    if not api_key or api_key == "your-gemini-api-key":
        print("[Gemini] DEV MODE: Returning simulated verification result")
        return _dev_mock_result()

    try:
        import google.generativeai as genai

        genai.configure(api_key=api_key)
        model = genai.GenerativeModel("gemini-2.5-flash")

        # Prepare image parts
        parts = [VERIFICATION_PROMPT]
        for path in keyframe_paths:
            if os.path.exists(path):
                with open(path, "rb") as f:
                    image_data = f.read()
                parts.append({
                    "mime_type": "image/jpeg",
                    "data": base64.b64encode(image_data).decode("utf-8"),
                })

        # Generate response
        response = model.generate_content(
            parts,
            generation_config=genai.GenerationConfig(
                response_mime_type="application/json",
                temperature=0.1,
            ),
        )

        # Parse and validate response
        result = json.loads(response.text)
        return _validate_result(result)

    except json.JSONDecodeError as e:
        print(f"[Gemini] JSON parse error: {e}")
        return _error_result(f"Failed to parse Gemini response: {e}")
    except Exception as e:
        print(f"[Gemini] API error: {e}")
        raise  # Let Celery retry handle this


def _validate_result(result: Dict[str, Any]) -> Dict[str, Any]:
    """Validate and normalize the Gemini response against our schema."""
    validated = {
        "confidence_score": float(result.get("confidence_score", 0.0)),
        "brand_logos_detected": bool(result.get("brand_logos_detected", False)),
        "serial_markings_detected": bool(result.get("serial_markings_detected", False)),
        "serial_markings_text": result.get("serial_markings_text"),
        "maker_presence_detected": bool(result.get("maker_presence_detected", False)),
        "liveness_indicators": result.get("liveness_indicators", []),
        "craft_type": result.get("craft_type"),
        "authenticity_notes": result.get("authenticity_notes"),
    }

    # Clamp confidence score
    validated["confidence_score"] = max(0.0, min(1.0, validated["confidence_score"]))

    return validated


def _dev_mock_result() -> Dict[str, Any]:
    """Development mock result for testing without Gemini API."""
    import random
    return {
        "confidence_score": random.uniform(0.70, 0.95),
        "brand_logos_detected": False,
        "serial_markings_detected": random.choice([True, False]),
        "serial_markings_text": "#12/50" if random.random() > 0.5 else None,
        "maker_presence_detected": True,
        "liveness_indicators": ["hand_movement", "tool_usage", "work_in_progress"],
        "craft_type": random.choice(["pottery", "woodwork", "textile", "jewelry", "metalwork"]),
        "authenticity_notes": "DEV MODE: Simulated verification result",
    }


def _error_result(error_msg: str) -> Dict[str, Any]:
    """Return an error result that will route to NEEDS_REVIEW."""
    return {
        "confidence_score": 0.0,
        "brand_logos_detected": False,
        "serial_markings_detected": False,
        "maker_presence_detected": False,
        "liveness_indicators": [],
        "error": error_msg,
    }

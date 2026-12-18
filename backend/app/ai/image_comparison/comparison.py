"""SSIM-based photo comparison with best-effort ECC image alignment."""

from __future__ import annotations

import base64
import hashlib
import io

import cv2
import numpy as np
from PIL import Image, UnidentifiedImageError
from skimage.metrics import structural_similarity

MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_IMAGE_PIXELS = 24_000_000
MAX_DIMENSION = 1024
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}


class ImageValidationError(ValueError):
    """Invalid or unsupported image input."""


def _decode(content: bytes) -> tuple[np.ndarray, str]:
    if not content or len(content) > MAX_IMAGE_BYTES:
        raise ImageValidationError("Image must be non-empty and no larger than 10 MB")
    try:
        with Image.open(io.BytesIO(content)) as image:
            image_format = image.format
            width, height = image.size
            if image_format not in ALLOWED_FORMATS:
                raise ImageValidationError("Supported image formats are JPEG, PNG, and WebP")
            if width < 16 or height < 16 or width * height > MAX_IMAGE_PIXELS:
                raise ImageValidationError("Image dimensions are outside the supported range")
            image.verify()
    except (UnidentifiedImageError, OSError) as exc:
        raise ImageValidationError("The uploaded file is not a valid image") from exc
    decoded = cv2.imdecode(np.frombuffer(content, dtype=np.uint8), cv2.IMREAD_COLOR)
    if decoded is None:
        raise ImageValidationError("The uploaded image could not be decoded")
    return decoded, image_format


def _frame(image: np.ndarray, width: int, height: int) -> np.ndarray:
    scale = min(width / image.shape[1], height / image.shape[0])
    resized = cv2.resize(
        image,
        (max(1, round(image.shape[1] * scale)), max(1, round(image.shape[0] * scale))),
        interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_LINEAR,
    )
    canvas = np.zeros((height, width, 3), dtype=np.uint8)
    x = (width - resized.shape[1]) // 2
    y = (height - resized.shape[0]) // 2
    canvas[y:y + resized.shape[0], x:x + resized.shape[1]] = resized
    return canvas


def compare_images(
    before_bytes: bytes,
    after_bytes: bytes,
    before_mime: str | None = None,
    after_mime: str | None = None,
) -> dict:
    before, before_format = _decode(before_bytes)
    after, after_format = _decode(after_bytes)
    expected_formats = {
        "image/jpeg": "JPEG",
        "image/png": "PNG",
        "image/webp": "WEBP",
    }
    if before_mime and expected_formats.get(before_mime) != before_format:
        raise ImageValidationError("Before-image MIME type does not match its file contents")
    if after_mime and expected_formats.get(after_mime) != after_format:
        raise ImageValidationError("After-image MIME type does not match its file contents")
    width = min(MAX_DIMENSION, max(64, round(max(before.shape[1], after.shape[1]) / max(
        1, max(before.shape[1], after.shape[1], before.shape[0], after.shape[0])
    ) * MAX_DIMENSION)))
    height = min(MAX_DIMENSION, max(64, round(max(before.shape[0], after.shape[0]) / max(
        1, max(before.shape[1], after.shape[1], before.shape[0], after.shape[0])
    ) * MAX_DIMENSION)))
    before_frame = _frame(before, width, height)
    after_frame = _frame(after, width, height)
    before_gray = cv2.cvtColor(before_frame, cv2.COLOR_BGR2GRAY)
    after_gray = cv2.cvtColor(after_frame, cv2.COLOR_BGR2GRAY)
    alignment_succeeded = False
    warp = np.eye(2, 3, dtype=np.float32)
    try:
        criteria = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 35, 1e-5)
        _, warp = cv2.findTransformECC(
            before_gray, after_gray, warp, cv2.MOTION_EUCLIDEAN, criteria,
            inputMask=None, gaussFiltSize=5,
        )
        after_frame = cv2.warpAffine(
            after_frame, warp, (width, height),
            flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP,
            borderMode=cv2.BORDER_CONSTANT,
        )
        after_gray = cv2.cvtColor(after_frame, cv2.COLOR_BGR2GRAY)
        alignment_succeeded = True
    except cv2.error:
        pass

    similarity, diff = structural_similarity(
        before_gray, after_gray, data_range=255, full=True, win_size=7
    )
    similarity_score = round(float(np.clip(similarity, 0, 1) * 100), 2)
    changed_mask = cv2.GaussianBlur((diff < 0.88).astype(np.uint8) * 255, (5, 5), 0)
    changed_percent = float(np.count_nonzero(changed_mask) / changed_mask.size * 100)
    if similarity_score >= 92 and changed_percent < 5:
        change_level = "NO_SIGNIFICANT_CHANGE"
        summary = "No significant visual change was detected by the image comparison."
    elif similarity_score >= 72 or changed_percent < 28:
        change_level = "MINOR"
        summary = "Some visual differences were detected; lighting or camera position may contribute."
    else:
        change_level = "MAJOR"
        summary = "Substantial visual differences were detected; human review is recommended."

    heatmap = cv2.applyColorMap(changed_mask, cv2.COLORMAP_JET)
    overlay = cv2.addWeighted(after_frame, 0.62, heatmap, 0.38, 0)
    preview = cv2.resize(overlay, (min(384, width), min(384, height)), interpolation=cv2.INTER_AREA)
    ok, encoded = cv2.imencode(".jpg", preview, [cv2.IMWRITE_JPEG_QUALITY, 60])
    if not ok:
        raise RuntimeError("Could not encode the comparison visualization")
    return {
        "similarity_score": similarity_score,
        "change_level": change_level,
        "changed_areas_detected": bool(changed_percent >= 2.0),
        "changed_area_percent": round(changed_percent, 2),
        "analysis_summary": summary,
        "requires_manual_review": change_level != "NO_SIGNIFICANT_CHANGE",
        "alignment_succeeded": alignment_succeeded,
        "input_dimensions": {
            "before": {"width": int(before.shape[1]), "height": int(before.shape[0])},
            "after": {"width": int(after.shape[1]), "height": int(after.shape[0])},
        },
        "input_formats": {"before": before_format, "after": after_format},
        "image_references": {
            "before_sha256": hashlib.sha256(before_bytes).hexdigest(),
            "after_sha256": hashlib.sha256(after_bytes).hexdigest(),
        },
        "diff_image_base64": base64.b64encode(encoded.tobytes()).decode("ascii"),
        "disclaimer": (
            "Visual comparison is not proof of damage, causation, or responsibility. "
            "Lighting, camera angle, and image quality affect results; require manual review."
        ),
    }

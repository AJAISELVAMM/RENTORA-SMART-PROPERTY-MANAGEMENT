"""Local, rule-based agreement PDF extraction. No facts are generated."""

from __future__ import annotations

import re
from datetime import date, datetime

import pymupdf as fitz

MAX_PDF_PAGES = 30
MAX_OCR_PAGES = 10
MAX_OCR_PAGE_DIMENSION = 2400
MIN_TEXT_FOR_OCR = 80


class AgreementDocumentError(ValueError):
    """Safe client-facing document validation error."""


def _extract_text(content: bytes) -> tuple[str, bool, str | None]:
    try:
        document = fitz.open(stream=content, filetype="pdf")
    except Exception as exc:
        raise AgreementDocumentError("The uploaded file is not a readable PDF") from exc
    with document:
        if document.page_count == 0:
            raise AgreementDocumentError("The PDF has no pages")
        if document.page_count > MAX_PDF_PAGES:
            raise AgreementDocumentError(f"PDF cannot exceed {MAX_PDF_PAGES} pages")
        text = "\n".join(page.get_text("text") for page in document)
        if len(text.strip()) >= MIN_TEXT_FOR_OCR:
            return text, False, None
        try:
            import pytesseract
            from PIL import Image

            page_text = []
            for page in list(document)[:MAX_OCR_PAGES]:
                page_rect = page.rect
                scale = min(
                    1.7,
                    MAX_OCR_PAGE_DIMENSION / max(page_rect.width, page_rect.height, 1),
                )
                pixmap = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
                image = Image.frombytes("RGB", (pixmap.width, pixmap.height), pixmap.samples)
                page_text.append(pytesseract.image_to_string(image, timeout=15))
            ocr_text = "\n".join(page_text)
            if document.page_count > MAX_OCR_PAGES:
                ocr_warning = f"OCR was limited to the first {MAX_OCR_PAGES} pages"
            if ocr_text.strip():
                return ocr_text, True, ocr_warning
            return text, True, "OCR completed but no readable text was found"
        except Exception:
            return text, True, "Scanned PDF detected; OCR is unavailable or failed"


def _field(text: str, patterns: list[str]) -> str | None:
    for pattern in patterns:
        match = re.search(pattern, text, flags=re.IGNORECASE | re.MULTILINE)
        if match:
            value = re.split(r"[\n;|]", match.group(1), maxsplit=1)[0].strip(" \t:,-.")
            if value:
                return value[:300]
    return None


def _money(text: str, labels: str) -> float | None:
    value = _field(text, [
        rf"(?:{labels})\s*(?:is|of|:|-)?\s*(?:INR|Rs\.?|₹|\$)?\s*([\d,]+(?:\.\d{{1,2}})?)"
    ])
    if not value:
        return None
    try:
        amount = float(value.replace(",", ""))
        return amount if amount >= 0 else None
    except ValueError:
        return None


def _date(text: str, labels: str) -> str | None:
    value = _field(text, [rf"(?:{labels})\s*(?:is|on|:|-)?\s*([A-Za-z0-9 ,./-]{{6,30}})"])
    if not value:
        return None
    normalized = re.sub(r"(?<=\d)(st|nd|rd|th)\b", "", value, flags=re.IGNORECASE).strip()
    for fmt in (
        "%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%m/%d/%Y",
        "%d.%m.%Y", "%B %d, %Y", "%b %d, %Y", "%d %B %Y", "%d %b %Y",
    ):
        try:
            return datetime.strptime(normalized, fmt).date().isoformat()
        except ValueError:
            continue
    return None


def _clause(text: str, labels: str) -> str | None:
    value = _field(text, [rf"(?:{labels})\s*(?:is|are|:|-)?\s*(.{{1,500}})"])
    return value or None


def _agreement_type(text: str) -> str:
    lowered = text.lower()
    for needles, label in (
        (("hostel", "pay guest", "pg accommodation"), "PG / Hostel"),
        (("parking space", "parking agreement"), "Parking"),
        (("industrial", "factory premises"), "Industrial"),
        (("commercial", "office premises", "shop premises"), "Commercial"),
        (("residential", "dwelling", "house premises"), "Residential"),
    ):
        if any(needle in lowered for needle in needles):
            return label
    return "Other"


def analyze_pdf_bytes(content: bytes) -> dict:
    if not content or not content.startswith(b"%PDF-"):
        raise AgreementDocumentError("A valid PDF file is required")
    text, scanned, ocr_warning = _extract_text(content)
    if not text.strip() and not scanned:
        raise AgreementDocumentError("No readable text could be extracted from the PDF")

    fields = {
        "owner_name": _field(text, [r"(?:landlord|lessor|owner)(?:'s)?\s*(?:name)?\s*:\s*([^\n,;]+)"]),
        "tenant_name": _field(text, [r"(?:tenant|lessee|renter)(?:'s)?\s*(?:name)?\s*:\s*([^\n,;]+)"]),
        "property_address": _field(text, [r"(?:property|premises|rental)\s*address\s*:\s*([^\n;]+)"]),
        "monthly_rent": _money(text, r"(?:monthly\s+)?(?:rent|lease\s+amount)"),
        "security_deposit": _money(text, r"(?:refundable\s+)?security\s+deposit"),
        "start_date": _date(text, r"(?:agreement\s+)?(?:start|commencement|effective)\s+date"),
        "end_date": _date(text, r"(?:agreement\s+)?(?:end|expiry|expiration|termination)\s+date"),
        "rent_due_date": _field(text, [
            r"(?:rent\s+)?due\s+date\s*:\s*([^\n;]+)",
            r"rent\s+is\s+due\s+(?:on|by)\s+([^\n;]+)",
        ]),
        "notice_period": _field(text, [
            r"(?:notice\s+period|prior\s+notice)\s*:\s*([^\n;]+)",
            r"(\d{1,3}\s+days?)\s+(?:written\s+)?notice",
        ]),
        "maintenance_responsibilities": _clause(
            text, r"(?:maintenance\s+responsibilit(?:y|ies)|maintenance\s+and\s+repairs)"
        ),
        "renewal_conditions": _clause(text, r"(?:renewal\s+conditions|renewal|extension\s+of\s+term)"),
        "termination_conditions": _clause(text, r"(?:termination\s+conditions|termination|early\s+termination)"),
    }
    missing = [key for key, value in fields.items() if value is None]
    important_clauses = [
        {"clause": label, "excerpt": value}
        for label, value in (
            ("maintenance_responsibilities", fields["maintenance_responsibilities"]),
            ("renewal_conditions", fields["renewal_conditions"]),
            ("termination_conditions", fields["termination_conditions"]),
        ) if value
    ]
    review_terms = re.compile(
        r"\b(?:penalty|forfeit(?:ure)?|waiv(?:e|er)|unilateral|non-refundable|evict(?:ion)?)\b",
        re.IGNORECASE,
    )
    risk_clauses = []
    for match in review_terms.finditer(text):
        excerpt = text[max(0, match.start() - 90):min(len(text), match.end() + 150)]
        if not any(item["excerpt"] == excerpt for item in risk_clauses):
            risk_clauses.append({"type": "keyword_for_human_review", "excerpt": " ".join(excerpt.split())})
        if len(risk_clauses) == 5:
            break
    key_missing = {"monthly_rent", "start_date", "end_date", "security_deposit"}
    risk_level = "HIGH" if key_missing.issubset(missing) else (
        "MODERATE" if key_missing.intersection(missing) or risk_clauses else "LOW"
    )
    days_until_expiry = None
    if fields["end_date"]:
        try:
            days_until_expiry = (date.fromisoformat(fields["end_date"]) - date.today()).days
        except ValueError:
            pass
    summary_parts = []
    if fields["monthly_rent"] is not None:
        summary_parts.append(f"Monthly rent: {fields['monthly_rent']}.")
    if fields["security_deposit"] is not None:
        summary_parts.append(f"Security deposit: {fields['security_deposit']}.")
    if fields["start_date"]:
        summary_parts.append(f"Start date: {fields['start_date']}.")
    if fields["end_date"]:
        summary_parts.append(f"End date: {fields['end_date']}.")
    summary = " ".join(summary_parts) or "No key agreement details could be extracted."
    return {
        "agreement_type": _agreement_type(text),
        **fields,
        "risk_level": risk_level,
        "risk_observations": risk_clauses,
        "missing_information": missing,
        "important_clauses": important_clauses,
        "summary": summary,
        "expiry": {
            "end_date": fields["end_date"],
            "days_until_expiry": days_until_expiry,
        },
        "extraction_confidence": round(sum(value is not None for value in fields.values()) / len(fields), 2),
        "extraction_source": "ocr" if scanned else "embedded_text",
        "ocr_warning": ocr_warning,
        "scanned_pdf": scanned,
        "legal_advice": False,
        "disclaimer": "Informational extraction only; not legal advice or a determination of validity.",
    }

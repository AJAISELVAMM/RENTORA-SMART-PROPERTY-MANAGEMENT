from io import BytesIO
import os
import tempfile
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle


def _resolve_sig_file(path_or_ref: str | None, temp_files: list[str]) -> str | None:
    if not path_or_ref:
        return None
    if os.path.exists(path_or_ref):
        return path_or_ref
    try:
        from app.services.storage_service import read_stored_bytes
        raw = read_stored_bytes(path_or_ref)
        fd, tmp = tempfile.mkstemp(suffix=".png")
        with os.fdopen(fd, "wb") as handle:
            handle.write(raw)
        temp_files.append(tmp)
        return tmp
    except Exception:
        return None

def payment_receipt_pdf(receipt_number: str, owner: str, tenant: str, property_title: str, amount: str, method: str, date: str,
                        transaction_reference: str = "", payment_purpose: str = "Monthly Rent",
                        property_address: str = "", generated_at: str = "", owner_details: str = "",
                        billing_period: str = ""):
    buf = BytesIO()
    c = canvas.Canvas(buf)
    c.setTitle("Rentora Payment Acknowledgement")
    c.setFont("Helvetica-Bold", 18)
    c.drawString(72, 800, "RENTORA")
    c.setFont("Helvetica-Bold", 12)
    c.drawString(72, 775, "PAYMENT ACKNOWLEDGEMENT")
    c.setFont("Helvetica", 9)
    c.drawString(72, 758, "Application-generated acknowledgement; not a bank-issued receipt")

    y = 725
    rows = (
        ("Receipt number", receipt_number),
        ("Payment date", date),
        ("Billing month", billing_period or payment_purpose),
        ("Received from", tenant),
        ("Property", property_title),
        ("Property address", property_address or "-"),
        ("Payment purpose", payment_purpose),
        ("Amount received", f"INR {amount}"),
        ("Payment method", method),
        ("UTR / Reference", transaction_reference or "-"),
        ("Verification status", "VERIFIED BY OWNER"),
        ("Owner", owner),
        ("Owner details", owner_details or "-"),
        ("Generated timestamp", generated_at or "-"),
    )
    for label, value in rows:
        c.setFont("Helvetica-Bold", 9)
        c.drawString(72, y, f"{label}:")
        c.setFont("Helvetica", 9)
        c.drawString(180, y, str(value)[:80])
        y -= 22
    c.save()
    return buf.getvalue()


def rental_agreement_pdf(data: dict):
    """Generate a professional multi-page agreement draft."""
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title=data.get("title", "Rental Agreement"),
    )
    styles = getSampleStyleSheet()
    title = ParagraphStyle("AgreementTitle", parent=styles["Heading1"], alignment=1,
                            fontName="Helvetica-Bold", fontSize=15, leading=19, spaceAfter=8)
    heading = ParagraphStyle("ClauseHeading", parent=styles["Heading2"], fontName="Helvetica-Bold",
                             fontSize=10.5, leading=14, textColor=colors.HexColor("#1f2937"),
                             spaceBefore=8, spaceAfter=4)
    body = ParagraphStyle("AgreementBody", parent=styles["BodyText"], fontName="Helvetica",
                          fontSize=9.5, leading=14, textColor=colors.HexColor("#334155"),
                          spaceAfter=5)
    label = ParagraphStyle("Label", parent=body, fontName="Helvetica-Bold", fontSize=9)

    def page_number(canvas, document):
        canvas.saveState()
        canvas.setFont("Helvetica", 8)
        canvas.drawRightString(A4[0] - 18 * mm, 9 * mm,
                               f"Page {document.page}")
        canvas.drawString(18 * mm, 9 * mm, "DRAFT - Stamp duty, registration and execution requirements may apply")
        canvas.restoreState()

    story = [
        Paragraph(data.get("title", "RENTAL AGREEMENT").upper(), title),
        Paragraph("<b>DRAFT DOCUMENT - NOT LEGALLY VALID UNTIL THE REQUIRED EXECUTION PROCESS IS COMPLETED</b>", body),
        Spacer(1, 5),
    ]

    meta = [
        ("Unique Agreement ID", data.get("agreement_number", "-")),
        ("Agreement Ref", data.get("agreement_id", "-")),
        ("Agreement Date", data.get("agreement_date", "-")),
        ("Agreement Type", data.get("agreement_type", "Residential Rental Agreement")),
        ("Rental Duration", f"{data.get('rental_duration_months', '-')} months" if data.get("rental_duration_months") else "-"),
        ("Agreement Start Date", data.get("start_date", "-")),
        ("Agreement End Date", data.get("end_date", "-")),
    ]
    meta_table = Table([[Paragraph(f"<b>{k}</b>", label), Paragraph(str(v), body)] for k, v in meta],
                       colWidths=[42 * mm, 128 * mm])
    meta_table.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#cbd5e1")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f1f5f9")),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
        ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story += [meta_table, Spacer(1, 8)]

    owner_contact = " | ".join(x for x in [data.get("owner_email"), data.get("owner_phone")] if x) or "-"
    tenant_contact = " | ".join(x for x in [data.get("tenant_email"), data.get("tenant_phone")] if x) or "-"
    clauses = data.get("clauses") if isinstance(data.get("clauses"), list) else []
    extra_clauses = "<br/>".join(f"- {c}" for c in clauses) if clauses else ""
    additional_conditions = data.get("additional_terms") or data.get("additional_conditions") or extra_clauses or "Standard rental terms apply."
    sections = [
        ("1. PARTIES TO THE AGREEMENT",
         f"This rental agreement is made between <b>{data.get('owner_name', '-')}</b> (Owner Contact: {owner_contact}), "
         f"and <b>{data.get('tenant_name', '-')}</b> (Tenant Contact: {tenant_contact})."),
        ("2. DESCRIPTION OF THE PROPERTY",
         f"Property Name: <b>{data.get('property_name', '-')}</b><br/>"
         f"Property Address: {data.get('property_address', '-')} (Property type: {data.get('property_type', '-')}; "
         f"rooms/BHK: {data.get('rooms', '-')}; furnishing: {data.get('furnishing', '-')})."),
        ("3. TERM OF TENANCY",
         f"Duration: {data.get('rental_duration_months', '-')} months. "
         f"The tenancy commences on {data.get('start_date', '-')} and expires on {data.get('end_date', '-')}."),
        ("4. MONTHLY RENT & DUE DATE",
         f"The monthly rent is INR {data.get('monthly_rent', '0')}, payable on or before "
         f"the {data.get('rent_due_day', '5')}th day of each month."),
        ("5. SECURITY DEPOSIT",
         f"A refundable security deposit of INR {data.get('security_deposit', '0')} shall be maintained."),
        ("6. PAYMENT TERMS AND OTHER CHARGES",
         f"Payment terms: {data.get('payment_terms') or data.get('payment_method', 'UPI / Bank Transfer to Owner configured account')}. "
         f"Late payment conditions: {data.get('late_payment_conditions', 'As mutually agreed')}. "
         f"Maintenance charges: {data.get('maintenance_charges', '-')}. Utility charges: {data.get('utility_charges', '-')}. "
         f"Rent revision terms: {data.get('rent_revision_terms', 'As mutually agreed and applicable')}."),
        ("7. OCCUPANCY AND PERMITTED USE",
         f"Adults: {data.get('adult_count', '0')}; children: {data.get('child_count', '0')}; "
         f"total occupants: {data.get('total_occupants', '0')}. Permitted use: "
         f"{data.get('permitted_usage', 'Residential use')}."),
        ("8. MAINTENANCE AND PROPERTY CARE",
         f"Maintenance responsibilities: {data.get('maintenance_responsibility', 'As agreed')}. "
         f"Utility responsibility: {data.get('utility_responsibility', 'As agreed')}. "
         f"Property damage conditions: {data.get('property_damage_conditions', 'As agreed')}."),
        ("9. NOTICE PERIOD, RENEWAL AND TERMINATION",
         f"Notice period: {data.get('notice_period_days') or data.get('notice_period', '60')} days. Renewal conditions: "
         f"{data.get('renewal_conditions', 'As mutually agreed')}. Termination conditions: "
         f"{data.get('termination_conditions', 'As mutually agreed')}."),
        ("10. SUBLETTING, GUESTS AND INSPECTION",
         f"Subletting: {data.get('subletting_conditions', 'Not permitted without written consent')}. "
         f"Guest rules: {data.get('guest_rules', 'As mutually agreed')}. "
         f"Inspection conditions: {data.get('inspection_conditions', 'With reasonable prior notice')}."),
        ("11. DISPUTE RESOLUTION",
         data.get("dispute_resolution", "The parties shall first attempt amicable resolution and may then use applicable legal remedies.")),
        ("12. OTHER AGREED CONDITIONS",
         additional_conditions),
    ]
    for heading_text, text in sections:
        story += [Paragraph(heading_text, heading), Paragraph(text, body)]

    temp_files: list[str] = []
    owner_sig = _resolve_sig_file(data.get("owner_signature_path"), temp_files)
    tenant_sig = _resolve_sig_file(data.get("tenant_signature_path"), temp_files)
    story += [
        Spacer(1, 12),
        Table([
            [Paragraph("<b>OWNER SIGNATURE</b>", label), Paragraph("<b>TENANT SIGNATURE</b>", label)],
            [Paragraph(
                (f'<img src="{owner_sig}" width="70" height="28"/><br/>'
                 if owner_sig and os.path.exists(owner_sig) else
                 "Signature: __________________<br/>")
                + f"Name: {data.get('owner_name', '____________________')}<br/>Date: {data.get('owner_signed_at', '____________________')}",
                body),
             Paragraph(
                (f'<img src="{tenant_sig}" width="70" height="28"/><br/>'
                 if tenant_sig and os.path.exists(tenant_sig) else
                 "Signature: __________________<br/>")
                + f"Name: {data.get('tenant_name', '____________________')}<br/>Date: {data.get('tenant_signed_at', '____________________')}",
                body)],
        ], colWidths=[85 * mm, 85 * mm], style=TableStyle([
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#94a3b8")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("TOPPADDING", (0, 0), (-1, -1), 8),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
        ])),
        Spacer(1, 10),
        Paragraph("WITNESSES", heading),
        Table([
            [Paragraph("<b>Witness 1</b>", label), Paragraph("<b>Witness 2</b>", label)],
            [Paragraph("Name: ____________________<br/>Address: __________________<br/>Signature: __________________", body),
             Paragraph("Name: ____________________<br/>Address: __________________<br/>Signature: __________________", body)],
        ], colWidths=[85 * mm, 85 * mm], style=TableStyle([
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#94a3b8")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("TOPPADDING", (0, 0), (-1, -1), 8),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
        ])),
        Spacer(1, 8),
        Paragraph(
            f"<b>Document integrity SHA-256:</b> {data.get('document_hash', 'Generated after both parties sign')}",
            body),
    ]

    try:
        doc.build(story, onFirstPage=page_number, onLaterPages=page_number)
    finally:
        for tmp in temp_files:
            try:
                os.unlink(tmp)
            except OSError:
                pass
    return buf.getvalue()


def sale_agreement_pdf(data: dict):
    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4,
                            leftMargin=18 * mm, rightMargin=18 * mm,
                            topMargin=16 * mm, bottomMargin=16 * mm,
                            title="Sale Agreement")
    styles = getSampleStyleSheet()
    title = ParagraphStyle("SaleTitle", parent=styles["Heading1"], alignment=1,
                            fontName="Helvetica-Bold", fontSize=15, leading=19)
    heading = ParagraphStyle("SaleHeading", parent=styles["Heading2"],
                             fontName="Helvetica-Bold", fontSize=10.5, leading=14)
    body = ParagraphStyle("SaleBody", parent=styles["BodyText"],
                          fontName="Helvetica", fontSize=9.5, leading=14)

    def page_number(canvas, document):
        canvas.saveState()
        canvas.setFont("Helvetica", 8)
        canvas.drawRightString(A4[0] - 18 * mm, 9 * mm, f"Page {document.page}")
        canvas.drawString(18 * mm, 9 * mm, "INTERNAL DRAFT - Stamp duty, statutory e-sign and Sub-Registrar registration apply")
        canvas.restoreState()

    story = [
        Paragraph("RESIDENTIAL / COMMERCIAL PROPERTY SALE AGREEMENT", title),
        Paragraph(
            "<b>LEGAL NOTICE:</b> This document and any finger-drawn signature captured within Rentora are internal "
            "platform records only. Finger-drawn signature images are not legally certified digital signatures. "
            "Formal legal execution requires applicable Indian stamp duty, recognized e-signature/physical execution, "
            "and registration at the jurisdictional Sub-Registrar Office.",
            body,
        ),
        Spacer(1, 8),
    ]
    sections = [
        ("1. AGREEMENT DETAILS",
         f"Unique Agreement ID: <b>{data.get('agreement_number', '-')}</b> (Ref: {data.get('agreement_id', '-')}). "
         f"Agreement Date: {data.get('agreement_date', '-')}. Version: {data.get('version', 1)}."),
        ("2. SELLER / OWNER DETAILS",
         f"Name: {data.get('seller_name', '-')}. Email: {data.get('seller_email', '-')}. "
         f"Phone: {data.get('seller_phone', '-')}. Address: {data.get('seller_address', '-')}."),
        ("3. BUYER DETAILS",
         f"Name: {data.get('buyer_name', '-')}. Email: {data.get('buyer_email', '-')}. "
         f"Phone: {data.get('buyer_phone', '-')}. Address: {data.get('buyer_address', '-')}."),
        ("4. PROPERTY DETAILS & ADDRESS",
         f"Property: <b>{data.get('property_title', '-')}</b> ({data.get('property_type', '-')}, "
         f"Area: {data.get('property_area', '-')} sq.ft). "
         f"Address: {data.get('property_address', '-')}. "
         f"Description: {data.get('property_description', '-')}"),
        ("5. SALE PRICE, PAYMENT METHOD & SCHEDULE",
         f"Final Purchase Price: <b>INR {data.get('sale_price', '0')}</b>. "
         f"Advance Amount: INR {data.get('advance_amount', '0')}. "
         f"Remaining Balance: INR {data.get('remaining_balance', '0')}. "
         f"Payment Method: {data.get('payment_method', '-')}. "
         f"Payment Schedule: {data.get('payment_schedule', '-')}."),
        ("6. REGISTRATION & POSSESSION TIMELINE",
         f"Expected Registration Date: {data.get('expected_registration_date') or data.get('expected_completion_date') or '-'}. "
         f"Expected Possession Date: {data.get('expected_possession_date', '-')}. "
         f"Possession/Handover Terms: {data.get('possession_terms', 'Upon completed payment and Sub-Registrar registration')}."),
        ("7. SELLER & BUYER RESPONSIBILITIES",
         f"Seller responsibilities: {data.get('seller_responsibilities', 'Deliver clear title, tax receipts, and peaceful possession upon agreed milestones')}. "
         f"Buyer responsibilities: {data.get('buyer_responsibilities', 'Remit agreed advance/balance on schedule and cooperate for registration')}."),
        ("8. CANCELLATION AND REFUND",
         data.get("cancellation_refund", "Any termination or refund terms must be mutually recorded in writing.")),
        ("9. DISPUTE RESOLUTION",
         data.get("dispute_resolution", "Disputes shall first be resolved amicably before seeking civil remedies.")),
        ("10. ADDITIONAL TERMS & CONDITIONS",
         data.get("additional_terms", "None")),
    ]
    for heading_text, text in sections:
        story.extend([Paragraph(heading_text, heading), Paragraph(str(text), body)])
    temp_files: list[str] = []
    seller_sig = _resolve_sig_file(data.get("seller_signature_path"), temp_files)
    buyer_sig = _resolve_sig_file(data.get("buyer_signature_path"), temp_files)
    story.extend([
        Spacer(1, 12),
        Table([
            [Paragraph("<b>SELLER SIGNATURE</b>", body), Paragraph("<b>BUYER SIGNATURE</b>", body)],
            [Paragraph(
                (f'<img src="{seller_sig}" width="70" height="28"/><br/>'
                 if seller_sig and os.path.exists(seller_sig) else "Signature: __________________<br/>")
                + f"Name: {data.get('seller_name', '____________________')}<br/>Date: {data.get('seller_signed_at', '____________________')}",
                body),
             Paragraph(
                (f'<img src="{buyer_sig}" width="70" height="28"/><br/>'
                 if buyer_sig and os.path.exists(buyer_sig) else "Signature: __________________<br/>")
                + f"Name: {data.get('buyer_name', '____________________')}<br/>Date: {data.get('buyer_signed_at', '____________________')}",
                body)],
        ], colWidths=[85 * mm, 85 * mm], style=TableStyle([
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#94a3b8")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("TOPPADDING", (0, 0), (-1, -1), 8),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
        ])),
        Spacer(1, 10),
        Paragraph("Document integrity: SHA-256 hash is recorded after both parties complete signing.", body),
        Paragraph(f"<b>SHA-256:</b> {data.get('document_hash', 'Generated after both parties sign')}", body),
    ])
    try:
        doc.build(story, onFirstPage=page_number, onLaterPages=page_number)
    finally:
        for tmp in temp_files:
            try:
                os.unlink(tmp)
            except OSError:
                pass
    return buf.getvalue()

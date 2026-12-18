"""Add complete property purchase workflow tables, columns, and RLS policies.

Revision ID: 0013
Revises: 0012
"""
from alembic import op
import sqlalchemy as sa


revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None

ADMIN = "public.rentora_is_admin()"
UID = "auth.uid()::text"


def upgrade():
    op.create_table(
        "purchase_requests",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("enquiry_id", sa.String(36), sa.ForeignKey("enquiries.id", ondelete="SET NULL"), nullable=True),
        sa.Column("property_id", sa.String(36), sa.ForeignKey("properties.id"), nullable=False),
        sa.Column("buyer_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("owner_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("sale_transaction_id", sa.String(36), sa.ForeignKey("sale_transactions.id", ondelete="SET NULL"), nullable=True),
        sa.Column("sale_agreement_id", sa.String(36), sa.ForeignKey("sale_agreements.id", ondelete="SET NULL"), nullable=True),
        sa.Column("offered_price", sa.Numeric(14, 2), nullable=False),
        sa.Column("current_agreed_price", sa.Numeric(14, 2), nullable=True),
        sa.Column("payment_method", sa.String(30), nullable=False, server_default="FULL_PAYMENT"),
        sa.Column("expected_purchase_date", sa.Date(), nullable=True),
        sa.Column("buyer_message", sa.Text(), nullable=True),
        sa.Column("owner_notes", sa.Text(), nullable=True),
        sa.Column("status", sa.String(40), nullable=False, server_default="PURCHASE_REQUESTED"),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("offered_price > 0", name="ck_purchase_requests_offered_price_positive"),
    )
    op.create_index("ix_purchase_requests_enquiry_id", "purchase_requests", ["enquiry_id"])
    op.create_index("ix_purchase_requests_property_id", "purchase_requests", ["property_id"])
    op.create_index("ix_purchase_requests_buyer_id", "purchase_requests", ["buyer_id"])
    op.create_index("ix_purchase_requests_owner_id", "purchase_requests", ["owner_id"])
    op.create_index("ix_purchase_requests_status", "purchase_requests", ["status"])

    op.add_column("sale_agreements", sa.Column("purchase_request_id", sa.String(36), sa.ForeignKey("purchase_requests.id", ondelete="SET NULL"), nullable=True))
    op.add_column("sale_agreements", sa.Column("terms_version", sa.Integer(), nullable=True))
    op.add_column("sale_agreements", sa.Column("buyer_approved", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("sale_agreements", sa.Column("buyer_approved_at", sa.DateTime(), nullable=True))
    op.create_index("ix_sale_agreements_purchase_request_id", "sale_agreements", ["purchase_request_id"])

    op.create_table(
        "purchase_negotiations",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("purchase_request_id", sa.String(36), sa.ForeignKey("purchase_requests.id", ondelete="CASCADE"), nullable=False),
        sa.Column("proposed_by", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("proposer_role", sa.String(20), nullable=False),
        sa.Column("proposed_price", sa.Numeric(14, 2), nullable=False),
        sa.Column("message", sa.Text(), nullable=True),
        sa.Column("decision", sa.String(30), nullable=False, server_default="OFFER"),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("proposed_price > 0", name="ck_purchase_negotiations_price_positive"),
    )
    op.create_index("ix_purchase_negotiations_purchase_request_id", "purchase_negotiations", ["purchase_request_id"])

    op.create_table(
        "purchase_terms",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("purchase_request_id", sa.String(36), sa.ForeignKey("purchase_requests.id", ondelete="CASCADE"), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("final_price", sa.Numeric(14, 2), nullable=False),
        sa.Column("advance_amount", sa.Numeric(14, 2), nullable=False, server_default="0"),
        sa.Column("remaining_balance", sa.Numeric(14, 2), nullable=False, server_default="0"),
        sa.Column("payment_method", sa.String(30), nullable=False, server_default="FULL_PAYMENT"),
        sa.Column("payment_schedule", sa.Text(), nullable=False),
        sa.Column("expected_registration_date", sa.Date(), nullable=False),
        sa.Column("expected_possession_date", sa.Date(), nullable=False),
        sa.Column("additional_terms", sa.Text(), nullable=True),
        sa.Column("buyer_confirmed", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("buyer_confirmed_at", sa.DateTime(), nullable=True),
        sa.Column("owner_confirmed", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("owner_confirmed_at", sa.DateTime(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_by", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("purchase_request_id", "version", name="uq_purchase_terms_version"),
        sa.CheckConstraint("version > 0", name="ck_purchase_terms_version_positive"),
        sa.CheckConstraint("final_price > 0", name="ck_purchase_terms_final_price_positive"),
        sa.CheckConstraint("advance_amount >= 0", name="ck_purchase_terms_advance_nonnegative"),
        sa.CheckConstraint("remaining_balance >= 0", name="ck_purchase_terms_balance_nonnegative"),
    )
    op.create_index("ix_purchase_terms_purchase_request_id", "purchase_terms", ["purchase_request_id"])

    op.create_table(
        "sale_agreement_versions",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("sale_agreement_id", sa.String(36), sa.ForeignKey("sale_agreements.id", ondelete="CASCADE"), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("agreement_number", sa.String(100), nullable=False),
        sa.Column("structured_terms", sa.JSON(), nullable=False),
        sa.Column("document_path", sa.Text(), nullable=False),
        sa.Column("document_hash", sa.String(64), nullable=True),
        sa.Column("change_notes", sa.Text(), nullable=True),
        sa.Column("created_by", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("sale_agreement_id", "version", name="uq_sale_agreement_version"),
        sa.CheckConstraint("version > 0", name="ck_sale_agreement_versions_positive"),
    )
    op.create_index("ix_sale_agreement_versions_sale_agreement_id", "sale_agreement_versions", ["sale_agreement_id"])

    op.create_table(
        "property_payments",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("purchase_request_id", sa.String(36), sa.ForeignKey("purchase_requests.id", ondelete="CASCADE"), nullable=False),
        sa.Column("property_id", sa.String(36), sa.ForeignKey("properties.id"), nullable=False),
        sa.Column("buyer_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("owner_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("payment_stage", sa.String(20), nullable=False, server_default="ADVANCE"),
        sa.Column("amount", sa.Numeric(14, 2), nullable=False),
        sa.Column("payment_method", sa.String(30), nullable=False, server_default="UPI"),
        sa.Column("utr_reference", sa.String(200), nullable=True),
        sa.Column("payment_date", sa.Date(), nullable=True),
        sa.Column("screenshot_path", sa.Text(), nullable=True),
        sa.Column("status", sa.String(30), nullable=False, server_default="PENDING_VERIFICATION"),
        sa.Column("verification_remarks", sa.Text(), nullable=True),
        sa.Column("verified_by", sa.String(36), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("verified_at", sa.DateTime(), nullable=True),
        sa.Column("receipt_number", sa.String(100), unique=True, nullable=True),
        sa.Column("receipt_pdf_path", sa.Text(), nullable=True),
        sa.Column("loan_bank_name", sa.String(200), nullable=True),
        sa.Column("loan_application_status", sa.String(40), nullable=True),
        sa.Column("loan_disbursed_amount", sa.Numeric(14, 2), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("amount > 0", name="ck_property_payments_amount_positive"),
        sa.CheckConstraint("loan_disbursed_amount IS NULL OR loan_disbursed_amount >= 0", name="ck_property_payments_loan_nonnegative"),
    )
    op.create_index("ix_property_payments_purchase_request_id", "property_payments", ["purchase_request_id"])
    op.create_index("ix_property_payments_property_id", "property_payments", ["property_id"])
    op.create_index("ix_property_payments_buyer_id", "property_payments", ["buyer_id"])
    op.create_index("ix_property_payments_owner_id", "property_payments", ["owner_id"])
    op.create_index("ix_property_payments_status", "property_payments", ["status"])

    op.create_table(
        "registration_records",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("purchase_request_id", sa.String(36), sa.ForeignKey("purchase_requests.id", ondelete="CASCADE"), unique=True, nullable=False),
        sa.Column("property_id", sa.String(36), sa.ForeignKey("properties.id"), nullable=False),
        sa.Column("sale_deed_status", sa.String(40), nullable=False, server_default="NOT_STARTED"),
        sa.Column("appointment_date", sa.Date(), nullable=True),
        sa.Column("registration_status", sa.String(40), nullable=False, server_default="REGISTRATION_PENDING"),
        sa.Column("registration_office", sa.String(255), nullable=True),
        sa.Column("registration_reference_number", sa.String(120), nullable=True),
        sa.Column("proof_document_path", sa.Text(), nullable=True),
        sa.Column("proof_file_name", sa.String(255), nullable=True),
        sa.Column("updated_by", sa.String(36), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_registration_records_property_id", "registration_records", ["property_id"])
    op.create_index("ix_registration_records_status", "registration_records", ["registration_status"])

    op.create_table(
        "possession_handover",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("purchase_request_id", sa.String(36), sa.ForeignKey("purchase_requests.id", ondelete="CASCADE"), unique=True, nullable=False),
        sa.Column("property_id", sa.String(36), sa.ForeignKey("properties.id"), nullable=False),
        sa.Column("handover_date", sa.Date(), nullable=True),
        sa.Column("owner_confirmed", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("owner_confirmed_at", sa.DateTime(), nullable=True),
        sa.Column("owner_remarks", sa.Text(), nullable=True),
        sa.Column("buyer_confirmed", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("buyer_confirmed_at", sa.DateTime(), nullable=True),
        sa.Column("buyer_remarks", sa.Text(), nullable=True),
        sa.Column("status", sa.String(30), nullable=False, server_default="POSSESSION_PENDING"),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_possession_handover_property_id", "possession_handover", ["property_id"])
    op.create_index("ix_possession_handover_status", "possession_handover", ["status"])

    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        new_tables = (
            "purchase_requests",
            "purchase_negotiations",
            "purchase_terms",
            "sale_agreement_versions",
            "property_payments",
            "registration_records",
            "possession_handover",
        )
        for t in new_tables:
            op.execute(f"ALTER TABLE public.{t} ENABLE ROW LEVEL SECURITY")
            op.execute(f"REVOKE ALL ON TABLE public.{t} FROM anon")

        op.execute(
            f"CREATE POLICY rentora_purchase_requests_read ON public.purchase_requests FOR SELECT TO authenticated USING ({UID} IN (buyer_id, owner_id) OR {ADMIN})"
        )
        op.execute(
            f"CREATE POLICY rentora_purchase_negotiations_read ON public.purchase_negotiations FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.purchase_requests pr WHERE pr.id = purchase_negotiations.purchase_request_id AND {UID} IN (pr.buyer_id, pr.owner_id)) OR {ADMIN})"
        )
        op.execute(
            f"CREATE POLICY rentora_purchase_terms_read ON public.purchase_terms FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.purchase_requests pr WHERE pr.id = purchase_terms.purchase_request_id AND {UID} IN (pr.buyer_id, pr.owner_id)) OR {ADMIN})"
        )
        op.execute(
            f"CREATE POLICY rentora_sale_agreement_versions_read ON public.sale_agreement_versions FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.sale_agreements sa WHERE sa.id = sale_agreement_versions.sale_agreement_id AND {UID} IN (sa.seller_id, sa.buyer_id)) OR {ADMIN})"
        )
        op.execute(
            f"CREATE POLICY rentora_property_payments_read ON public.property_payments FOR SELECT TO authenticated USING ({UID} IN (buyer_id, owner_id) OR {ADMIN})"
        )
        op.execute(
            f"CREATE POLICY rentora_registration_records_read ON public.registration_records FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.purchase_requests pr WHERE pr.id = registration_records.purchase_request_id AND {UID} IN (pr.buyer_id, pr.owner_id)) OR {ADMIN})"
        )
        op.execute(
            f"CREATE POLICY rentora_possession_handover_read ON public.possession_handover FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.purchase_requests pr WHERE pr.id = possession_handover.purchase_request_id AND {UID} IN (pr.buyer_id, pr.owner_id)) OR {ADMIN})"
        )


def downgrade():
    op.drop_table("possession_handover")
    op.drop_table("registration_records")
    op.drop_table("property_payments")
    op.drop_table("sale_agreement_versions")
    op.drop_table("purchase_terms")
    op.drop_table("purchase_negotiations")
    op.drop_index("ix_sale_agreements_purchase_request_id", table_name="sale_agreements")
    op.drop_column("sale_agreements", "buyer_approved_at")
    op.drop_column("sale_agreements", "buyer_approved")
    op.drop_column("sale_agreements", "terms_version")
    op.drop_column("sale_agreements", "purchase_request_id")
    op.drop_table("purchase_requests")

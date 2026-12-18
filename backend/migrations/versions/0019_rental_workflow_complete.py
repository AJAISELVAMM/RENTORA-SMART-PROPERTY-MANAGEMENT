"""Add rental_requests, rent_billing_records, and rental workflow columns with RLS policies.

Revision ID: 0019
Revises: 0018
Create Date: 2026-12-17
"""

from alembic import op
import sqlalchemy as sa


revision = "0019"
down_revision = "0018"
branch_labels = None
depends_on = None

ADMIN = "public.rentora_is_admin()"
UID = "auth.uid()::text"


def upgrade():
    op.create_table(
        "rental_requests",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("property_id", sa.String(36), sa.ForeignKey("properties.id"), nullable=False),
        sa.Column("owner_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("tenant_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("visit_request_id", sa.String(36), sa.ForeignKey("enquiries.id", ondelete="SET NULL"), nullable=True),
        sa.Column("rental_contract_id", sa.String(36), sa.ForeignKey("rental_contracts.id", ondelete="SET NULL"), nullable=True),
        sa.Column("rental_agreement_id", sa.String(36), sa.ForeignKey("rental_agreements.id", ondelete="SET NULL"), nullable=True),
        sa.Column("requested_rent", sa.Numeric(14, 2), nullable=False),
        sa.Column("security_deposit", sa.Numeric(14, 2), nullable=False, server_default="0"),
        sa.Column("rental_duration_months", sa.Integer(), nullable=False, server_default="11"),
        sa.Column("expected_move_in_date", sa.Date(), nullable=False),
        sa.Column("rent_due_day", sa.Integer(), nullable=False, server_default="5"),
        sa.Column("additional_message", sa.Text(), nullable=True),
        sa.Column("owner_notes", sa.Text(), nullable=True),
        sa.Column("rejection_reason", sa.Text(), nullable=True),
        sa.Column("status", sa.String(30), nullable=False, server_default="PENDING"),
        sa.Column("terms_version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("owner_responded_at", sa.DateTime(), nullable=True),
        sa.Column("tenant_responded_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("requested_rent > 0", name="ck_rental_requests_rent_positive"),
        sa.CheckConstraint("security_deposit >= 0", name="ck_rental_requests_deposit_nonnegative"),
        sa.CheckConstraint("rental_duration_months > 0", name="ck_rental_requests_duration_positive"),
        sa.CheckConstraint("rent_due_day BETWEEN 1 AND 28", name="ck_rental_requests_due_day_range"),
        sa.CheckConstraint("terms_version > 0", name="ck_rental_requests_terms_version_positive"),
    )
    op.create_index("ix_rental_requests_property_id", "rental_requests", ["property_id"])
    op.create_index("ix_rental_requests_owner_id", "rental_requests", ["owner_id"])
    op.create_index("ix_rental_requests_tenant_id", "rental_requests", ["tenant_id"])
    op.create_index("ix_rental_requests_visit_request_id", "rental_requests", ["visit_request_id"])
    op.create_index("ix_rental_requests_rental_contract_id", "rental_requests", ["rental_contract_id"])
    op.create_index("ix_rental_requests_rental_agreement_id", "rental_requests", ["rental_agreement_id"])
    op.create_index("ix_rental_requests_status", "rental_requests", ["status"])

    op.create_table(
        "rent_billing_records",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("rental_contract_id", sa.String(36), sa.ForeignKey("rental_contracts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("rental_agreement_id", sa.String(36), sa.ForeignKey("rental_agreements.id", ondelete="SET NULL"), nullable=True),
        sa.Column("property_id", sa.String(36), sa.ForeignKey("properties.id"), nullable=False),
        sa.Column("owner_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("tenant_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("billing_period", sa.String(7), nullable=False),
        sa.Column("billing_month_label", sa.String(40), nullable=False),
        sa.Column("due_date", sa.Date(), nullable=False),
        sa.Column("rent_amount", sa.Numeric(14, 2), nullable=False),
        sa.Column("late_fee", sa.Numeric(14, 2), nullable=False, server_default="0"),
        sa.Column("total_amount", sa.Numeric(14, 2), nullable=False),
        sa.Column("paid_amount", sa.Numeric(14, 2), nullable=False, server_default="0"),
        sa.Column("outstanding_amount", sa.Numeric(14, 2), nullable=False),
        sa.Column("billing_status", sa.String(20), nullable=False, server_default="PENDING"),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("rental_contract_id", "billing_period", name="uq_rent_billing_contract_period"),
        sa.CheckConstraint("rent_amount >= 0", name="ck_rent_billing_rent_nonnegative"),
        sa.CheckConstraint("late_fee >= 0", name="ck_rent_billing_late_fee_nonnegative"),
        sa.CheckConstraint("total_amount >= 0", name="ck_rent_billing_total_nonnegative"),
        sa.CheckConstraint("paid_amount >= 0", name="ck_rent_billing_paid_nonnegative"),
        sa.CheckConstraint("outstanding_amount >= 0", name="ck_rent_billing_outstanding_nonnegative"),
    )
    op.create_index("ix_rent_billing_records_rental_contract_id", "rent_billing_records", ["rental_contract_id"])
    op.create_index("ix_rent_billing_records_rental_agreement_id", "rent_billing_records", ["rental_agreement_id"])
    op.create_index("ix_rent_billing_records_property_id", "rent_billing_records", ["property_id"])
    op.create_index("ix_rent_billing_records_owner_id", "rent_billing_records", ["owner_id"])
    op.create_index("ix_rent_billing_records_tenant_id", "rent_billing_records", ["tenant_id"])
    op.create_index("ix_rent_billing_records_billing_period", "rent_billing_records", ["billing_period"])
    op.create_index("ix_rent_billing_records_due_date", "rent_billing_records", ["due_date"])
    op.create_index("ix_rent_billing_records_billing_status", "rent_billing_records", ["billing_status"])

    op.add_column(
        "rental_contracts",
        sa.Column("rental_request_id", sa.String(36), sa.ForeignKey("rental_requests.id", ondelete="SET NULL"), nullable=True),
    )
    op.add_column(
        "rental_contracts",
        sa.Column("rental_duration_months", sa.Integer(), nullable=True),
    )
    op.create_index("ix_rental_contracts_rental_request_id", "rental_contracts", ["rental_request_id"])

    op.add_column(
        "payments",
        sa.Column("rental_agreement_id", sa.String(36), sa.ForeignKey("rental_agreements.id", ondelete="SET NULL"), nullable=True),
    )
    op.add_column(
        "payments",
        sa.Column("billing_record_id", sa.String(36), sa.ForeignKey("rent_billing_records.id", ondelete="SET NULL"), nullable=True),
    )
    op.add_column(
        "payments",
        sa.Column("billing_period", sa.String(20), nullable=True),
    )
    op.add_column(
        "payments",
        sa.Column("rent_amount", sa.Numeric(14, 2), nullable=True),
    )
    op.add_column(
        "payments",
        sa.Column("late_fee", sa.Numeric(14, 2), nullable=False, server_default="0"),
    )
    op.create_index("ix_payments_rental_agreement_id", "payments", ["rental_agreement_id"])
    op.create_index("ix_payments_billing_record_id", "payments", ["billing_record_id"])
    op.create_index("ix_payments_billing_period", "payments", ["billing_period"])

    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        for table in ("rental_requests", "rent_billing_records"):
            op.execute(f"ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY")
            op.execute(f"REVOKE ALL ON TABLE public.{table} FROM PUBLIC, anon, authenticated")
            op.execute(f"GRANT SELECT ON TABLE public.{table} TO authenticated")
            op.execute(f"GRANT ALL PRIVILEGES ON TABLE public.{table} TO service_role")

        op.execute(
            f"CREATE POLICY rentora_rental_requests_read ON public.rental_requests "
            f"FOR SELECT TO authenticated USING ({UID} IN (owner_id, tenant_id) OR {ADMIN})"
        )
        op.execute(
            f"CREATE POLICY rentora_rent_billing_records_read ON public.rent_billing_records "
            f"FOR SELECT TO authenticated USING ({UID} IN (owner_id, tenant_id) OR {ADMIN})"
        )
        # Re-grant SELECT on new columns of payments & rental_contracts to authenticated
        op.execute("GRANT SELECT (rental_agreement_id, billing_record_id, billing_period, rent_amount, late_fee) ON TABLE public.payments TO authenticated")
        op.execute("GRANT ALL PRIVILEGES ON TABLE public.payments TO service_role")
        op.execute("GRANT ALL PRIVILEGES ON TABLE public.rental_contracts TO service_role")


def downgrade():
    op.drop_index("ix_payments_billing_period", table_name="payments")
    op.drop_index("ix_payments_billing_record_id", table_name="payments")
    op.drop_index("ix_payments_rental_agreement_id", table_name="payments")
    op.drop_column("payments", "late_fee")
    op.drop_column("payments", "rent_amount")
    op.drop_column("payments", "billing_period")
    op.drop_column("payments", "billing_record_id")
    op.drop_column("payments", "rental_agreement_id")

    op.drop_index("ix_rental_contracts_rental_request_id", table_name="rental_contracts")
    op.drop_column("rental_contracts", "rental_duration_months")
    op.drop_column("rental_contracts", "rental_request_id")

    op.drop_table("rent_billing_records")
    op.drop_table("rental_requests")

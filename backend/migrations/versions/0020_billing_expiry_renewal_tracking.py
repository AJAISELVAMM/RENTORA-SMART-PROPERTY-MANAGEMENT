"""Add renewal linkage and notification scheduling/deduplication columns.

Revision ID: 0020
Revises: 0019
Create Date: 2026-12-18
"""

from alembic import op
import sqlalchemy as sa


revision = "0020"
down_revision = "0019"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "rental_requests",
        sa.Column("request_type", sa.String(20), nullable=False, server_default="NEW"),
    )
    op.add_column(
        "rental_requests",
        sa.Column("previous_agreement_id", sa.String(36), sa.ForeignKey("rental_agreements.id", ondelete="SET NULL"), nullable=True),
    )
    op.add_column(
        "rental_requests",
        sa.Column("previous_contract_id", sa.String(36), sa.ForeignKey("rental_contracts.id", ondelete="SET NULL"), nullable=True),
    )
    op.create_index("ix_rental_requests_request_type", "rental_requests", ["request_type"])
    op.create_index("ix_rental_requests_previous_agreement_id", "rental_requests", ["previous_agreement_id"])
    op.create_index("ix_rental_requests_previous_contract_id", "rental_requests", ["previous_contract_id"])

    op.add_column(
        "rental_contracts",
        sa.Column("previous_contract_id", sa.String(36), sa.ForeignKey("rental_contracts.id", ondelete="SET NULL"), nullable=True),
    )
    op.create_index("ix_rental_contracts_previous_contract_id", "rental_contracts", ["previous_contract_id"])

    op.add_column(
        "rental_agreements",
        sa.Column("previous_agreement_id", sa.String(36), sa.ForeignKey("rental_agreements.id", ondelete="SET NULL"), nullable=True),
    )
    op.add_column(
        "rental_agreements",
        sa.Column("renewed_from_request_id", sa.String(36), sa.ForeignKey("rental_requests.id", ondelete="SET NULL"), nullable=True),
    )
    op.create_index("ix_rental_agreements_previous_agreement_id", "rental_agreements", ["previous_agreement_id"])
    op.create_index("ix_rental_agreements_renewed_from_request_id", "rental_agreements", ["renewed_from_request_id"])

    op.add_column("notifications", sa.Column("recipient_role", sa.String(20), nullable=True))
    op.add_column(
        "notifications",
        sa.Column("tenancy_id", sa.String(36), sa.ForeignKey("rental_contracts.id", ondelete="SET NULL"), nullable=True),
    )
    op.add_column(
        "notifications",
        sa.Column("property_id", sa.String(36), sa.ForeignKey("properties.id", ondelete="SET NULL"), nullable=True),
    )
    op.add_column(
        "notifications",
        sa.Column("agreement_id", sa.String(36), sa.ForeignKey("rental_agreements.id", ondelete="SET NULL"), nullable=True),
    )
    op.add_column("notifications", sa.Column("billing_period", sa.String(20), nullable=True))
    op.add_column("notifications", sa.Column("event_key", sa.String(80), nullable=True))
    op.add_column("notifications", sa.Column("scheduled_date", sa.Date(), nullable=True))
    op.add_column("notifications", sa.Column("dedupe_key", sa.String(255), nullable=True))
    op.add_column("notifications", sa.Column("metadata_json", sa.JSON(), nullable=True))

    op.create_index("ix_notifications_recipient_role", "notifications", ["recipient_role"])
    op.create_index("ix_notifications_tenancy_id", "notifications", ["tenancy_id"])
    op.create_index("ix_notifications_property_id", "notifications", ["property_id"])
    op.create_index("ix_notifications_agreement_id", "notifications", ["agreement_id"])
    op.create_index("ix_notifications_billing_period", "notifications", ["billing_period"])
    op.create_index("ix_notifications_event_key", "notifications", ["event_key"])
    op.create_index("ix_notifications_scheduled_date", "notifications", ["scheduled_date"])
    op.create_unique_constraint("uq_notifications_dedupe_key", "notifications", ["dedupe_key"])

    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("GRANT SELECT (request_type, previous_agreement_id, previous_contract_id) ON TABLE public.rental_requests TO authenticated")
        op.execute("GRANT SELECT (previous_contract_id) ON TABLE public.rental_contracts TO authenticated")
        op.execute("GRANT SELECT (previous_agreement_id, renewed_from_request_id) ON TABLE public.rental_agreements TO authenticated")
        op.execute(
            "GRANT SELECT (recipient_role, tenancy_id, property_id, agreement_id, billing_period, event_key, scheduled_date, dedupe_key, metadata_json) "
            "ON TABLE public.notifications TO authenticated"
        )
        for tbl in ("rental_requests", "rental_contracts", "rental_agreements", "notifications"):
            op.execute(f"GRANT ALL PRIVILEGES ON TABLE public.{tbl} TO service_role")


def downgrade():
    op.drop_constraint("uq_notifications_dedupe_key", "notifications", type_="unique")
    op.drop_index("ix_notifications_scheduled_date", table_name="notifications")
    op.drop_index("ix_notifications_event_key", table_name="notifications")
    op.drop_index("ix_notifications_billing_period", table_name="notifications")
    op.drop_index("ix_notifications_agreement_id", table_name="notifications")
    op.drop_index("ix_notifications_property_id", table_name="notifications")
    op.drop_index("ix_notifications_tenancy_id", table_name="notifications")
    op.drop_index("ix_notifications_recipient_role", table_name="notifications")
    op.drop_column("notifications", "metadata_json")
    op.drop_column("notifications", "dedupe_key")
    op.drop_column("notifications", "scheduled_date")
    op.drop_column("notifications", "event_key")
    op.drop_column("notifications", "billing_period")
    op.drop_column("notifications", "agreement_id")
    op.drop_column("notifications", "property_id")
    op.drop_column("notifications", "tenancy_id")
    op.drop_column("notifications", "recipient_role")

    op.drop_index("ix_rental_agreements_renewed_from_request_id", table_name="rental_agreements")
    op.drop_index("ix_rental_agreements_previous_agreement_id", table_name="rental_agreements")
    op.drop_column("rental_agreements", "renewed_from_request_id")
    op.drop_column("rental_agreements", "previous_agreement_id")

    op.drop_index("ix_rental_contracts_previous_contract_id", table_name="rental_contracts")
    op.drop_column("rental_contracts", "previous_contract_id")

    op.drop_index("ix_rental_requests_previous_contract_id", table_name="rental_requests")
    op.drop_index("ix_rental_requests_previous_agreement_id", table_name="rental_requests")
    op.drop_index("ix_rental_requests_request_type", table_name="rental_requests")
    op.drop_column("rental_requests", "previous_contract_id")
    op.drop_column("rental_requests", "previous_agreement_id")
    op.drop_column("rental_requests", "request_type")

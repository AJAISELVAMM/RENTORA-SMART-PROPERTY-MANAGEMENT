"""Add agreement signatures, versions, sale agreements and notification delivery support.

Revision ID: 0006
Revises: 0005
"""
from alembic import op
import sqlalchemy as sa


revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    existing = set(sa.inspect(bind).get_table_names())

    if "agreement_versions" not in existing:
        op.create_table(
            "agreement_versions",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("agreement_id", sa.String(36), sa.ForeignKey("rental_agreements.id", ondelete="CASCADE"), nullable=False),
            sa.Column("version", sa.Integer(), nullable=False),
            sa.Column("document_hash", sa.String(64)),
            sa.Column("draft_document_path", sa.Text()),
            sa.Column("final_document_path", sa.Text()),
            sa.Column("content", sa.JSON()),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.UniqueConstraint("agreement_id", "version", name="uq_agreement_version"),
        )

    if "agreement_signatures" not in existing:
        op.create_table(
            "agreement_signatures",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("agreement_id", sa.String(36), sa.ForeignKey("rental_agreements.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("role", sa.String(20), nullable=False),
            sa.Column("agreement_version", sa.Integer(), nullable=False),
            sa.Column("signature_path", sa.Text(), nullable=False),
            sa.Column("document_hash", sa.String(64)),
            sa.Column("signed_at", sa.DateTime(), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.UniqueConstraint("agreement_id", "user_id", "agreement_version", name="uq_agreement_signature_party"),
        )

    if "sale_agreements" not in existing:
        op.create_table(
            "sale_agreements",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("property_id", sa.String(36), sa.ForeignKey("properties.id"), nullable=False),
            sa.Column("seller_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("buyer_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("agreement_number", sa.String(100), nullable=False),
            sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("agreement_status", sa.String(30), nullable=False, server_default="DRAFT"),
            sa.Column("structured_terms", sa.JSON(), nullable=False),
            sa.Column("draft_document_path", sa.Text()),
            sa.Column("final_document_path", sa.Text()),
            sa.Column("document_hash", sa.String(64)),
            sa.Column("seller_signature_status", sa.String(20), nullable=False, server_default="PENDING"),
            sa.Column("buyer_signature_status", sa.String(20), nullable=False, server_default="PENDING"),
            sa.Column("seller_signed_at", sa.DateTime()),
            sa.Column("buyer_signed_at", sa.DateTime()),
            sa.Column("change_request", sa.Text()),
            sa.Column("rejection_reason", sa.Text()),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.UniqueConstraint("agreement_number", name="uq_sale_agreement_number"),
        )

    if "sale_agreement_signatures" not in existing:
        op.create_table(
            "sale_agreement_signatures",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("agreement_id", sa.String(36), sa.ForeignKey("sale_agreements.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("role", sa.String(20), nullable=False),
            sa.Column("agreement_version", sa.Integer(), nullable=False),
            sa.Column("signature_path", sa.Text(), nullable=False),
            sa.Column("document_hash", sa.String(64)),
            sa.Column("signed_at", sa.DateTime(), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.UniqueConstraint("agreement_id", "user_id", "agreement_version", name="uq_sale_agreement_signature_party"),
        )

    if "notification_delivery_logs" not in existing:
        op.create_table(
            "notification_delivery_logs",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("device_token_id", sa.String(36), sa.ForeignKey("device_tokens.id", ondelete="SET NULL")),
            sa.Column("category", sa.String(50), nullable=False),
            sa.Column("reference_type", sa.String(50)),
            sa.Column("reference_id", sa.String(36)),
            sa.Column("status", sa.String(20), nullable=False),
            sa.Column("error_message", sa.Text()),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )


def downgrade():
    bind = op.get_bind()
    existing = set(sa.inspect(bind).get_table_names())
    for table in ("notification_delivery_logs", "sale_agreement_signatures", "sale_agreements",
                  "agreement_signatures", "agreement_versions"):
        if table in existing:
            op.drop_table(table)

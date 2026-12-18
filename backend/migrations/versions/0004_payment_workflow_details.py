"""Add structured owner payment settings and payment workflow fields.

Revision ID: 0004
Revises: 0003
"""
from alembic import op
import sqlalchemy as sa


revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def _add_column_if_missing(table, name, column):
    bind = op.get_bind()
    existing = {column["name"] for column in sa.inspect(bind).get_columns(table)}
    if name not in existing:
        op.add_column(table, column)


def upgrade():
    bind = op.get_bind()
    if "owner_payment_settings" not in sa.inspect(bind).get_table_names():
        op.create_table(
            "owner_payment_settings",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("owner_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("upi_id", sa.String(100)),
            sa.Column("display_name", sa.String(200)),
            sa.Column("mobile_number", sa.String(32)),
            sa.Column("qr_storage_path", sa.Text()),
            sa.Column("instructions", sa.Text()),
            sa.Column("accepted_methods", sa.String(200), nullable=False, server_default="UPI"),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.UniqueConstraint("owner_id", name="uq_owner_payment_settings_owner"),
        )

    _add_column_if_missing("payments", "payment_reference", sa.Column("payment_reference", sa.String(100)))
    _add_column_if_missing("payments", "currency", sa.Column("currency", sa.String(10), nullable=False, server_default="INR"))
    _add_column_if_missing("payments", "payment_purpose", sa.Column("payment_purpose", sa.String(50), nullable=False, server_default="Monthly Rent"))
    _add_column_if_missing("payments", "payment_type", sa.Column("payment_type", sa.String(20), nullable=False, server_default="RENT"))
    buyer_column = sa.Column("buyer_id", sa.String(36), sa.ForeignKey("users.id")) if bind.dialect.name != "sqlite" else sa.Column("buyer_id", sa.String(36))
    enquiry_column = sa.Column("enquiry_id", sa.String(36), sa.ForeignKey("enquiries.id")) if bind.dialect.name != "sqlite" else sa.Column("enquiry_id", sa.String(36))
    _add_column_if_missing("payments", "buyer_id", buyer_column)
    _add_column_if_missing("payments", "enquiry_id", enquiry_column)

    if "payment_events" not in sa.inspect(bind).get_table_names():
        op.create_table(
            "payment_events",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("payment_id", sa.String(36), sa.ForeignKey("payments.id", ondelete="CASCADE"), nullable=False),
            sa.Column("actor_id", sa.String(36), sa.ForeignKey("users.id")),
            sa.Column("event_type", sa.String(50), nullable=False),
            sa.Column("previous_status", sa.String(30)),
            sa.Column("new_status", sa.String(30), nullable=False),
            sa.Column("remarks", sa.Text()),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )


def downgrade():
    bind = op.get_bind()
    existing = sa.inspect(bind).get_table_names()
    if "payment_events" in existing:
        op.drop_table("payment_events")
    if "owner_payment_settings" in existing:
        op.drop_table("owner_payment_settings")

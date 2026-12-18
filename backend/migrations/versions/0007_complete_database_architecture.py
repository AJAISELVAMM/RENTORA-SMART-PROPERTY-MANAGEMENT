"""Complete database architecture for Rentora.

Revision ID: 0007
Revises: 0006
"""
from alembic import op
import sqlalchemy as sa
from app.database import Base
import app.models.core as core


revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


TABLE_NAMES = (
    "user_roles",
    "password_reset_tokens",
    "email_verification_tokens",
    "property_amenities",
    "property_categories",
    "property_availability",
    "property_status_history",
    "enquiry_status_history",
    "rental_occupancy_details",
    "enquiry_messages",
    "rental_tenants",
    "rent_schedules",
    "rent_payments",
    "rent_payment_events",
    "rent_reminders",
    "rent_adjustments",
    "sale_transactions",
    "sale_participants",
    "sale_payment_schedules",
    "sale_payment_records",
    "sale_status_history",
    "maintenance_images",
    "maintenance_assignments",
    "maintenance_status_history",
    "maintenance_completion_records",
    "payment_submissions",
    "agreement_participants",
    "agreement_status_history",
    "agreement_terms",
    "document_access_logs",
    "document_versions",
    "financial_categories",
    "owner_expenses",
    "property_expenses",
    "owner_income_records",
    "financial_reports",
    "user_verifications",
    "property_approvals",
    "user_reports",
    "audit_logs",
    "admin_actions",
    "platform_settings",
)


def upgrade():
    bind = op.get_bind()
    existing = set(sa.inspect(bind).get_table_names())

    for table_name in TABLE_NAMES:
        if table_name in existing:
            continue
        table = Base.metadata.tables.get(table_name)
        if table is not None:
            table.create(bind=bind, checkfirst=True)

    user_columns = {column["name"] for column in sa.inspect(bind).get_columns("users")}
    if "last_login_at" not in user_columns:
        op.add_column("users", sa.Column("last_login_at", sa.DateTime(), nullable=True))


def downgrade():
    bind = op.get_bind()
    existing = set(sa.inspect(bind).get_table_names())

    if "last_login_at" in {column["name"] for column in sa.inspect(bind).get_columns("users")}:
        op.drop_column("users", "last_login_at")

    # Downgrade removes only tables introduced by this architecture migration.
    for table_name in reversed(TABLE_NAMES):
        if table_name in existing:
            op.drop_table(table_name)

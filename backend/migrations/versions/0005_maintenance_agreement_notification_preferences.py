"""Add maintenance workflow, notification preferences, and agreement version fields.

Revision ID: 0005
Revises: 0004
"""
from alembic import op
import sqlalchemy as sa


revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def _add_column_if_missing(table, name, column):
    bind = op.get_bind()
    existing = {item["name"] for item in sa.inspect(bind).get_columns(table)}
    if name not in existing:
        op.add_column(table, column)


def upgrade():
    bind = op.get_bind()

    maintenance_columns = {
        "problem_location": sa.Column("problem_location", sa.String(100)),
        "problem_description": sa.Column("problem_description", sa.Text()),
        "problem_images": sa.Column("problem_images", sa.JSON()),
        "worker_name": sa.Column("worker_name", sa.String(200)),
        "worker_mobile": sa.Column("worker_mobile", sa.String(32)),
        "assigned_service_category": sa.Column("assigned_service_category", sa.String(30)),
        "expected_visit_date": sa.Column("expected_visit_date", sa.Date()),
        "expected_visit_time": sa.Column("expected_visit_time", sa.String(20)),
        "assigned_at": sa.Column("assigned_at", sa.DateTime()),
        "completion_notes": sa.Column("completion_notes", sa.Text()),
        "completion_images": sa.Column("completion_images", sa.JSON()),
        "additional_notes": sa.Column("additional_notes", sa.Text()),
        "owner_response": sa.Column("owner_response", sa.Text()),
    }
    for name, column in maintenance_columns.items():
        _add_column_if_missing("maintenance_requests", name, column)

    agreement_columns = {
        "agreement_number": sa.Column("agreement_number", sa.String(100)),
        "agreement_type": sa.Column("agreement_type", sa.String(40), nullable=False, server_default="Residential Rental Agreement"),
        "structured_terms": sa.Column("structured_terms", sa.JSON()),
        "version": sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        "change_request": sa.Column("change_request", sa.Text()),
        "rejection_reason": sa.Column("rejection_reason", sa.Text()),
    }
    for name, column in agreement_columns.items():
        _add_column_if_missing("rental_agreements", name, column)

    if "notification_preferences" not in sa.inspect(bind).get_table_names():
        op.create_table(
            "notification_preferences",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("payment_notifications", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("maintenance_notifications", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("agreement_notifications", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("enquiry_notifications", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("rent_due_reminders", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("general_updates", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.UniqueConstraint("user_id", name="uq_notification_preferences_user"),
        )


def downgrade():
    bind = op.get_bind()
    if "notification_preferences" in sa.inspect(bind).get_table_names():
        op.drop_table("notification_preferences")

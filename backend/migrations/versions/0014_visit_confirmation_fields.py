"""Add property visit confirmation fields on enquiries table.

Revision ID: 0014
Revises: 0013
Create Date: 2026-12-15
"""

from alembic import op
import sqlalchemy as sa


revision = "0014"
down_revision = "0013"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("enquiries", sa.Column("visit_status", sa.String(length=30), nullable=True))
    op.add_column("enquiries", sa.Column("requested_visit_date", sa.Date(), nullable=True))
    op.add_column("enquiries", sa.Column("requested_visit_time", sa.String(length=20), nullable=True))
    op.add_column("enquiries", sa.Column("confirmed_visit_date", sa.Date(), nullable=True))
    op.add_column("enquiries", sa.Column("confirmed_visit_time", sa.String(length=20), nullable=True))
    op.add_column("enquiries", sa.Column("proposed_visit_date", sa.Date(), nullable=True))
    op.add_column("enquiries", sa.Column("proposed_visit_time", sa.String(length=20), nullable=True))
    op.add_column("enquiries", sa.Column("rejection_reason", sa.Text(), nullable=True))
    op.add_column("enquiries", sa.Column("owner_message", sa.Text(), nullable=True))
    op.add_column("enquiries", sa.Column("buyer_response", sa.Text(), nullable=True))
    op.add_column("enquiries", sa.Column("visit_responded_at", sa.DateTime(), nullable=True))
    op.create_index("ix_enquiries_visit_status", "enquiries", ["visit_status"])

    # Non-destructive backfill for existing visit rows
    op.execute(
        """
        UPDATE enquiries
        SET requested_visit_date = CAST(visit_date AS DATE),
            requested_visit_time = COALESCE(requested_visit_time, '10:00 AM'),
            visit_status = CASE
                WHEN status = 'VISIT_ACCEPTED' THEN 'ACCEPTED'
                WHEN status = 'REJECTED' THEN 'REJECTED'
                ELSE 'PENDING'
            END,
            confirmed_visit_date = CASE
                WHEN status = 'VISIT_ACCEPTED' THEN CAST(visit_date AS DATE)
                ELSE NULL
            END,
            confirmed_visit_time = CASE
                WHEN status = 'VISIT_ACCEPTED' THEN '10:00 AM'
                ELSE NULL
            END
        WHERE visit_date IS NOT NULL AND visit_status IS NULL
        """
    )


def downgrade():
    op.drop_index("ix_enquiries_visit_status", table_name="enquiries")
    for col in (
        "visit_responded_at",
        "buyer_response",
        "owner_message",
        "rejection_reason",
        "proposed_visit_time",
        "proposed_visit_date",
        "confirmed_visit_time",
        "confirmed_visit_date",
        "requested_visit_time",
        "requested_visit_date",
        "visit_status",
    ):
        op.drop_column("enquiries", col)

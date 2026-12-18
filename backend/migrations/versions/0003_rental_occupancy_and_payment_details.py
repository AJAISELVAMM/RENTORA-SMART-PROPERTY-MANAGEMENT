"""Add rental occupancy and owner UPI details.

Revision ID: 0003
Revises: 0002
"""
from alembic import op
import sqlalchemy as sa

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def _add_column_if_missing(table, name, column_type):
    bind = op.get_bind()
    existing = {column["name"] for column in sa.inspect(bind).get_columns(table)}
    if name not in existing:
        op.add_column(table, sa.Column(name, column_type, nullable=True))


def upgrade():
    _add_column_if_missing("properties", "maximum_occupancy", sa.Integer())
    for name, column_type in (
        ("adult_count", sa.Integer()),
        ("child_count", sa.Integer()),
        ("total_members", sa.Integer()),
        ("occupancy_type", sa.String(length=40)),
        ("expected_move_in_date", sa.Date()),
        ("additional_requirements", sa.Text()),
    ):
        _add_column_if_missing("enquiries", name, column_type)
    _add_column_if_missing("users", "upi_id", sa.String(length=100))
    _add_column_if_missing("users", "upi_qr_path", sa.Text())


def downgrade():
    bind = op.get_bind()
    for table, names in (
        ("users", ("upi_qr_path", "upi_id")),
        ("enquiries", ("additional_requirements", "expected_move_in_date", "occupancy_type", "total_members", "child_count", "adult_count")),
        ("properties", ("maximum_occupancy",)),
    ):
        existing = {column["name"] for column in sa.inspect(bind).get_columns(table)}
        for name in names:
            if name in existing:
                op.drop_column(table, name)

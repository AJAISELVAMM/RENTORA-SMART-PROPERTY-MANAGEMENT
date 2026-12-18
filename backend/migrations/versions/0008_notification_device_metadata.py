"""Add notification device identifiers and active status.

Revision ID: 0008
Revises: 0007
"""
from alembic import op
import sqlalchemy as sa


revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    existing = {column["name"] for column in sa.inspect(bind).get_columns("device_tokens")}
    if "device_id" not in existing:
        op.add_column("device_tokens", sa.Column("device_id", sa.String(200)))
    existing = {column["name"] for column in sa.inspect(bind).get_columns("device_tokens")}
    if "is_active" not in existing:
        op.add_column("device_tokens", sa.Column("is_active", sa.Boolean(), nullable=False,
                                                 server_default=sa.text("true")))
    existing = {column["name"] for column in sa.inspect(bind).get_columns("device_tokens")}
    if "created_at" not in existing:
        op.add_column("device_tokens", sa.Column("created_at", sa.DateTime(), nullable=False,
                                                 server_default=sa.text("CURRENT_TIMESTAMP")))
    if "updated_at" not in existing:
        op.add_column("device_tokens", sa.Column("updated_at", sa.DateTime(), nullable=False,
                                                 server_default=sa.text("CURRENT_TIMESTAMP")))


def downgrade():
    bind = op.get_bind()
    existing = {column["name"] for column in sa.inspect(bind).get_columns("device_tokens")}
    for name in ("updated_at", "created_at", "is_active", "device_id"):
        if name in existing:
            op.drop_column("device_tokens", name)

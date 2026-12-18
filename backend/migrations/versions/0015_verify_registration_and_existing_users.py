"""Set users.is_verified default to true and verify eligible existing accounts.

Revision ID: 0015
Revises: 0014
Create Date: 2026-12-16
"""

from alembic import op
import sqlalchemy as sa


revision = "0015"
down_revision = "0014"
branch_labels = None
depends_on = None


def upgrade():
    op.alter_column("users", "is_verified", server_default=sa.text("true"))
    op.execute(
        """
        UPDATE users
        SET is_verified = true
        WHERE is_verified = false
          AND is_active = true
          AND role IN ('OWNER', 'TENANT', 'BUYER')
        """
    )


def downgrade():
    op.alter_column("users", "is_verified", server_default=sa.text("false"))

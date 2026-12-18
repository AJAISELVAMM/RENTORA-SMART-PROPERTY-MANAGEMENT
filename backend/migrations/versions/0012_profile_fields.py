"""Add city, landmark, and bio columns to user_profiles.

Revision ID: 0012
Revises: 0011
"""
from alembic import op
import sqlalchemy as sa


revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("user_profiles", sa.Column("city", sa.String(120), nullable=True))
    op.add_column("user_profiles", sa.Column("landmark", sa.String(255), nullable=True))
    op.add_column("user_profiles", sa.Column("bio", sa.Text(), nullable=True))


def downgrade():
    op.drop_column("user_profiles", "bio")
    op.drop_column("user_profiles", "landmark")
    op.drop_column("user_profiles", "city")

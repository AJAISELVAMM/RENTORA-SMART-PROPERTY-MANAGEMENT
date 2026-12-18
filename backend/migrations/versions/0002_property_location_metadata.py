"""Add geocoded property address metadata.

Revision ID: 0002
Revises: 0001
"""
from alembic import op
import sqlalchemy as sa

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    existing = {column["name"] for column in sa.inspect(bind).get_columns("properties")}
    columns = (
        ("full_address", sa.Text()),
        ("locality", sa.String(length=150)),
        ("district", sa.String(length=100)),
        ("country", sa.String(length=100)),
    )
    for name, column_type in columns:
        if name not in existing:
            op.add_column("properties", sa.Column(name, column_type, nullable=True))


def downgrade():
    bind = op.get_bind()
    existing = {column["name"] for column in sa.inspect(bind).get_columns("properties")}
    for name in ("country", "district", "locality", "full_address"):
        if name in existing:
            op.drop_column("properties", name)

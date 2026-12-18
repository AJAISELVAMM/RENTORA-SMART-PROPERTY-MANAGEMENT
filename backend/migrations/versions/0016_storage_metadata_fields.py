"""Add file_name, transaction_id, updated_at and SET NULL FKs to storage_records.

Revision ID: 0016
Revises: 0015
Create Date: 2026-12-16
"""

from alembic import op
import sqlalchemy as sa


revision = "0016"
down_revision = "0015"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("storage_records", sa.Column("transaction_id", sa.String(36), nullable=True))
    op.add_column("storage_records", sa.Column("file_name", sa.Text(), nullable=True))
    op.add_column(
        "storage_records",
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_storage_records_transaction_id", "storage_records", ["transaction_id"])

    op.drop_constraint("storage_records_property_id_fkey", "storage_records", type_="foreignkey")
    op.create_foreign_key(
        "storage_records_property_id_fkey",
        "storage_records",
        "properties",
        ["property_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.drop_constraint("storage_records_document_id_fkey", "storage_records", type_="foreignkey")
    op.create_foreign_key(
        "storage_records_document_id_fkey",
        "storage_records",
        "documents",
        ["document_id"],
        ["id"],
        ondelete="SET NULL",
    )

    op.execute(
        """
        UPDATE storage_records
        SET file_name = COALESCE(
            file_name,
            NULLIF(regexp_replace(storage_path, '^.*/', ''), '')
        )
        WHERE file_name IS NULL
        """
    )


def downgrade():
    op.drop_constraint("storage_records_document_id_fkey", "storage_records", type_="foreignkey")
    op.create_foreign_key(
        "storage_records_document_id_fkey",
        "storage_records",
        "documents",
        ["document_id"],
        ["id"],
    )
    op.drop_constraint("storage_records_property_id_fkey", "storage_records", type_="foreignkey")
    op.create_foreign_key(
        "storage_records_property_id_fkey",
        "storage_records",
        "properties",
        ["property_id"],
        ["id"],
    )
    op.drop_index("ix_storage_records_transaction_id", table_name="storage_records")
    op.drop_column("storage_records", "updated_at")
    op.drop_column("storage_records", "file_name")
    op.drop_column("storage_records", "transaction_id")

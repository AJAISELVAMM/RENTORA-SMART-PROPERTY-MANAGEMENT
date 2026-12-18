"""Hide precise property location columns from direct public reads.

Revision ID: 0011
Revises: 0010
"""
from alembic import op


revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None


PUBLIC_COLUMNS = (
    "id",
    "title",
    "description",
    "category",
    "property_type",
    "purpose",
    "bedrooms",
    "bathrooms",
    "area_sqft",
    "furnishing",
    "floor_number",
    "total_floors",
    "parking",
    "monthly_rent",
    "security_deposit",
    "selling_price",
    "maintenance_charge",
    "locality",
    "city",
    "district",
    "state",
    "country",
    "availability_date",
    "maximum_occupancy",
    "status",
    "approval_status",
    "created_at",
    "updated_at",
)


def upgrade():
    op.execute(
        "REVOKE SELECT ON TABLE public.properties FROM PUBLIC, anon, authenticated"
    )
    columns = ", ".join(f'"{column}"' for column in PUBLIC_COLUMNS)
    op.execute(
        f"GRANT SELECT ({columns}) ON TABLE public.properties TO anon, authenticated"
    )


def downgrade():
    pass

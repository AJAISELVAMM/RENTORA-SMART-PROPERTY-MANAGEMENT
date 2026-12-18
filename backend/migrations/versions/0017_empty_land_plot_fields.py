"""Add Empty Land / Plot fields and public column grants on properties table.

Revision ID: 0017
Revises: 0016
Create Date: 2026-12-16
"""

from alembic import op
import sqlalchemy as sa


revision = "0017"
down_revision = "0016"
branch_labels = None
depends_on = None


NEW_COLUMNS = (
    ("land_type", sa.String(length=30)),
    ("land_area", sa.Numeric(14, 2)),
    ("area_unit", sa.String(length=20)),
    ("land_length", sa.Numeric(12, 2)),
    ("land_width", sa.Numeric(12, 2)),
    ("facing", sa.String(length=30)),
    ("corner_plot", sa.Boolean()),
    ("road_access", sa.Boolean()),
    ("road_width", sa.Numeric(10, 2)),
    ("road_type", sa.String(length=30)),
    ("nearby_main_road", sa.String(length=255)),
    ("water_availability", sa.String(length=40)),
    ("electricity_availability", sa.Boolean()),
    ("drainage_availability", sa.Boolean()),
    ("boundary_wall", sa.Boolean()),
    ("fencing", sa.Boolean()),
    ("street_lights", sa.Boolean()),
    ("patta_available", sa.Boolean()),
    ("dtcp_approval", sa.String(length=30)),
    ("cmda_approval", sa.String(length=30)),
    ("ec_available", sa.Boolean()),
    ("ownership_type", sa.String(length=30)),
    ("legal_dispute", sa.String(length=30)),
    ("document_availability", sa.String(length=30)),
    ("survey_number", sa.String(length=100)),
    ("sub_division_number", sa.String(length=100)),
    ("layout_approval_number", sa.String(length=100)),
    ("soil_type", sa.String(length=100)),
    ("irrigation_availability", sa.Boolean()),
    ("borewell_available", sa.Boolean()),
    ("open_well_available", sa.Boolean()),
    ("water_source", sa.String(length=150)),
    ("agricultural_access_road", sa.Boolean()),
    ("electricity_connection", sa.Boolean()),
)

CHECKS = (
    ("ck_properties_land_area_nonnegative", "land_area IS NULL OR land_area >= 0"),
    ("ck_properties_land_length_nonnegative", "land_length IS NULL OR land_length >= 0"),
    ("ck_properties_land_width_nonnegative", "land_width IS NULL OR land_width >= 0"),
    ("ck_properties_road_width_nonnegative", "road_width IS NULL OR road_width >= 0"),
)

BASE_PUBLIC_COLUMNS = (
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
    bind = op.get_bind()
    for name, col_type in NEW_COLUMNS:
        op.add_column("properties", sa.Column(name, col_type, nullable=True))

    op.create_index("ix_properties_category", "properties", ["category"])
    op.create_index("ix_properties_land_type", "properties", ["land_type"])

    if bind.dialect.name == "sqlite":
        with op.batch_alter_table("properties") as batch:
            for constraint_name, expression in CHECKS:
                batch.create_check_constraint(constraint_name, expression)
    else:
        for constraint_name, expression in CHECKS:
            op.create_check_constraint(constraint_name, "properties", expression)

    if bind.dialect.name == "postgresql":
        all_public = BASE_PUBLIC_COLUMNS + tuple(name for name, _ in NEW_COLUMNS)
        columns = ", ".join(f'"{column}"' for column in all_public)
        op.execute("REVOKE SELECT ON TABLE public.properties FROM PUBLIC, anon, authenticated")
        op.execute(f"GRANT SELECT ({columns}) ON TABLE public.properties TO anon, authenticated")


def downgrade():
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        columns = ", ".join(f'"{column}"' for column in BASE_PUBLIC_COLUMNS)
        op.execute("REVOKE SELECT ON TABLE public.properties FROM PUBLIC, anon, authenticated")
        op.execute(f"GRANT SELECT ({columns}) ON TABLE public.properties TO anon, authenticated")

    if bind.dialect.name == "sqlite":
        with op.batch_alter_table("properties") as batch:
            for constraint_name, _ in reversed(CHECKS):
                batch.drop_constraint(constraint_name, type_="check")
    else:
        for constraint_name, _ in reversed(CHECKS):
            op.drop_constraint(constraint_name, "properties", type_="check")

    op.drop_index("ix_properties_land_type", table_name="properties")
    op.drop_index("ix_properties_category", table_name="properties")

    for name, _ in reversed(NEW_COLUMNS):
        op.drop_column("properties", name)

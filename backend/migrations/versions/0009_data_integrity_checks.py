"""Add nonnegative, range, and date-order checks to Rentora tables.

Revision ID: 0009
Revises: 0008
"""
from alembic import op
import sqlalchemy as sa


revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


CHECKS = (
    ("properties", "ck_properties_bedrooms_nonnegative", "bedrooms >= 0"),
    ("properties", "ck_properties_bathrooms_nonnegative", "bathrooms >= 0"),
    ("properties", "ck_properties_area_nonnegative", "area_sqft IS NULL OR area_sqft >= 0"),
    ("properties", "ck_properties_monthly_rent_nonnegative", "monthly_rent IS NULL OR monthly_rent >= 0"),
    ("properties", "ck_properties_security_deposit_nonnegative", "security_deposit IS NULL OR security_deposit >= 0"),
    ("properties", "ck_properties_selling_price_nonnegative", "selling_price IS NULL OR selling_price >= 0"),
    ("properties", "ck_properties_maintenance_charge_nonnegative", "maintenance_charge IS NULL OR maintenance_charge >= 0"),
    ("properties", "ck_properties_latitude_range", "latitude IS NULL OR latitude BETWEEN -90 AND 90"),
    ("properties", "ck_properties_longitude_range", "longitude IS NULL OR longitude BETWEEN -180 AND 180"),
    ("properties", "ck_properties_maximum_occupancy_positive", "maximum_occupancy IS NULL OR maximum_occupancy > 0"),
    ("properties", "ck_properties_floor_number_nonnegative", "floor_number IS NULL OR floor_number >= 0"),
    ("properties", "ck_properties_total_floors_nonnegative", "total_floors IS NULL OR total_floors >= 0"),
    ("properties", "ck_properties_floor_within_total", "floor_number IS NULL OR total_floors IS NULL OR floor_number <= total_floors"),
    ("property_images", "ck_property_images_display_order_nonnegative", "display_order >= 0"),
    ("property_images", "ck_property_images_file_size_nonnegative", "file_size >= 0"),
    ("property_locations", "ck_property_locations_latitude_range", "latitude BETWEEN -90 AND 90"),
    ("property_locations", "ck_property_locations_longitude_range", "longitude BETWEEN -180 AND 180"),
    ("property_locations", "ck_property_locations_accuracy_nonnegative", "location_accuracy IS NULL OR location_accuracy >= 0"),
    ("rental_occupancy_details", "ck_rental_occupancy_adults_nonnegative", "adult_count >= 0"),
    ("rental_occupancy_details", "ck_rental_occupancy_children_nonnegative", "child_count >= 0"),
    ("rental_occupancy_details", "ck_rental_occupancy_total_nonnegative", "total_members >= 0"),
    ("enquiries", "ck_enquiries_adults_nonnegative", "adult_count IS NULL OR adult_count >= 0"),
    ("enquiries", "ck_enquiries_children_nonnegative", "child_count IS NULL OR child_count >= 0"),
    ("enquiries", "ck_enquiries_total_nonnegative", "total_members IS NULL OR total_members >= 0"),
    ("rent_schedules", "ck_rent_schedules_amount_nonnegative", "amount >= 0"),
    ("rent_payments", "ck_rent_payments_amount_nonnegative", "amount >= 0"),
    ("rent_adjustments", "ck_rent_adjustments_amount_nonnegative", "amount >= 0"),
    ("rental_contracts", "ck_rental_contracts_rent_nonnegative", "monthly_rent >= 0"),
    ("rental_contracts", "ck_rental_contracts_deposit_nonnegative", "security_deposit >= 0"),
    ("rental_contracts", "ck_rental_contracts_due_day_range", "rent_due_day BETWEEN 1 AND 31"),
    ("rental_contracts", "ck_rental_contracts_date_order", "start_date <= end_date"),
    ("agreement_terms", "ck_agreement_terms_version_positive", "version > 0"),
    ("rental_agreements", "ck_rental_agreements_version_positive", "version > 0"),
    ("agreement_versions", "ck_agreement_versions_version_positive", "version > 0"),
    ("agreement_signatures", "ck_agreement_signatures_version_positive", "agreement_version > 0"),
    ("sale_transactions", "ck_sale_transactions_price_nonnegative", "agreed_sale_price >= 0"),
    ("sale_transactions", "ck_sale_transactions_advance_nonnegative", "advance_amount >= 0"),
    ("sale_transactions", "ck_sale_transactions_balance_nonnegative", "balance_amount >= 0"),
    ("sale_payment_schedules", "ck_sale_payment_schedules_amount_nonnegative", "amount >= 0"),
    ("sale_payment_records", "ck_sale_payment_records_amount_nonnegative", "amount >= 0"),
    ("sale_agreements", "ck_sale_agreements_version_positive", "version > 0"),
    ("sale_agreement_signatures", "ck_sale_agreement_signatures_version_positive", "agreement_version > 0"),
    ("payments", "ck_payments_amount_nonnegative", "amount >= 0"),
    ("maintenance_requests", "ck_maintenance_requests_estimated_cost_nonnegative", "estimated_cost IS NULL OR estimated_cost >= 0"),
    ("maintenance_requests", "ck_maintenance_requests_actual_cost_nonnegative", "actual_cost IS NULL OR actual_cost >= 0"),
    ("maintenance_images", "ck_maintenance_images_file_size_nonnegative", "file_size >= 0"),
    ("maintenance_assignments", "ck_maintenance_assignments_cost_nonnegative", "estimated_cost IS NULL OR estimated_cost >= 0"),
    ("maintenance_expenses", "ck_maintenance_expenses_amount_nonnegative", "amount >= 0"),
    ("document_versions", "ck_document_versions_version_positive", "version > 0"),
    ("documents", "ck_documents_file_size_nonnegative", "file_size >= 0"),
    ("storage_records", "ck_storage_records_file_size_nonnegative", "file_size >= 0"),
    ("owner_expenses", "ck_owner_expenses_amount_nonnegative", "amount >= 0"),
    ("property_expenses", "ck_property_expenses_amount_nonnegative", "amount >= 0"),
    ("owner_income_records", "ck_owner_income_amount_nonnegative", "amount >= 0"),
    ("financial_reports", "ck_financial_reports_period_order", "period_start <= period_end"),
)


def _existing_checks(bind):
    if bind.dialect.name == "postgresql":
        rows = bind.execute(
            sa.text(
                "SELECT table_class.relname, constraint_row.conname "
                "FROM pg_constraint AS constraint_row "
                "JOIN pg_class AS table_class ON table_class.oid = constraint_row.conrelid "
                "JOIN pg_namespace AS schema_row ON schema_row.oid = table_class.relnamespace "
                "WHERE schema_row.nspname = current_schema() AND constraint_row.contype = 'c'"
            )
        )
        return {(row[0], row[1]) for row in rows}

    inspector = sa.inspect(bind)
    return {
        (table_name, item["name"])
        for table_name in {table for table, _, _ in CHECKS}
        for item in inspector.get_check_constraints(table_name)
    }


def upgrade():
    bind = op.get_bind()
    existing = _existing_checks(bind)
    for table_name, constraint_name, expression in CHECKS:
        if (table_name, constraint_name) in existing:
            continue
        if bind.dialect.name == "sqlite":
            with op.batch_alter_table(table_name) as batch:
                batch.create_check_constraint(constraint_name, expression)
        else:
            op.create_check_constraint(constraint_name, table_name, expression)


def downgrade():
    bind = op.get_bind()
    existing = _existing_checks(bind)
    for table_name, constraint_name, _ in reversed(CHECKS):
        if (table_name, constraint_name) not in existing:
            continue
        if bind.dialect.name == "sqlite":
            with op.batch_alter_table(table_name) as batch:
                batch.drop_constraint(constraint_name, type_="check")
        else:
            op.drop_constraint(constraint_name, table_name, type_="check")

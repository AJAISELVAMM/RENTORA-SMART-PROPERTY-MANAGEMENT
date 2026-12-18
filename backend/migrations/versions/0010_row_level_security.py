"""Enable RLS and restrict direct Supabase data access.

Revision ID: 0010
Revises: 0009
"""
from alembic import op
import sqlalchemy as sa


revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


ADMIN = "public.rentora_is_admin()"
UID = "auth.uid()::text"


POLICIES = (
    ("users", "rentora_users_read", "SELECT", "authenticated",
     f"id = {UID} OR {ADMIN}", None),
    ("users", "rentora_users_update", "UPDATE", "authenticated",
     f"id = {UID} OR {ADMIN}", f"id = {UID} OR {ADMIN}"),
    ("user_profiles", "rentora_user_profiles_access", "ALL", "authenticated",
     f"user_id = {UID} OR {ADMIN}", f"user_id = {UID} OR {ADMIN}"),
    ("user_roles", "rentora_user_roles_read", "SELECT", "authenticated",
     f"user_id = {UID} OR {ADMIN}", None),
    ("properties", "rentora_properties_public_anon", "SELECT", "anon",
     "approval_status = 'APPROVED' AND status = 'AVAILABLE'", None),
    ("properties", "rentora_properties_read", "SELECT", "authenticated",
     f"(approval_status = 'APPROVED' AND status = 'AVAILABLE') OR owner_id = {UID} OR {ADMIN}", None),
    ("property_categories", "rentora_property_categories_read", "SELECT", "anon, authenticated",
     "true", None),
    ("property_images", "rentora_property_images_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_images.property_id AND p.owner_id = {UID}) OR {ADMIN}", None),
    ("property_amenities", "rentora_property_amenities_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_amenities.property_id AND ((p.approval_status = 'APPROVED' AND p.status = 'AVAILABLE') OR p.owner_id = {UID})) OR {ADMIN}", None),
    ("property_availability", "rentora_property_availability_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_availability.property_id AND ((p.approval_status = 'APPROVED' AND p.status = 'AVAILABLE') OR p.owner_id = {UID})) OR {ADMIN}", None),
    ("property_status_history", "rentora_property_status_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_status_history.property_id AND p.owner_id = {UID}) OR {ADMIN}", None),
    ("property_locations", "rentora_property_locations_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_locations.property_id AND p.owner_id = {UID}) OR {ADMIN}", None),
    ("favourites", "rentora_favourites_access", "ALL", "authenticated",
     f"user_id = {UID} OR {ADMIN}", f"user_id = {UID} OR {ADMIN}"),
    ("enquiries", "rentora_enquiries_read", "SELECT", "authenticated",
     f"user_id = {UID} OR EXISTS (SELECT 1 FROM public.properties p WHERE p.id = enquiries.property_id AND p.owner_id = {UID}) OR {ADMIN}", None),
    ("enquiries", "rentora_enquiries_create", "INSERT", "authenticated", None,
     f"user_id = {UID} AND EXISTS (SELECT 1 FROM public.properties p WHERE p.id = enquiries.property_id AND p.approval_status = 'APPROVED' AND p.status = 'AVAILABLE')"),
    ("enquiry_messages", "rentora_enquiry_messages_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.enquiries e WHERE e.id = enquiry_messages.enquiry_id AND (e.user_id = {UID} OR EXISTS (SELECT 1 FROM public.properties p WHERE p.id = e.property_id AND p.owner_id = {UID}))) OR {ADMIN}", None),
    ("enquiry_status_history", "rentora_enquiry_history_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.enquiries e WHERE e.id = enquiry_status_history.enquiry_id AND (e.user_id = {UID} OR EXISTS (SELECT 1 FROM public.properties p WHERE p.id = e.property_id AND p.owner_id = {UID}))) OR {ADMIN}", None),
    ("rental_occupancy_details", "rentora_occupancy_read", "SELECT", "authenticated",
     f"(enquiry_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.enquiries e WHERE e.id = rental_occupancy_details.enquiry_id AND (e.user_id = {UID} OR EXISTS (SELECT 1 FROM public.properties p WHERE p.id = e.property_id AND p.owner_id = {UID})))) OR (rental_contract_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.rental_contracts r WHERE r.id = rental_occupancy_details.rental_contract_id AND ({UID} IN (r.owner_id, r.tenant_id)))) OR {ADMIN}", None),
    ("rental_contracts", "rentora_rental_contracts_read", "SELECT", "authenticated",
     f"{UID} IN (owner_id, tenant_id) OR {ADMIN}", None),
    ("rental_tenants", "rentora_rental_tenants_read", "SELECT", "authenticated",
     f"tenant_id = {UID} OR EXISTS (SELECT 1 FROM public.rental_contracts r WHERE r.id = rental_tenants.rental_contract_id AND r.owner_id = {UID}) OR {ADMIN}", None),
    ("rent_schedules", "rentora_rent_schedules_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.rental_contracts r WHERE r.id = rent_schedules.rental_contract_id AND {UID} IN (r.owner_id, r.tenant_id)) OR {ADMIN}", None),
    ("rent_payments", "rentora_rent_payments_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.rental_contracts r WHERE r.id = rent_payments.rental_contract_id AND {UID} IN (r.owner_id, r.tenant_id)) OR {ADMIN}", None),
    ("rent_payment_events", "rentora_rent_payment_events_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.rent_payments rp JOIN public.rental_contracts r ON r.id = rp.rental_contract_id WHERE rp.id = rent_payment_events.rent_payment_id AND {UID} IN (r.owner_id, r.tenant_id)) OR {ADMIN}", None),
    ("rent_reminders", "rentora_rent_reminders_read", "SELECT", "authenticated",
     f"tenant_id = {UID} OR EXISTS (SELECT 1 FROM public.rental_contracts r WHERE r.id = rent_reminders.rental_contract_id AND r.owner_id = {UID}) OR {ADMIN}", None),
    ("rent_adjustments", "rentora_rent_adjustments_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.rental_contracts r WHERE r.id = rent_adjustments.rental_contract_id AND {UID} IN (r.owner_id, r.tenant_id)) OR {ADMIN}", None),
    ("rental_agreements", "rentora_rental_agreements_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.rental_contracts r WHERE r.id = rental_agreements.rental_contract_id AND {UID} IN (r.owner_id, r.tenant_id)) OR {ADMIN}", None),
    ("agreement_participants", "rentora_agreement_participants_read", "SELECT", "authenticated",
     f"user_id = {UID} OR EXISTS (SELECT 1 FROM public.rental_agreements a JOIN public.rental_contracts r ON r.id = a.rental_contract_id WHERE a.id = agreement_participants.agreement_id AND {UID} IN (r.owner_id, r.tenant_id)) OR {ADMIN}", None),
    ("agreement_events", "rentora_agreement_events_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.rental_agreements a JOIN public.rental_contracts r ON r.id = a.rental_contract_id WHERE a.id = agreement_events.agreement_id AND {UID} IN (r.owner_id, r.tenant_id)) OR {ADMIN}", None),
    ("agreement_status_history", "rentora_agreement_history_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.rental_agreements a JOIN public.rental_contracts r ON r.id = a.rental_contract_id WHERE a.id = agreement_status_history.agreement_id AND {UID} IN (r.owner_id, r.tenant_id)) OR {ADMIN}", None),
    ("agreement_terms", "rentora_agreement_terms_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.rental_agreements a JOIN public.rental_contracts r ON r.id = a.rental_contract_id WHERE a.id = agreement_terms.agreement_id AND {UID} IN (r.owner_id, r.tenant_id)) OR {ADMIN}", None),
    ("agreement_versions", "rentora_agreement_versions_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.rental_agreements a JOIN public.rental_contracts r ON r.id = a.rental_contract_id WHERE a.id = agreement_versions.agreement_id AND {UID} IN (r.owner_id, r.tenant_id)) OR {ADMIN}", None),
    ("agreement_signatures", "rentora_agreement_signatures_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.rental_agreements a JOIN public.rental_contracts r ON r.id = a.rental_contract_id WHERE a.id = agreement_signatures.agreement_id AND {UID} IN (r.owner_id, r.tenant_id)) OR {ADMIN}", None),
    ("sale_transactions", "rentora_sale_transactions_read", "SELECT", "authenticated",
     f"{UID} IN (seller_id, buyer_id) OR EXISTS (SELECT 1 FROM public.properties p WHERE p.id = sale_transactions.property_id AND p.owner_id = {UID}) OR {ADMIN}", None),
    ("sale_participants", "rentora_sale_participants_read", "SELECT", "authenticated",
     f"user_id = {UID} OR EXISTS (SELECT 1 FROM public.sale_transactions s WHERE s.id = sale_participants.sale_transaction_id AND {UID} IN (s.seller_id, s.buyer_id)) OR {ADMIN}", None),
    ("sale_payment_schedules", "rentora_sale_payment_schedules_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.sale_transactions s WHERE s.id = sale_payment_schedules.sale_transaction_id AND {UID} IN (s.seller_id, s.buyer_id)) OR {ADMIN}", None),
    ("sale_payment_records", "rentora_sale_payment_records_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.sale_transactions s WHERE s.id = sale_payment_records.sale_transaction_id AND {UID} IN (s.seller_id, s.buyer_id)) OR {ADMIN}", None),
    ("sale_status_history", "rentora_sale_history_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.sale_transactions s WHERE s.id = sale_status_history.sale_transaction_id AND {UID} IN (s.seller_id, s.buyer_id)) OR {ADMIN}", None),
    ("sale_agreements", "rentora_sale_agreements_read", "SELECT", "authenticated",
     f"{UID} IN (seller_id, buyer_id) OR {ADMIN}", None),
    ("sale_agreement_signatures", "rentora_sale_signatures_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.sale_agreements a WHERE a.id = sale_agreement_signatures.agreement_id AND {UID} IN (a.seller_id, a.buyer_id)) OR {ADMIN}", None),
    ("payments", "rentora_payments_read", "SELECT", "authenticated",
     f"{UID} IN (owner_id, tenant_id, buyer_id) OR {ADMIN}", None),
    ("payment_submissions", "rentora_payment_submissions_read", "SELECT", "authenticated",
     f"submitted_by = {UID} OR EXISTS (SELECT 1 FROM public.payments p WHERE p.id = payment_submissions.payment_id AND {UID} IN (p.owner_id, p.tenant_id, p.buyer_id)) OR {ADMIN}", None),
    ("payment_receipts", "rentora_payment_receipts_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.payments p WHERE p.id = payment_receipts.payment_id AND {UID} IN (p.owner_id, p.tenant_id, p.buyer_id)) OR {ADMIN}", None),
    ("payment_events", "rentora_payment_events_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.payments p WHERE p.id = payment_events.payment_id AND {UID} IN (p.owner_id, p.tenant_id, p.buyer_id)) OR {ADMIN}", None),
    ("owner_payment_settings", "rentora_payment_settings_read", "SELECT", "authenticated",
     f"owner_id = {UID} OR EXISTS (SELECT 1 FROM public.rental_contracts r WHERE r.owner_id = owner_payment_settings.owner_id AND r.tenant_id = {UID} AND r.contract_status = 'ACTIVE') OR {ADMIN}", None),
    ("maintenance_requests", "rentora_maintenance_read", "SELECT", "authenticated",
     f"{UID} IN (owner_id, tenant_id) OR {ADMIN}", None),
    ("maintenance_requests", "rentora_maintenance_create", "INSERT", "authenticated", None,
     f"(tenant_id = {UID} AND EXISTS (SELECT 1 FROM public.rental_contracts r WHERE r.property_id = maintenance_requests.property_id AND r.tenant_id = {UID} AND r.contract_status = 'ACTIVE')) OR (owner_id = {UID} AND EXISTS (SELECT 1 FROM public.properties p WHERE p.id = maintenance_requests.property_id AND p.owner_id = {UID})) OR {ADMIN}"),
    ("maintenance_updates", "rentora_maintenance_updates_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.maintenance_requests m WHERE m.id = maintenance_updates.maintenance_id AND {UID} IN (m.owner_id, m.tenant_id)) OR {ADMIN}", None),
    ("maintenance_images", "rentora_maintenance_images_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.maintenance_requests m WHERE m.id = maintenance_images.maintenance_id AND {UID} IN (m.owner_id, m.tenant_id)) OR {ADMIN}", None),
    ("maintenance_assignments", "rentora_maintenance_assignments_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.maintenance_requests m WHERE m.id = maintenance_assignments.maintenance_id AND {UID} IN (m.owner_id, m.tenant_id)) OR {ADMIN}", None),
    ("maintenance_status_history", "rentora_maintenance_history_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.maintenance_requests m WHERE m.id = maintenance_status_history.maintenance_id AND {UID} IN (m.owner_id, m.tenant_id)) OR {ADMIN}", None),
    ("maintenance_completion_records", "rentora_maintenance_completion_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.maintenance_requests m WHERE m.id = maintenance_completion_records.maintenance_id AND {UID} IN (m.owner_id, m.tenant_id)) OR {ADMIN}", None),
    ("maintenance_expenses", "rentora_maintenance_expenses_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.maintenance_requests m WHERE m.id = maintenance_expenses.maintenance_id AND {UID} = m.owner_id) OR {ADMIN}", None),
    ("documents", "rentora_documents_read", "SELECT", "authenticated",
     f"owner_id = {UID} OR uploaded_by = {UID} OR (NOT is_private AND {ADMIN}) OR (rental_contract_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.rental_contracts r WHERE r.id = documents.rental_contract_id AND {UID} IN (r.owner_id, r.tenant_id)))", None),
    ("document_versions", "rentora_document_versions_read", "SELECT", "authenticated",
     f"EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_versions.document_id AND (d.owner_id = {UID} OR d.uploaded_by = {UID})) OR {ADMIN}", None),
    ("document_access_logs", "rentora_document_access_read", "SELECT", "authenticated",
     f"user_id = {UID} OR EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_access_logs.document_id AND d.owner_id = {UID}) OR {ADMIN}", None),
    ("notifications", "rentora_notifications_read", "SELECT", "authenticated",
     f"user_id = {UID} OR {ADMIN}", None),
    ("notifications", "rentora_notifications_update", "UPDATE", "authenticated",
     f"user_id = {UID}", f"user_id = {UID}"),
    ("notification_preferences", "rentora_notification_preferences_access", "ALL", "authenticated",
     f"user_id = {UID}", f"user_id = {UID}"),
    ("device_tokens", "rentora_device_tokens_read", "SELECT", "authenticated",
     f"user_id = {UID}", None),
    ("notification_delivery_logs", "rentora_delivery_logs_read", "SELECT", "authenticated",
     f"user_id = {UID} OR {ADMIN}", None),
    ("storage_records", "rentora_storage_records_read", "SELECT", "authenticated",
     f"user_id = {UID} OR EXISTS (SELECT 1 FROM public.properties p WHERE p.id = storage_records.property_id AND p.owner_id = {UID}) OR {ADMIN}", None),
    ("financial_categories", "rentora_financial_categories_read", "SELECT", "authenticated",
     "true", None),
    ("owner_expenses", "rentora_owner_expenses_read", "SELECT", "authenticated",
     f"owner_id = {UID} OR {ADMIN}", None),
    ("property_expenses", "rentora_property_expenses_read", "SELECT", "authenticated",
     f"owner_id = {UID} OR {ADMIN}", None),
    ("owner_income_records", "rentora_owner_income_read", "SELECT", "authenticated",
     f"owner_id = {UID} OR {ADMIN}", None),
    ("financial_reports", "rentora_financial_reports_read", "SELECT", "authenticated",
     f"owner_id = {UID} OR {ADMIN}", None),
    ("user_verifications", "rentora_user_verifications_read", "SELECT", "authenticated",
     ADMIN, None),
    ("property_approvals", "rentora_property_approvals_read", "SELECT", "authenticated",
     ADMIN, None),
    ("user_reports", "rentora_user_reports_read", "SELECT", "authenticated",
     ADMIN, None),
    ("audit_logs", "rentora_audit_logs_read", "SELECT", "authenticated",
     ADMIN, None),
    ("admin_actions", "rentora_admin_actions_read", "SELECT", "authenticated",
     ADMIN, None),
    ("platform_settings", "rentora_platform_settings_read", "SELECT", "authenticated",
     ADMIN, None),
    ("ai_predictions", "rentora_ai_predictions_read", "SELECT", "authenticated",
     f"user_id = {UID} OR {ADMIN}", None),
)


SAFE_COLUMNS = {
    "users": ("id", "full_name", "email", "phone", "role", "is_verified", "is_active"),
    "property_images": ("id", "property_id", "room_category", "is_cover", "display_order", "file_size", "created_at"),
    "maintenance_requests": (
        "id", "property_id", "tenant_id", "owner_id", "category", "description", "priority", "status",
        "assigned_provider_name", "problem_location", "problem_description", "worker_name", "worker_mobile",
        "assigned_service_category", "expected_visit_date", "expected_visit_time", "estimated_cost",
        "actual_cost", "assigned_at", "completion_notes", "additional_notes", "owner_response",
        "created_at", "updated_at",
    ),
    "maintenance_images": ("id", "maintenance_id", "image_type", "file_size", "created_at"),
    "documents": (
        "id", "owner_id", "property_id", "rental_contract_id", "uploaded_by", "document_type", "file_name",
        "file_size", "mime_type", "is_private", "expiry_date", "created_at",
    ),
    "document_versions": ("id", "document_id", "version", "file_hash", "created_at", "updated_at"),
    "document_access_logs": ("id", "document_id", "user_id", "action", "created_at"),
    "storage_records": ("id", "user_id", "property_id", "document_id", "storage_bucket", "file_type", "file_size", "created_at"),
    "device_tokens": ("id", "user_id", "platform", "device_id", "is_active", "created_at", "updated_at"),
    "notification_delivery_logs": ("id", "user_id", "device_token_id", "category", "reference_type", "reference_id", "status", "created_at"),
    "payments": (
        "id", "payment_reference", "rental_contract_id", "owner_id", "tenant_id", "buyer_id", "enquiry_id",
        "property_id", "amount", "currency", "payment_purpose", "payment_type", "payment_method",
        "transaction_reference", "payment_date", "due_date", "payment_status", "verified_at", "verified_by",
        "rejection_reason", "created_at", "updated_at",
    ),
    "payment_submissions": ("id", "payment_id", "utr_reference", "submitted_by", "submission_status", "created_at", "updated_at"),
    "payment_receipts": ("id", "payment_id", "receipt_number", "generated_at"),
    "owner_payment_settings": (
        "id", "owner_id", "upi_id", "display_name", "mobile_number", "instructions", "accepted_methods",
        "is_active", "created_at", "updated_at",
    ),
    "financial_reports": (
        "id", "owner_id", "period_start", "period_end", "report_type", "created_at", "updated_at",
    ),
    "rental_agreements": (
        "id", "rental_contract_id", "agreement_status", "owner_signature_status", "tenant_signature_status",
        "start_date", "end_date", "agreement_number", "agreement_type", "structured_terms", "version",
        "change_request", "rejection_reason", "created_at", "updated_at",
    ),
    "agreement_versions": ("id", "agreement_id", "version", "document_hash", "content", "created_at", "updated_at"),
    "agreement_signatures": (
        "id", "agreement_id", "user_id", "role", "agreement_version", "document_hash", "signed_at",
        "created_at", "updated_at",
    ),
    "sale_agreements": (
        "id", "property_id", "seller_id", "buyer_id", "agreement_number", "version", "agreement_status",
        "structured_terms", "document_hash", "seller_signature_status", "buyer_signature_status",
        "seller_signed_at", "buyer_signed_at", "change_request", "rejection_reason", "created_at", "updated_at",
    ),
    "sale_agreement_signatures": (
        "id", "agreement_id", "user_id", "role", "agreement_version", "document_hash", "signed_at",
        "created_at", "updated_at",
    ),
}


def _quote(bind, identifier):
    return bind.dialect.identifier_preparer.quote(identifier)


def _create_policy(table, name, command, roles, using, check):
    bind = op.get_bind()
    table_name = _quote(bind, table)
    policy_name = _quote(bind, name)
    sql = f"CREATE POLICY {policy_name} ON public.{table_name} FOR {command} TO {roles}"
    if using is not None:
        sql += f" USING ({using})"
    if check is not None:
        sql += f" WITH CHECK ({check})"
    op.execute(sql)


def upgrade():
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        raise RuntimeError("RLS policies require PostgreSQL")

    op.execute(
        """
        CREATE OR REPLACE FUNCTION public.rentora_is_admin()
        RETURNS boolean
        LANGUAGE sql
        STABLE
        SECURITY DEFINER
        SET search_path = pg_catalog, public, auth, pg_temp
        AS $function$
            SELECT EXISTS (
                SELECT 1 FROM public.users u
                WHERE u.id = auth.uid()::text AND u.role = 'ADMIN' AND u.is_active
            )
        $function$
        """
    )
    op.execute(
        """
        CREATE OR REPLACE FUNCTION public.rentora_is_owner()
        RETURNS boolean
        LANGUAGE sql
        STABLE
        SECURITY DEFINER
        SET search_path = pg_catalog, public, auth, pg_temp
        AS $function$
            SELECT EXISTS (
                SELECT 1 FROM public.users u
                WHERE u.id = auth.uid()::text AND u.role = 'OWNER' AND u.is_active
            )
        $function$
        """
    )
    op.execute("REVOKE ALL ON FUNCTION public.rentora_is_admin() FROM PUBLIC")
    op.execute("REVOKE ALL ON FUNCTION public.rentora_is_owner() FROM PUBLIC")
    op.execute("GRANT EXECUTE ON FUNCTION public.rentora_is_admin() TO authenticated")
    op.execute("GRANT EXECUTE ON FUNCTION public.rentora_is_owner() TO authenticated")

    tables = sa.inspect(bind).get_table_names(schema="public")
    for table in tables:
        quoted_table = _quote(bind, table)
        op.execute(f"ALTER TABLE public.{quoted_table} ENABLE ROW LEVEL SECURITY")
        op.execute(
            f"DROP POLICY IF EXISTS rentora_deny_direct_by_default ON public.{quoted_table}"
        )
        op.execute(
            f"""
            CREATE POLICY rentora_deny_direct_by_default ON public.{quoted_table}
            FOR ALL TO anon, authenticated USING (false) WITH CHECK (false)
            """
        )

    for table, name, command, roles, using, check in POLICIES:
        _create_policy(table, name, command, roles, using, check)

    op.execute(
        "REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated"
    )
    op.execute(
        "REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated"
    )
    op.execute("GRANT USAGE ON SCHEMA public TO anon, authenticated")
    op.execute("GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role")
    op.execute("GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role")

    op.execute("GRANT SELECT ON public.properties, public.property_categories TO anon")
    op.execute("GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated")

    for table, columns in SAFE_COLUMNS.items():
        quoted_table = _quote(bind, table)
        op.execute(
            f"REVOKE SELECT ON TABLE public.{quoted_table} FROM PUBLIC, anon, authenticated"
        )
        quoted_columns = ", ".join(_quote(bind, column) for column in columns)
        op.execute(
            f"GRANT SELECT ({quoted_columns}) ON TABLE public.{quoted_table} TO authenticated"
        )
        op.execute(f"GRANT ALL PRIVILEGES ON TABLE public.{quoted_table} TO service_role")

    op.execute(
        "GRANT SELECT (full_name, phone) ON TABLE public.users TO authenticated"
    )
    op.execute(
        "GRANT UPDATE (full_name, phone) ON TABLE public.users TO authenticated"
    )
    op.execute("GRANT SELECT ON public.properties TO authenticated")
    op.execute("GRANT SELECT ON public.property_categories TO authenticated")


def downgrade():
    bind = op.get_bind()
    for table, name, _, _, _, _ in reversed(POLICIES):
        quoted_table = _quote(bind, table)
        quoted_policy = _quote(bind, name)
        op.execute(
            f"DROP POLICY IF EXISTS {quoted_policy} ON public.{quoted_table}"
        )
    for table in sa.inspect(bind).get_table_names(schema="public"):
        quoted_table = _quote(bind, table)
        op.execute(
            f"DROP POLICY IF EXISTS rentora_deny_direct_by_default ON public.{quoted_table}"
        )
    op.execute("DROP FUNCTION IF EXISTS public.rentora_is_owner()")
    op.execute("DROP FUNCTION IF EXISTS public.rentora_is_admin()")

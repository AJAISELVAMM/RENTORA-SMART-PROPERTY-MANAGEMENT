"""Align property and property_images RLS policies for published/available listings.

Revision ID: 0018
Revises: 0017
Create Date: 2026-12-16
"""

from alembic import op


revision = "0018"
down_revision = "0017"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    # Ensure published/approved & available properties are readable under RLS
    op.execute("DROP POLICY IF EXISTS rentora_properties_public_anon ON public.properties")
    op.execute(
        """
        CREATE POLICY rentora_properties_public_anon ON public.properties
        FOR SELECT TO anon
        USING (approval_status IN ('APPROVED', 'PUBLISHED') AND status = 'AVAILABLE')
        """
    )

    op.execute("DROP POLICY IF EXISTS rentora_properties_read ON public.properties")
    op.execute(
        """
        CREATE POLICY rentora_properties_read ON public.properties
        FOR SELECT TO authenticated
        USING (
            (approval_status IN ('APPROVED', 'PUBLISHED') AND status = 'AVAILABLE')
            OR owner_id = auth.uid()::text
            OR public.rentora_is_admin()
        )
        """
    )

    # Allow reading property_images for published & available properties (without exposing storage_path)
    op.execute("DROP POLICY IF EXISTS rentora_property_images_public_anon ON public.property_images")
    op.execute(
        """
        CREATE POLICY rentora_property_images_public_anon ON public.property_images
        FOR SELECT TO anon
        USING (
            EXISTS (
                SELECT 1 FROM public.properties p
                WHERE p.id = property_images.property_id
                  AND p.approval_status IN ('APPROVED', 'PUBLISHED')
                  AND p.status = 'AVAILABLE'
            )
        )
        """
    )

    op.execute("DROP POLICY IF EXISTS rentora_property_images_read ON public.property_images")
    op.execute(
        """
        CREATE POLICY rentora_property_images_read ON public.property_images
        FOR SELECT TO authenticated
        USING (
            EXISTS (
                SELECT 1 FROM public.properties p
                WHERE p.id = property_images.property_id
                  AND (
                      (p.approval_status IN ('APPROVED', 'PUBLISHED') AND p.status = 'AVAILABLE')
                      OR p.owner_id = auth.uid()::text
                  )
            )
            OR public.rentora_is_admin()
        )
        """
    )

    op.execute("REVOKE SELECT ON TABLE public.property_images FROM PUBLIC, anon, authenticated")
    op.execute(
        'GRANT SELECT ("id", "property_id", "image_url", "room_category", "is_cover", "display_order", "file_size", "created_at") '
        "ON TABLE public.property_images TO anon, authenticated"
    )


def downgrade():
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    op.execute("REVOKE SELECT ON TABLE public.property_images FROM PUBLIC, anon, authenticated")
    op.execute(
        'GRANT SELECT ("id", "property_id", "room_category", "is_cover", "display_order", "file_size", "created_at") '
        "ON TABLE public.property_images TO authenticated"
    )
    op.execute("DROP POLICY IF EXISTS rentora_property_images_public_anon ON public.property_images")
    op.execute("DROP POLICY IF EXISTS rentora_property_images_read ON public.property_images")
    op.execute(
        """
        CREATE POLICY rentora_property_images_read ON public.property_images
        FOR SELECT TO authenticated
        USING (
            EXISTS (
                SELECT 1 FROM public.properties p
                WHERE p.id = property_images.property_id
                  AND p.owner_id = auth.uid()::text
            )
            OR public.rentora_is_admin()
        )
        """
    )

    op.execute("DROP POLICY IF EXISTS rentora_properties_public_anon ON public.properties")
    op.execute(
        """
        CREATE POLICY rentora_properties_public_anon ON public.properties
        FOR SELECT TO anon
        USING (approval_status = 'APPROVED' AND status = 'AVAILABLE')
        """
    )
    op.execute("DROP POLICY IF EXISTS rentora_properties_read ON public.properties")
    op.execute(
        """
        CREATE POLICY rentora_properties_read ON public.properties
        FOR SELECT TO authenticated
        USING (
            (approval_status = 'APPROVED' AND status = 'AVAILABLE')
            OR owner_id = auth.uid()::text
            OR public.rentora_is_admin()
        )
        """
    )

"""Provision Supabase Storage buckets and strict object access policies.

Revision ID: 0021
Revises: 0020
Create Date: 2026-12-18
"""

from alembic import op


revision = "0021"
down_revision = "0020"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    op.execute(
        """
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1
                FROM information_schema.tables
                WHERE table_schema = 'storage' AND table_name = 'buckets'
            ) THEN
                INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
                VALUES
                    ('property-images', 'property-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
                    ('profile-images', 'profile-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
                    ('owner-upi-qr', 'owner-upi-qr', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
                    ('property-documents', 'property-documents', false, 10485760, ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
                    ('agreement-documents', 'agreement-documents', false, 10485760, ARRAY['application/pdf']),
                    ('payment-proofs', 'payment-proofs', false, 10485760, ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
                    ('maintenance-images', 'maintenance-images', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
                ON CONFLICT (id) DO UPDATE SET
                    public = EXCLUDED.public,
                    file_size_limit = EXCLUDED.file_size_limit,
                    allowed_mime_types = EXCLUDED.allowed_mime_types;
            END IF;
        EXCEPTION WHEN insufficient_privilege THEN
            NULL;
        END $$;
        """
    )

    op.execute(
        """
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1
                FROM information_schema.tables
                WHERE table_schema = 'storage' AND table_name = 'objects'
            ) THEN
                IF NOT EXISTS (
                    SELECT 1 FROM pg_policies
                    WHERE schemaname = 'storage' AND tablename = 'objects'
                      AND policyname = 'rentora_public_media_read'
                ) THEN
                    CREATE POLICY rentora_public_media_read
                    ON storage.objects
                    FOR SELECT
                    TO anon, authenticated
                    USING (bucket_id IN ('property-images', 'profile-images'));
                END IF;
            END IF;
        EXCEPTION WHEN insufficient_privilege THEN
            NULL;
        END $$;
        """
    )


def downgrade():
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    op.execute(
        """
        DO $$
        BEGIN
            DROP POLICY IF EXISTS rentora_public_media_read ON storage.objects;
        EXCEPTION WHEN insufficient_privilege THEN
            NULL;
        END $$;
        """
    )

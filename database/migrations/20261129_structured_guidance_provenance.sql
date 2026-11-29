-- Add structured provenance to each disease-guidance fact and pesticide rate.
-- Existing rows remain unverified until a reviewer checks the exact claim.
DO $$
DECLARE
    target_table TEXT;
BEGIN
    FOREACH target_table IN ARRAY ARRAY['diseases', 'symptoms', 'causes', 'treatments', 'prevention'] LOOP
        EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS source_title TEXT', target_table);
        EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS source_publisher TEXT', target_table);
        EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS source_publication_date DATE', target_table);
        EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS source_accessed_at DATE', target_table);
        EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS source_supports TEXT', target_table);
        EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT ''unverified''', target_table);
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = target_table || '_verification_status_check' AND conrelid = format('public.%I', target_table)::regclass) THEN
            EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (verification_status IN (''unverified'', ''in_review'', ''verified'', ''rejected'')) NOT VALID', target_table, target_table || '_verification_status_check');
        END IF;
    END LOOP;
END $$;

ALTER TABLE public.application_rates
    ADD COLUMN IF NOT EXISTS source_title TEXT,
    ADD COLUMN IF NOT EXISTS source_publisher TEXT,
    ADD COLUMN IF NOT EXISTS source_publication_date DATE,
    ADD COLUMN IF NOT EXISTS source_accessed_at DATE,
    ADD COLUMN IF NOT EXISTS source_supports TEXT,
    ADD COLUMN IF NOT EXISTS product_formulation TEXT,
    ADD COLUMN IF NOT EXISTS source_url TEXT,
    ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'unverified';

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'application_rates_verification_status_check' AND conrelid = 'public.application_rates'::regclass) THEN
        ALTER TABLE public.application_rates
            ADD CONSTRAINT application_rates_verification_status_check
            CHECK (verification_status IN ('unverified', 'in_review', 'verified', 'rejected')) NOT VALID;
    END IF;
END $$;

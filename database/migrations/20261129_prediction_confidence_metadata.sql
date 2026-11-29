-- Preserve the model's uncertainty state with each history row.
-- Existing rows default to unaccepted so a legacy candidate is never upgraded
-- into a confirmed diagnosis during migration.
ALTER TABLE public.predictions
    ADD COLUMN IF NOT EXISTS confidence_tier TEXT,
    ADD COLUMN IF NOT EXISTS diagnosis_accepted BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS is_healthy BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS confidence_margin DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS class_id TEXT,
    ADD COLUMN IF NOT EXISTS canonical_key TEXT;

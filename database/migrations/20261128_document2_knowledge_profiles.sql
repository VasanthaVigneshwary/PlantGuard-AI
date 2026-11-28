-- Store the supplied Document 2 knowledge as a separate, provenance-aware layer.
-- Imported facts remain unavailable to the verified guidance API until reviewed.
CREATE TABLE IF NOT EXISTS public.disease_knowledge_profiles (
    class_id VARCHAR(8) PRIMARY KEY
        CHECK (class_id ~ '^class_(0[0-9]|[12][0-9]|3[0-7])$'),
    canonical_key VARCHAR(100) NOT NULL UNIQUE,
    payload JSONB NOT NULL,
    source_document TEXT NOT NULL,
    source_sha256 CHAR(64) NOT NULL
        CHECK (source_sha256 ~ '^[0-9a-f]{64}$'),
    payload_sha256 CHAR(64) NOT NULL
        CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
    source_url TEXT,
    source_verified BOOLEAN NOT NULL DEFAULT FALSE,
    reviewer_notes TEXT,
    reviewed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (NOT source_verified OR (
        source_url IS NOT NULL AND reviewer_notes IS NOT NULL AND reviewed_at IS NOT NULL
    ))
);

CREATE INDEX IF NOT EXISTS idx_disease_knowledge_profiles_canonical_key
    ON public.disease_knowledge_profiles (canonical_key);

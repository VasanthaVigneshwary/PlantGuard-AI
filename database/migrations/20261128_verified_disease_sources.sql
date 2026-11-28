-- Optional provenance for disease guidance. Existing rows stay unverified until
-- a reviewer checks the exact content against the cited agricultural source.
ALTER TABLE diseases ADD COLUMN IF NOT EXISTS source_url TEXT;
ALTER TABLE diseases ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE symptoms ADD COLUMN IF NOT EXISTS source_url TEXT;
ALTER TABLE symptoms ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE causes ADD COLUMN IF NOT EXISTS source_url TEXT;
ALTER TABLE causes ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE prevention ADD COLUMN IF NOT EXISTS source_url TEXT;
ALTER TABLE prevention ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE treatments ADD COLUMN IF NOT EXISTS source_url TEXT;
ALTER TABLE treatments ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT FALSE;

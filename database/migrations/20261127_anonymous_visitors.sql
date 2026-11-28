-- Adds a stable, non-reversible browser identity key without changing existing rows.
-- Apply once to the application's PostgreSQL database before deploying anonymous history.
ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS anonymous_key character(64);

CREATE UNIQUE INDEX IF NOT EXISTS users_anonymous_key_unique
    ON public.users (anonymous_key);

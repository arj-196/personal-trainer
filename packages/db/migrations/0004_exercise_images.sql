-- Exercise images served by the web app (see docs/adr/0005): copies of catalog
-- images ('catalog-<slug>') and AI-generated ones ('ai-<uuid>'). Rows are never
-- replaced, so an id always serves the same picture.
CREATE TABLE IF NOT EXISTS exercise_images (
    id TEXT PRIMARY KEY,
    exercise_name TEXT NOT NULL,
    name_key TEXT NOT NULL,
    source TEXT NOT NULL CHECK (source IN ('catalog', 'generated')),
    status TEXT NOT NULL CHECK (status IN ('draft', 'approved')),
    content_type TEXT NOT NULL,
    data BYTEA NOT NULL,
    origin TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    approved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS exercise_images_generated_idx
    ON exercise_images(name_key, approved_at DESC)
    WHERE source = 'generated' AND status = 'approved';

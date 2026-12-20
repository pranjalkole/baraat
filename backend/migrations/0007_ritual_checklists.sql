CREATE TABLE IF NOT EXISTS checklist_items (
    id TEXT PRIMARY KEY,
    wedding_id TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
    event_id TEXT REFERENCES wedding_events(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'ritual'
        CHECK (category IN ('ritual', 'samagri', 'attire', 'gifting', 'logistics', 'vendor', 'other')),
    side TEXT NOT NULL DEFAULT 'shared'
        CHECK (side IN ('bride', 'groom', 'shared')),
    assigned_to TEXT,
    notes TEXT,
    is_completed INTEGER NOT NULL DEFAULT 0,
    source_template TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_checklist_wedding ON checklist_items(wedding_id);
CREATE INDEX IF NOT EXISTS idx_checklist_event ON checklist_items(event_id);

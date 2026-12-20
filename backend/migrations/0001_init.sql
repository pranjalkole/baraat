CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS weddings (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    culture_template TEXT NOT NULL DEFAULT 'custom',
    primary_date TEXT,
    city TEXT,
    created_at TEXT NOT NULL
);

-- Modular event system: no hardcoded culture-specific event names in schema.
-- `category` classifies events across traditions (pre_wedding, ceremony, reception, other).
-- `metadata_json` stores extensible culture-specific attributes (e.g. ritual_tags, side_hosted).
CREATE TABLE IF NOT EXISTS wedding_events (
    id TEXT PRIMARY KEY,
    wedding_id TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'ceremony' CHECK (category IN ('pre_wedding', 'ceremony', 'reception', 'other')),
    description TEXT,
    starts_at TEXT,
    ends_at TEXT,
    venue_name TEXT,
    venue_address TEXT,
    venue_map_url TEXT,
    dress_code TEXT,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS households (
    id TEXT PRIMARY KEY,
    wedding_id TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    side TEXT NOT NULL DEFAULT 'mutual' CHECK (side IN ('bride', 'groom', 'mutual')),
    vip_tier TEXT NOT NULL DEFAULT 'standard' CHECK (vip_tier IN ('vip', 'family', 'standard')),
    phone TEXT,
    rsvp_token TEXT NOT NULL UNIQUE,
    needs_accommodation INTEGER NOT NULL DEFAULT 0,
    arrival_at TEXT,
    arrival_mode TEXT,
    arrival_notes TEXT,
    departure_at TEXT,
    notes TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS guests (
    id TEXT PRIMARY KEY,
    household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    is_child INTEGER NOT NULL DEFAULT 0,
    dietary_notes TEXT,
    phone TEXT
);

CREATE TABLE IF NOT EXISTS event_invites (
    event_id TEXT NOT NULL REFERENCES wedding_events(id) ON DELETE CASCADE,
    household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    PRIMARY KEY (event_id, household_id)
);

CREATE TABLE IF NOT EXISTS rsvps (
    event_id TEXT NOT NULL REFERENCES wedding_events(id) ON DELETE CASCADE,
    guest_id TEXT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'attending', 'declined')),
    updated_at TEXT NOT NULL,
    PRIMARY KEY (event_id, guest_id)
);

CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    wedding_id TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
    hotel_name TEXT NOT NULL,
    room_number TEXT NOT NULL,
    room_type TEXT NOT NULL DEFAULT 'double',
    capacity INTEGER NOT NULL DEFAULT 2,
    check_in TEXT,
    check_out TEXT,
    notes TEXT
);

CREATE TABLE IF NOT EXISTS room_assignments (
    room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    PRIMARY KEY (room_id, household_id)
);

CREATE INDEX IF NOT EXISTS idx_weddings_owner ON weddings(owner_id);
CREATE INDEX IF NOT EXISTS idx_events_wedding ON wedding_events(wedding_id);
CREATE INDEX IF NOT EXISTS idx_households_wedding ON households(wedding_id);
CREATE INDEX IF NOT EXISTS idx_guests_household ON guests(household_id);
CREATE INDEX IF NOT EXISTS idx_rooms_wedding ON rooms(wedding_id);

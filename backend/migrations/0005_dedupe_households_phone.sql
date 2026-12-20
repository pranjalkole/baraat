-- 1. Build mapping of duplicate household_id -> canonical (earliest) household_id by normalized phone
CREATE TEMP TABLE _hh_phone_canon AS
SELECT
    h.id AS dup_id,
    (
        SELECT h2.id
        FROM households h2
        WHERE h2.wedding_id = h.wedding_id
          AND h2.phone IS NOT NULL
          AND TRIM(h2.phone) != ''
          AND REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(h2.phone), '+', ''), ' ', ''), '-', ''), '(', ''), ')', '')
            = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(h.phone), '+', ''), ' ', ''), '-', ''), '(', ''), ')', '')
        ORDER BY h2.created_at ASC, h2.rowid ASC
        LIMIT 1
    ) AS canon_id
FROM households h
WHERE h.phone IS NOT NULL
  AND TRIM(h.phone) != '';

-- 2. Move event_invites, room_assignments, and whatsapp_messages to canonical household
INSERT OR IGNORE INTO event_invites (event_id, household_id)
SELECT ei.event_id, c.canon_id
FROM event_invites ei
JOIN _hh_phone_canon c ON c.dup_id = ei.household_id
WHERE c.dup_id != c.canon_id;

INSERT OR IGNORE INTO room_assignments (room_id, household_id)
SELECT ra.room_id, c.canon_id
FROM room_assignments ra
JOIN _hh_phone_canon c ON c.dup_id = ra.household_id
WHERE c.dup_id != c.canon_id;

UPDATE whatsapp_messages
SET household_id = (
    SELECT c.canon_id FROM _hh_phone_canon c WHERE c.dup_id = whatsapp_messages.household_id
)
WHERE household_id IN (SELECT dup_id FROM _hh_phone_canon WHERE dup_id != canon_id);

-- 3. Move non-duplicate guests from duplicate households to the canonical household
UPDATE guests
SET household_id = (
    SELECT c.canon_id FROM _hh_phone_canon c WHERE c.dup_id = guests.household_id
)
WHERE household_id IN (SELECT dup_id FROM _hh_phone_canon WHERE dup_id != canon_id)
  AND NOT EXISTS (
      SELECT 1
      FROM guests existing
      JOIN _hh_phone_canon c ON c.dup_id = guests.household_id
      WHERE existing.household_id = c.canon_id
        AND LOWER(TRIM(existing.full_name)) = LOWER(TRIM(guests.full_name))
  );

-- 4. Remove duplicate households (colliding guests & duplicate invites cascade)
DELETE FROM households
WHERE id IN (SELECT dup_id FROM _hh_phone_canon WHERE dup_id != canon_id);

DROP TABLE _hh_phone_canon;

-- 5. Enforce unique normalized non-empty phone per wedding going forward
CREATE UNIQUE INDEX IF NOT EXISTS idx_households_wedding_phone_unique
    ON households(
        wedding_id,
        REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(phone), '+', ''), ' ', ''), '-', ''), '(', ''), ')', '')
    )
    WHERE phone IS NOT NULL AND TRIM(phone) != '';

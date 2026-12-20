ALTER TABLE guests
ADD COLUMN dietary_pref TEXT NOT NULL DEFAULT 'unspecified'
CHECK (dietary_pref IN ('unspecified', 'vegetarian', 'jain', 'vegan', 'eggetarian', 'non_veg', 'other'));

ALTER TABLE guests
ADD COLUMN allergies TEXT;

-- Best-effort backfill from existing free-text dietary_notes (check 'non-veg' before 'veg')
UPDATE guests
SET dietary_pref = 'jain'
WHERE dietary_pref = 'unspecified'
  AND LOWER(COALESCE(dietary_notes, '')) LIKE '%jain%';

UPDATE guests
SET dietary_pref = 'vegan'
WHERE dietary_pref = 'unspecified'
  AND LOWER(COALESCE(dietary_notes, '')) LIKE '%vegan%';

UPDATE guests
SET dietary_pref = 'non_veg'
WHERE dietary_pref = 'unspecified'
  AND (
    LOWER(COALESCE(dietary_notes, '')) LIKE '%non-veg%'
    OR LOWER(COALESCE(dietary_notes, '')) LIKE '%non veg%'
    OR LOWER(COALESCE(dietary_notes, '')) LIKE '%nonveg%'
  );

UPDATE guests
SET dietary_pref = 'vegetarian'
WHERE dietary_pref = 'unspecified'
  AND (
    LOWER(COALESCE(dietary_notes, '')) LIKE '%vegetarian%'
    OR LOWER(COALESCE(dietary_notes, '')) LIKE '%veg%'
  );

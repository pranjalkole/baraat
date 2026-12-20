-- Replace single primary_date with a nullable wedding date range (start_date, end_date).
ALTER TABLE weddings RENAME COLUMN primary_date TO start_date;
ALTER TABLE weddings ADD COLUMN end_date TEXT;

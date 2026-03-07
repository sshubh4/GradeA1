-- One-time migration: add schedule columns to existing courses table (for Create Course feature).
-- Run this on existing databases (e.g. on Aptitude) if courses table lacks these columns.
-- Run once; if columns already exist, the statements will error (safe to ignore).

ALTER TABLE courses ADD COLUMN schedule_days VARCHAR(64) NULL;
ALTER TABLE courses ADD COLUMN schedule_start VARCHAR(16) NULL;
ALTER TABLE courses ADD COLUMN schedule_end VARCHAR(16) NULL;

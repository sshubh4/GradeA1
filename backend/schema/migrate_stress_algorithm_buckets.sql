-- Stress algorithm (3-bucket doc): Q4 clarity + Q12 commitments JSON (non–time-sensitive items).
-- Run once if columns are missing:
-- mysql -u ... dbname < backend/schema/migrate_stress_algorithm_buckets.sql

-- If a column already exists, skip that line or run only the missing ALTERs.

ALTER TABLE user_onboarding ADD COLUMN clarity_frequency VARCHAR(32) NULL AFTER career_prep_hours;
ALTER TABLE user_onboarding ADD COLUMN clarity_delay VARCHAR(8) NULL AFTER clarity_frequency;
ALTER TABLE user_onboarding ADD COLUMN commitments_json TEXT NULL AFTER clarity_delay;

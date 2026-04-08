-- Migration: course settings fields (grading + dates)
-- From repo root:
--   mysql -u root -p cse442_2026_spring_team_b_db < backend/schema/migrate_course_settings.sql

ALTER TABLE courses
  ADD COLUMN grading_criteria TEXT NULL;

ALTER TABLE courses
  ADD COLUMN course_start_date DATE NULL;

ALTER TABLE courses
  ADD COLUMN course_end_date DATE NULL;


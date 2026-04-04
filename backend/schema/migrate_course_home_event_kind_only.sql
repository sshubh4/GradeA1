-- Run this if migrate_course_home.sql partially applied (instructor_name exists but event_kind missing)
-- mysql -u root -p cse442_2026_spring_team_b_db < schema/migrate_course_home_event_kind_only.sql

ALTER TABLE deadlines ADD COLUMN event_kind VARCHAR(16) NOT NULL DEFAULT 'assignment' AFTER color;

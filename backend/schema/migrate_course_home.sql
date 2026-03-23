-- Course home: instructor display + deadline type (assignment vs exam)
-- Run once on existing databases.
-- If you already have instructor_name but still need event_kind, use migrate_course_home_event_kind_only.sql instead.

ALTER TABLE courses ADD COLUMN instructor_name VARCHAR(255) NULL AFTER title;
ALTER TABLE deadlines ADD COLUMN event_kind VARCHAR(16) NOT NULL DEFAULT 'assignment' AFTER color;

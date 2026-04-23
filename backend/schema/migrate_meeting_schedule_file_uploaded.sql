-- Instructor "meeting schedule file upload" completion flag (course_schedule_upload.php sets to 1).
-- UI: show per-course upload tab only while 0; hide after first successful file upload.
-- One-time UPDATE hides the tab for existing courses that already have a schedule from the old homepage or create-course flow.

ALTER TABLE courses ADD COLUMN meeting_schedule_file_uploaded TINYINT(1) NOT NULL DEFAULT 0;

UPDATE courses SET meeting_schedule_file_uploaded = 1;

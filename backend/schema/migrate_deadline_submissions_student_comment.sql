-- One-time fix for databases where deadline_submissions was created before student_comment existed.
-- Safe to run once. If you see "Duplicate column name 'student_comment'", the column is already there.
--
--   mysql -u USER -p DBNAME < backend/schema/migrate_deadline_submissions_student_comment.sql

ALTER TABLE deadline_submissions
  ADD COLUMN student_comment TEXT NULL AFTER file_size;

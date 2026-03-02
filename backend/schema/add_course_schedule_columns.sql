-- Migration: Add schedule columns to courses table for dynamic next_class computation
-- Run on existing DB: mysql -u user -p database < add_course_schedule_columns.sql
-- Skip if columns already exist.

ALTER TABLE courses ADD COLUMN schedule_days VARCHAR(64) NULL AFTER progress;
ALTER TABLE courses ADD COLUMN schedule_start VARCHAR(16) NULL AFTER schedule_days;
ALTER TABLE courses ADD COLUMN schedule_end VARCHAR(16) NULL AFTER schedule_start;

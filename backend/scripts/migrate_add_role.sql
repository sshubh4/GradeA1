-- One-time migration: add role column for instructor/student distinction.
-- Run on existing databases. New installs use users.sql with role included.
ALTER TABLE users ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'student';
UPDATE users SET role = 'instructor' WHERE email IN ('testinstructor@example.com', 'instructor@example.com');

-- One-time migration: add password reset columns to existing users table.
-- Run this on existing databases (e.g. on Aptitude) after pulling the new schema.
-- New installs that run users.sql from scratch already include these columns.
-- Run once; if columns already exist, the statements will error (safe to ignore).

ALTER TABLE users ADD COLUMN password_reset_token VARCHAR(64) NULL;
ALTER TABLE users ADD COLUMN password_reset_expires DATETIME NULL;
ALTER TABLE users ADD INDEX idx_password_reset_token (password_reset_token);

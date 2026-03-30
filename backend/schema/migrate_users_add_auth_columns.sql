-- Add auth/reset/session columns for older users tables.
-- Safe to run on existing databases that were created before these fields were added.

ALTER TABLE users
    ADD COLUMN auth_token VARCHAR(64) NULL,
    ADD COLUMN token_expires DATETIME NULL,
    ADD COLUMN password_reset_token VARCHAR(64) NULL,
    ADD COLUMN password_reset_expires DATETIME NULL,
    ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;

-- Allow multiple accounts with the same display name; email stays unique.
-- Run once on existing databases that were created with username UNIQUE.
-- If DROP INDEX fails, run: SHOW INDEX FROM users; and adjust the index name.

ALTER TABLE users DROP INDEX username;

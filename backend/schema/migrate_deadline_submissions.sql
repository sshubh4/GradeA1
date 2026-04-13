-- Migrate deadline_submissions for fresh and legacy databases.
--
-- 1) CREATE TABLE IF NOT EXISTS — creates the full table when missing (does not change an existing table).
-- 2) Idempotent ALTER blocks — add columns / index when absent (fixes old tables created without them).
--
--   mysql -u … -p cse442_2026_spring_team_b_db < backend/schema/migrate_deadline_submissions.sql

CREATE TABLE IF NOT EXISTS deadline_submissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    deadline_id INT NOT NULL,
    stored_filename VARCHAR(255) NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    mime_type VARCHAR(128) DEFAULT NULL,
    file_size INT UNSIGNED NOT NULL DEFAULT 0,
    student_comment TEXT NULL,
    submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_user_deadline (user_id, deadline_id),
    INDEX idx_deadline_id (deadline_id),
    CONSTRAINT fk_ds_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_ds_deadline FOREIGN KEY (deadline_id) REFERENCES deadlines(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @ds_db := DATABASE();

-- mime_type (older tables may omit it)
SET @ds_sql := (
    SELECT IF(
        COUNT(*) > 0,
        'SELECT 1',
        'ALTER TABLE deadline_submissions ADD COLUMN mime_type VARCHAR(128) DEFAULT NULL AFTER original_filename'
    )
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = @ds_db
      AND TABLE_NAME = 'deadline_submissions'
      AND COLUMN_NAME = 'mime_type'
);
PREPARE ds_stmt FROM @ds_sql;
EXECUTE ds_stmt;
DEALLOCATE PREPARE ds_stmt;

-- student_comment (optional instructor-facing note)
SET @ds_sql := (
    SELECT IF(
        COUNT(*) > 0,
        'SELECT 1',
        'ALTER TABLE deadline_submissions ADD COLUMN student_comment TEXT NULL AFTER file_size'
    )
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = @ds_db
      AND TABLE_NAME = 'deadline_submissions'
      AND COLUMN_NAME = 'student_comment'
);
PREPARE ds_stmt FROM @ds_sql;
EXECUTE ds_stmt;
DEALLOCATE PREPARE ds_stmt;

-- idx_deadline_id (legacy table without this secondary index)
SET @ds_sql := (
    SELECT IF(
        COUNT(*) > 0,
        'SELECT 1',
        'CREATE INDEX idx_deadline_id ON deadline_submissions (deadline_id)'
    )
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = @ds_db
      AND TABLE_NAME = 'deadline_submissions'
      AND INDEX_NAME = 'idx_deadline_id'
);
PREPARE ds_stmt FROM @ds_sql;
EXECUTE ds_stmt;
DEALLOCATE PREPARE ds_stmt;

-- Student file submissions for schedule deadlines (one row per student per deadline).
-- The API also auto-creates this table on first use; this file is for manual / prod DBA runs.
--
--   mysql -u ... -p DBNAME < backend/schema/deadline_submissions.sql
--
-- Prefer migrate_deadline_submissions.sql for existing DBs (adds missing columns / index).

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

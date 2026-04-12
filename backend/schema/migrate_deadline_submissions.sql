-- Idempotent: same as deadline_submissions.sql (safe to run on existing DBs where table exists).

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

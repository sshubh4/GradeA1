-- Deadlines table for upcoming assignments/exams per user
-- Stores deadlines linked to courses (demo/seed data for now)

CREATE TABLE IF NOT EXISTS deadlines (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    course_code VARCHAR(32) NOT NULL,
    due_date DATETIME NOT NULL,
    color VARCHAR(16) NOT NULL DEFAULT 'green',
    event_kind VARCHAR(16) NOT NULL DEFAULT 'assignment',
    description TEXT NULL,
    points INT NULL,
    submission_params TEXT NULL,
    grading_criteria TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_user_id (user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS deadline_attachments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    deadline_id INT NOT NULL,
    uploaded_by_user_id INT NOT NULL,
    stored_filename VARCHAR(255) NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    mime_type VARCHAR(128) DEFAULT NULL,
    file_size INT UNSIGNED NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_deadline_id (deadline_id),
    CONSTRAINT fk_da_deadline FOREIGN KEY (deadline_id) REFERENCES deadlines(id) ON DELETE CASCADE,
    CONSTRAINT fk_da_user FOREIGN KEY (uploaded_by_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

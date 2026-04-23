-- Courses table for user enrollment
-- Stores courses per user (demo/seed data for now)

CREATE TABLE IF NOT EXISTS courses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    code VARCHAR(32) NOT NULL,
    title VARCHAR(255) NOT NULL,
    instructor_name VARCHAR(255) NULL,
    next_class VARCHAR(64) NOT NULL,
    progress INT NOT NULL DEFAULT 0,
    schedule_days VARCHAR(64) NULL,
    schedule_start VARCHAR(16) NULL,
    schedule_end VARCHAR(16) NULL,
    meeting_schedule_file_uploaded TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_user_id (user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

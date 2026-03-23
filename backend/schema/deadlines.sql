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
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_user_id (user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

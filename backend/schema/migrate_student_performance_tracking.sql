-- Student My Performance: daily stress check-in + activity / habit log
-- Run on local, Aptitude, Cattle: mysql ... < backend/schema/migrate_student_performance_tracking.sql

CREATE TABLE IF NOT EXISTS daily_stress_checkin (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    checkin_date DATE NOT NULL,
    score_1_5 TINYINT NOT NULL,
    mood VARCHAR(32) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_daily_stress_user_date (user_id, checkin_date),
    INDEX idx_daily_stress_user (user_id),
    CONSTRAINT fk_daily_stress_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS student_activity_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    occurred_date DATE NOT NULL,
    duration_minutes INT NOT NULL DEFAULT 30,
    course_code VARCHAR(64) NULL,
    deadline_id INT NULL,
    label VARCHAR(128) NOT NULL DEFAULT 'Study',
    notes TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_activity_user_date (user_id, occurred_date),
    CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

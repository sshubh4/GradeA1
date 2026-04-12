-- Migration: Add onboarding support for student profile setup
-- Run: mysql -u root -p cse442_2026_spring_team_b_db < backend/schema/migrate_add_onboarding.sql

-- Add onboarding_complete flag to users (run once; omit if column already exists)
ALTER TABLE users ADD COLUMN onboarding_complete TINYINT(1) NOT NULL DEFAULT 0;

-- Create user_onboarding table for detailed profile data
CREATE TABLE IF NOT EXISTS user_onboarding (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL UNIQUE,
    commute VARCHAR(32) NULL,
    travel_exhaustion INT NULL,
    wake_up_time VARCHAR(16) NULL,
    credits VARCHAR(16) NULL,
    lecture_hours VARCHAR(16) NULL,
    classwork_hours VARCHAR(16) NULL,
    academic_field VARCHAR(64) NULL,
    recovery_time VARCHAR(32) NULL,
    productivity_drop VARCHAR(8) NULL,
    exam_sensitivity VARCHAR(16) NULL,
    overwhelm_threshold VARCHAR(16) NULL,
    work_hours VARCHAR(16) NULL,
    career_prep_hours VARCHAR(16) NULL,
    clarity_frequency VARCHAR(32) NULL,
    clarity_delay VARCHAR(8) NULL,
    commitments_json TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

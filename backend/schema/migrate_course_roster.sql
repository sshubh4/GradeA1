-- Migration: instructor course roster (add student by email)
-- From repo root:
--   mysql -u root -p cse442_2026_spring_team_b_db < backend/schema/migrate_course_roster.sql

CREATE TABLE IF NOT EXISTS course_roster (
    id INT AUTO_INCREMENT PRIMARY KEY,
    instructor_course_id INT NOT NULL,
    student_user_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_course_student (instructor_course_id, student_user_id),
    INDEX idx_instructor_course (instructor_course_id),
    CONSTRAINT fk_course_roster_course FOREIGN KEY (instructor_course_id) REFERENCES courses(id) ON DELETE CASCADE,
    CONSTRAINT fk_course_roster_student FOREIGN KEY (student_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

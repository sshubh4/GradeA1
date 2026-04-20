-- Discussion forum posts per course (course home / Open Forum tab)
-- From repo root:
--   mysql -u root -p YOUR_DB < backend/schema/migrate_forum_posts.sql

CREATE TABLE IF NOT EXISTS course_forum_posts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    author_user_id INT NOT NULL,
    title VARCHAR(120) NOT NULL,
    body TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_forum_course (course_id),
    INDEX idx_forum_author (author_user_id),
    CONSTRAINT fk_forum_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    CONSTRAINT fk_forum_author FOREIGN KEY (author_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

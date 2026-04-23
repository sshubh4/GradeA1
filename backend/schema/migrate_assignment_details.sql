-- Adds richer fields to deadlines so instructors can describe assignments
-- (shown to students on the submission page) and attach any kind of file.
--
-- Safe to re-run: uses information_schema to avoid duplicate-column errors on
-- older MySQL that doesn't support ADD COLUMN IF NOT EXISTS.

DROP PROCEDURE IF EXISTS add_deadline_col;
DELIMITER $$
CREATE PROCEDURE add_deadline_col(IN col_name VARCHAR(64), IN col_defn VARCHAR(255))
BEGIN
    DECLARE exists_cnt INT DEFAULT 0;
    SELECT COUNT(*) INTO exists_cnt
      FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'deadlines'
       AND COLUMN_NAME = col_name;
    IF exists_cnt = 0 THEN
        SET @ddl := CONCAT('ALTER TABLE deadlines ADD COLUMN ', col_name, ' ', col_defn);
        PREPARE stmt FROM @ddl;
        EXECUTE stmt;
        DEALLOCATE PREPARE stmt;
    END IF;
END $$
DELIMITER ;

CALL add_deadline_col('description',       'TEXT NULL AFTER event_kind');
CALL add_deadline_col('points',            'INT NULL AFTER description');
CALL add_deadline_col('submission_params', 'TEXT NULL AFTER points');
CALL add_deadline_col('grading_criteria',  'TEXT NULL AFTER submission_params');

DROP PROCEDURE IF EXISTS add_deadline_col;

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

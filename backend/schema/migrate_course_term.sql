-- Adds a `term` column to the `courses` table so instructors can tag a
-- course with a specific academic term (Spring 2026 / Fall 2026 / Spring 2027).
--
-- The uniqueness rule enforced by backend/api/create_course.php is:
--   * A single instructor cannot create two courses with the same code in the
--     same term.
--   * Two different instructors cannot create courses with the same code in
--     the same term.
--   * The same course code CAN be reused across different terms.
--
-- NOTE: create_course.php also auto-adds this column on first call if it's
-- missing, so deployments that miss this migration still work — but running
-- this once keeps the schema in sync with the source control version.

ALTER TABLE courses
    ADD COLUMN term VARCHAR(32) NULL AFTER code;

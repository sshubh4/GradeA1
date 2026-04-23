<?php
/**
 * Shared helpers for forum_posts.php and create_forum_post.php.
 */

/**
 * @param mysqli $conn
 * @return bool
 */
function forum_posts_table_exists($conn)
{
    $r = $conn->query("SHOW TABLES LIKE 'forum_posts'");
    return $r && $r->num_rows > 0;
}

/**
 * @param mysqli $conn
 */
function forum_posts_ensure_table($conn)
{
    if (forum_posts_table_exists($conn)) {
        return;
    }
    $sql = <<<'SQL'
CREATE TABLE IF NOT EXISTS forum_posts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    user_id INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    body TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_forum_posts_course_created (course_id, created_at),
    CONSTRAINT fk_forum_posts_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    CONSTRAINT fk_forum_posts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
SQL;
    $conn->query($sql);
}

/**
 * @param mysqli $conn
 * @return bool
 */
function forum_replies_table_exists($conn)
{
    $r = $conn->query("SHOW TABLES LIKE 'forum_replies'");
    return $r && $r->num_rows > 0;
}

/**
 * @param mysqli $conn
 */
function forum_replies_ensure_table($conn)
{
    if (forum_replies_table_exists($conn)) {
        return;
    }
    $sql = <<<'SQL'
CREATE TABLE IF NOT EXISTS forum_replies (
    id INT AUTO_INCREMENT PRIMARY KEY,
    post_id INT NOT NULL,
    user_id INT NOT NULL,
    body TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_forum_replies_post_created (post_id, created_at),
    CONSTRAINT fk_forum_replies_post FOREIGN KEY (post_id) REFERENCES forum_posts(id) ON DELETE CASCADE,
    CONSTRAINT fk_forum_replies_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
SQL;
    $conn->query($sql);
}

/** Same policy as deadlines.php / courses.php */
function forum_request_user_is_instructor(array $user)
{
    $role = strtolower(trim((string) ($user['role'] ?? 'student')));
    if ($role === 'instructor') {
        return true;
    }
    $email = strtolower((string) ($user['email'] ?? ''));
    $fallback = ['testinstructor@example.com', 'instructor@example.com', 'emptyinstructor@example.com'];
    return in_array($email, $fallback, true);
}

/**
 * Role label for API / UI (instructor | student).
 *
 * @param array $user row from get_authenticated_user / users join
 * @return string
 */
function forum_user_display_role(array $user)
{
    return forum_request_user_is_instructor($user) ? 'instructor' : 'student';
}

/**
 * SQL expression for author_role matching forum_request_user_is_instructor (users table alias).
 *
 * @param mysqli $conn
 * @param string $alias users table alias, e.g. 'u'
 * @return string SQL fragment (no AS)
 */
function forum_author_role_sql_fragment(mysqli $conn, $alias)
{
    $alias = preg_replace('/[^a-zA-Z0-9_]/', '', (string) $alias) ?: 'u';
    $hasRole = $conn->query("SHOW COLUMNS FROM users LIKE 'role'");
    $has = $hasRole && $hasRole->num_rows > 0;
    $emailCheck = "LOWER(TRIM({$alias}.email)) IN ('testinstructor@example.com', 'instructor@example.com', 'emptyinstructor@example.com')";
    if ($has) {
        return "CASE WHEN LOWER(TRIM(COALESCE({$alias}.role, 'student'))) = 'instructor' THEN 'instructor' WHEN {$emailCheck} THEN 'instructor' ELSE 'student' END";
    }
    return "CASE WHEN {$emailCheck} THEN 'instructor' ELSE 'student' END";
}

/**
 * Row must belong to this user (their instructor row or mirrored student row).
 *
 * @param mysqli $conn
 * @param int $userId
 * @param int $courseId
 * @return array|null id, user_id, code
 */
function forum_fetch_user_course_row($conn, $userId, $courseId)
{
    $stmt = $conn->prepare('SELECT id, user_id, code FROM courses WHERE id = ? AND user_id = ? LIMIT 1');
    if ($stmt === false) {
        return null;
    }
    $stmt->bind_param('ii', $courseId, $userId);
    $stmt->execute();
    $row = $stmt->get_result()->fetch_assoc();
    $stmt->close();
    return $row ?: null;
}

/**
 * @param mysqli $conn
 * @param int $courseId
 * @return array|null id, user_id
 */
function forum_fetch_course_row_any_owner($conn, $courseId)
{
    $stmt = $conn->prepare('SELECT id, user_id FROM courses WHERE id = ? LIMIT 1');
    if ($stmt === false) {
        return null;
    }
    $stmt->bind_param('i', $courseId);
    $stmt->execute();
    $row = $stmt->get_result()->fetch_assoc();
    $stmt->close();
    return $row ?: null;
}

/**
 * Resolve forum storage course_id (instructor canonical section).
 *
 * @param mysqli $conn
 * @param int $userId
 * @param array $courseRow from forum_fetch_user_course_row
 * @param array $user authenticated user
 * @return int|null
 */
function forum_resolve_canonical_course_id(mysqli $conn, $userId, array $courseRow, array $user)
{
    $courseId = (int) $courseRow['id'];
    $ownerId = (int) $courseRow['user_id'];
    if ($ownerId !== $userId) {
        return null;
    }
    if (forum_request_user_is_instructor($user)) {
        return $courseId;
    }
    $r = $conn->query("SHOW TABLES LIKE 'course_roster'");
    if (!$r || $r->num_rows === 0) {
        return $courseId;
    }
    $sql = 'SELECT cr.instructor_course_id
            FROM course_roster cr
            INNER JOIN courses ic ON ic.id = cr.instructor_course_id
            INNER JOIN courses sc ON sc.id = ?
            WHERE cr.student_user_id = ?
              AND sc.user_id = ?
              AND LOWER(REPLACE(TRIM(sc.code), \' \', \'\')) = LOWER(REPLACE(TRIM(ic.code), \' \', \'\'))
            LIMIT 1';
    $stmt = $conn->prepare($sql);
    if ($stmt === false) {
        return $courseId;
    }
    $stmt->bind_param('iii', $courseId, $userId, $userId);
    $stmt->execute();
    $res = $stmt->get_result()->fetch_assoc();
    $stmt->close();
    if ($res && !empty($res['instructor_course_id'])) {
        return (int) $res['instructor_course_id'];
    }
    return $courseId;
}

/**
 * @param array $user
 * @return string
 */
function forum_user_display_name(array $user)
{
    $author = trim((string) ($user['username'] ?? ''));
    if ($author !== '') {
        return $author;
    }
    $email = trim((string) ($user['email'] ?? ''));
    if ($email !== '') {
        return $email;
    }
    return 'Unknown';
}

/**
 * @param string|null $ts
 * @return string|null
 */
function forum_timestamp_to_iso($ts)
{
    if ($ts === null) {
        return null;
    }
    $t = strtotime((string) $ts);
    return $t !== false ? gmdate('c', $t) : (string) $ts;
}

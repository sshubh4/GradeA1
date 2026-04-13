<?php
/**
 * Shared helpers for daily stress + activity log APIs (student-only tracking).
 */

/**
 * @param mysqli $conn
 * @param string $name
 * @return bool
 */
function tracking_table_exists($conn, $name) {
    // Do not use prepared statements for SHOW TABLES LIKE — mysqli/MySQL often
    // fails prepare() or returns no rows, so APIs incorrectly return 503 after migrations.
    if (!is_string($name) || !preg_match('/^[a-zA-Z0-9_]{1,64}$/', $name)) {
        return false;
    }
    $esc = $conn->real_escape_string($name);
    $r = $conn->query("SHOW TABLES LIKE '" . $esc . "'");
    return $r && $r->num_rows > 0;
}

/**
 * Instructors and test instructor emails cannot use student tracking endpoints.
 *
 * @param array $user from get_authenticated_user()
 * @return bool
 */
function tracking_user_is_instructor_like(array $user) {
    $role = strtolower((string) ($user['role'] ?? 'student'));
    if ($role === 'instructor') {
        return true;
    }
    $email = strtolower(trim((string) ($user['email'] ?? '')));
    $fallback = ['testinstructor@example.com', 'instructor@example.com', 'emptyinstructor@example.com'];
    return in_array($email, $fallback, true);
}

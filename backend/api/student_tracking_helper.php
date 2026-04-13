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
    $stmt = $conn->prepare('SHOW TABLES LIKE ?');
    if ($stmt === false) {
        return false;
    }
    $stmt->bind_param('s', $name);
    $stmt->execute();
    $res = $stmt->get_result();
    $ok = $res && $res->num_rows > 0;
    $stmt->close();
    return $ok;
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

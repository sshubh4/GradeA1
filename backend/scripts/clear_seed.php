<?php
/**
 * Clears courses, deadlines, and optionally the test user.
 * Usage: php clear_seed.php [--user]
 *   Without --user: clears only courses and deadlines
 *   With --user: also deletes the test@example.com user
 */
require_once __DIR__ . '/../db_connection.php';

$conn = get_db_connection();
if ($conn === null) {
    die("Error: Database connection failed\n");
}

$conn->query('DELETE FROM deadlines');
$conn->query('DELETE FROM courses');
echo "Courses and deadlines cleared.\n";

if (in_array('--user', $argv ?? [])) {
    $conn->query("DELETE FROM users WHERE email = 'test@example.com'");
    echo "Test user (test@example.com) deleted.\n";
}

$conn->close();

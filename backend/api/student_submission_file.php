<?php
/**
 * Student: stream own submission PDF for a deadline (preview / download).
 *
 * GET student_submission_file.php?deadline_id=<int>[&download=1]
 * Auth: auth_token cookie. Student only. Must own the deadline (personal) or be roster-enrolled.
 */
require_once __DIR__ . '/auth_helper.php';

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header('Access-Control-Allow-Origin: ' . get_cors_origin());
    header('Access-Control-Allow-Methods: GET, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Max-Age: 86400');
    http_response_code(200);
    exit;
}

header('Access-Control-Allow-Origin: ' . get_cors_origin());
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    http_response_code(405);
    exit;
}

$user = get_authenticated_user();
if ($user === null) {
    http_response_code(401);
    exit;
}

function ssf_user_is_instructor(array $user) {
    if (($user['role'] ?? '') === 'instructor') {
        return true;
    }
    $email = strtolower((string) ($user['email'] ?? ''));
    $fallback = ['testinstructor@example.com', 'instructor@example.com', 'emptyinstructor@example.com'];
    return in_array($email, $fallback, true);
}

if (ssf_user_is_instructor($user)) {
    http_response_code(403);
    exit;
}

$deadline_id = isset($_GET['deadline_id']) ? (int) $_GET['deadline_id'] : 0;
if ($deadline_id < 1) {
    http_response_code(400);
    exit;
}

$conn = get_db_connection();
if ($conn === null) {
    http_response_code(500);
    exit;
}

function ssf_table_exists(mysqli $conn, $name) {
    $name = preg_replace('/[^a-zA-Z0-9_]/', '', (string) $name);
    if ($name === '') {
        return false;
    }
    $r = $conn->query("SHOW TABLES LIKE '" . $conn->real_escape_string($name) . "'");
    return $r && $r->num_rows > 0;
}

if (!ssf_table_exists($conn, 'deadline_submissions')) {
    $conn->close();
    http_response_code(503);
    exit;
}

$student_id = (int) $user['id'];

$st = $conn->prepare('SELECT id, user_id, course_code FROM deadlines WHERE id = ? LIMIT 1');
if (!$st) {
    $conn->close();
    http_response_code(500);
    exit;
}
$st->bind_param('i', $deadline_id);
$st->execute();
$drow = $st->get_result()->fetch_assoc();
$st->close();
if (!$drow) {
    $conn->close();
    http_response_code(404);
    exit;
}

$can = false;
if ((int) $drow['user_id'] === $student_id) {
    $can = true;
} elseif (ssf_table_exists($conn, 'course_roster')) {
    $sql = 'SELECT 1 FROM deadlines d
        INNER JOIN course_roster cr ON cr.student_user_id = ?
        INNER JOIN courses ic ON ic.id = cr.instructor_course_id AND ic.user_id = d.user_id AND ic.code = d.course_code
        WHERE d.id = ?
        LIMIT 1';
    $chk = $conn->prepare($sql);
    if ($chk) {
        $chk->bind_param('ii', $student_id, $deadline_id);
        $chk->execute();
        $can = $chk->get_result()->num_rows > 0;
        $chk->close();
    }
}

if (!$can) {
    $conn->close();
    http_response_code(404);
    exit;
}

$q = $conn->prepare('SELECT stored_filename, original_filename, mime_type FROM deadline_submissions WHERE user_id = ? AND deadline_id = ? LIMIT 1');
if (!$q) {
    $conn->close();
    http_response_code(500);
    exit;
}
$q->bind_param('ii', $student_id, $deadline_id);
$q->execute();
$row = $q->get_result()->fetch_assoc();
$q->close();
$conn->close();

if (!$row || empty($row['stored_filename'])) {
    http_response_code(404);
    exit;
}

$stored = basename((string) $row['stored_filename']);
$orig = (string) ($row['original_filename'] ?? 'submission.pdf');
$mime = (string) ($row['mime_type'] ?? 'application/pdf');
if ($mime === '') {
    $mime = 'application/pdf';
}

$path = __DIR__ . '/../uploads/submissions/' . $stored;
if (!is_file($path)) {
    http_response_code(404);
    exit;
}

$download = isset($_GET['download']) && (string) $_GET['download'] === '1';
$disposition = $download ? 'attachment' : 'inline';

header('Content-Type: ' . $mime);
header('X-Content-Type-Options: nosniff');
header('Content-Disposition: ' . $disposition . '; filename="' . addslashes($orig) . '"');
header('Content-Length: ' . filesize($path));
header('Cache-Control: private, no-store, max-age=0');
header('X-Frame-Options: SAMEORIGIN');

readfile($path);
exit;

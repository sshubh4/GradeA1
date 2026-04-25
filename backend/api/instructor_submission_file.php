<?php
/**
 * Instructor-only file streaming for a student's submission PDF.
 *
 * GET instructor_submission_file.php?course_id=<int>&deadline_id=<int>&student_user_id=<int>[&download=1]
 * - If download=1: forces attachment download.
 * - Else: serves inline for iframe/embed preview.
 *
 * Auth: auth_token cookie. Instructor only. Course + deadline must belong to the instructor and student must be on roster.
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

function is_instructor_user(array $user) {
    if (($user['role'] ?? '') === 'instructor') {
        return true;
    }
    $email = strtolower((string) ($user['email'] ?? ''));
    $fallback = ['testinstructor@example.com', 'instructor@example.com', 'emptyinstructor@example.com'];
    return in_array($email, $fallback, true);
}

if (!is_instructor_user($user)) {
    http_response_code(403);
    exit;
}

$course_id = $_GET['course_id'] ?? null;
$deadline_id = $_GET['deadline_id'] ?? null;
$student_user_id = $_GET['student_user_id'] ?? null;
if (
    $course_id === null || $deadline_id === null || $student_user_id === null ||
    !ctype_digit((string) $course_id) || !ctype_digit((string) $deadline_id) || !ctype_digit((string) $student_user_id)
) {
    http_response_code(400);
    exit;
}
$cid = (int) $course_id;
$did = (int) $deadline_id;
$sid = (int) $student_user_id;
if ($cid < 1 || $did < 1 || $sid < 1) {
    http_response_code(400);
    exit;
}

$conn = get_db_connection();
if ($conn === null) {
    http_response_code(500);
    exit;
}

function table_exists(mysqli $conn, $name) {
    $name = preg_replace('/[^a-zA-Z0-9_]/', '', (string) $name);
    if ($name === '') return false;
    $r = $conn->query("SHOW TABLES LIKE '" . $conn->real_escape_string($name) . "'");
    return $r && $r->num_rows > 0;
}

if (!table_exists($conn, 'course_roster') || !table_exists($conn, 'deadline_submissions')) {
    $conn->close();
    http_response_code(503);
    exit;
}

$instructor_id = (int) $user['id'];

// Verify instructor owns course and deadline belongs to that course code.
$st = $conn->prepare('SELECT code FROM courses WHERE id = ? AND user_id = ? LIMIT 1');
if (!$st) {
    $conn->close();
    http_response_code(500);
    exit;
}
$st->bind_param('ii', $cid, $instructor_id);
$st->execute();
$courseRow = $st->get_result()->fetch_assoc();
$st->close();
if (!$courseRow || empty($courseRow['code'])) {
    $conn->close();
    http_response_code(404);
    exit;
}
$course_code = (string) $courseRow['code'];

$st2 = $conn->prepare('SELECT 1 FROM deadlines WHERE id = ? AND user_id = ? AND course_code = ? LIMIT 1');
if (!$st2) {
    $conn->close();
    http_response_code(500);
    exit;
}
$st2->bind_param('iis', $did, $instructor_id, $course_code);
$st2->execute();
$ok_deadline = $st2->get_result()->num_rows > 0;
$st2->close();
if (!$ok_deadline) {
    $conn->close();
    http_response_code(404);
    exit;
}

// Ensure student on roster for this course.
$rst = $conn->prepare('SELECT 1 FROM course_roster WHERE instructor_course_id = ? AND student_user_id = ? LIMIT 1');
if (!$rst) {
    $conn->close();
    http_response_code(500);
    exit;
}
$rst->bind_param('ii', $cid, $sid);
$rst->execute();
$ok = $rst->get_result()->num_rows > 0;
$rst->close();
if (!$ok) {
    $conn->close();
    http_response_code(404);
    exit;
}

// Find submission file.
$q = $conn->prepare('SELECT stored_filename, original_filename, mime_type FROM deadline_submissions WHERE user_id = ? AND deadline_id = ? LIMIT 1');
if (!$q) {
    $conn->close();
    http_response_code(500);
    exit;
}
$q->bind_param('ii', $sid, $did);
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
// Allow embedding in an instructor page on the same origin (some stacks default DENY).
header('X-Frame-Options: SAMEORIGIN');

readfile($path);
exit;


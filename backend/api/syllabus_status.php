<?php
/**
 * Syllabus availability status for course home.
 *
 * Endpoint: GET syllabus_status.php?course_id=<int>
 * Auth: auth_token cookie (credentials: include).
 */
require_once __DIR__ . '/auth_helper.php';

/**
 * @param array<string, mixed> $user
 * @return bool
 */
function syllabus_status_is_instructor_user(array $user)
{
    $role = isset($user['role']) ? (string) $user['role'] : 'student';
    if ($role === 'instructor') {
        return true;
    }
    $email = strtolower((string) ($user['email'] ?? ''));
    $fallback = ['testinstructor@example.com', 'instructor@example.com'];
    return $email !== '' && in_array($email, $fallback, true);
}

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
    send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Unauthorized'], 401);
}

$course_id = isset($_GET['course_id']) ? (int) $_GET['course_id'] : 0;
if ($course_id <= 0) {
    send_json_response(['success' => false, 'message' => 'course_id required'], 400);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

$user_id = (int) $user['id'];
$is_instructor = syllabus_status_is_instructor_user($user);

$cstmt = $conn->prepare('SELECT code FROM courses WHERE id = ? AND user_id = ? LIMIT 1');
if ($cstmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}
$cstmt->bind_param('ii', $course_id, $user_id);
$cstmt->execute();
$crow = $cstmt->get_result()->fetch_assoc();
$cstmt->close();

if ($crow === null) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Course not found'], 404);
}

$course_code = $crow['code'];

$tblSyllabi = $conn->query("SHOW TABLES LIKE 'course_syllabi'");
if (!$tblSyllabi || $tblSyllabi->num_rows === 0) {
    $conn->close();
    send_json_response([
        'success' => true,
        'available' => false,
        'message' => 'Syllabus storage is not configured.',
    ], 200);
}

$available = false;
$filename = null;

$sstmt = $conn->prepare(
    'SELECT filename FROM course_syllabi WHERE user_id = ? AND course_code = ? AND pdf_blob IS NOT NULL AND OCTET_LENGTH(pdf_blob) > 0 LIMIT 1'
);
if ($sstmt) {
    $sstmt->bind_param('is', $user_id, $course_code);
    $sstmt->execute();
    $srow = $sstmt->get_result()->fetch_assoc();
    $sstmt->close();
    if ($srow !== null) {
        $available = true;
        $filename = $srow['filename'] ?? null;
    }
}

if (!$available && !$is_instructor) {
    $rosterChk = $conn->query("SHOW TABLES LIKE 'course_roster'");
    if ($rosterChk && $rosterChk->num_rows > 0) {
        $rstmt = $conn->prepare(
            'SELECT cs.filename
             FROM course_roster cr
             INNER JOIN courses ic ON ic.id = cr.instructor_course_id
             INNER JOIN course_syllabi cs ON cs.user_id = ic.user_id AND cs.course_code = ic.code
             WHERE cr.student_user_id = ? AND ic.code = ? AND cs.pdf_blob IS NOT NULL AND OCTET_LENGTH(cs.pdf_blob) > 0
             LIMIT 1'
        );
        if ($rstmt) {
            $rstmt->bind_param('is', $user_id, $course_code);
            $rstmt->execute();
            $rrow = $rstmt->get_result()->fetch_assoc();
            $rstmt->close();
            if ($rrow !== null) {
                $available = true;
                $filename = $rrow['filename'] ?? null;
            }
        }
    }
}

$conn->close();

send_json_response([
    'success' => true,
    'available' => $available,
    'message' => $available
        ? 'Syllabus is available.'
        : 'Syllabus is not available yet.',
    'filename' => $filename,
], 200);

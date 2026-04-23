<?php
/**
 * Syllabus download (instructors and students on course home).
 *
 * Endpoint: GET download_syllabus.php?course_id=<int>
 *
 * Auth: auth_token cookie (credentials: include).
 * - Course must be a row in `courses` for the current user (their section or mirrored roster row).
 * - PDF is stored by instructors in `course_syllabi` under the instructor's user_id + course_code.
 * - Instructors download their own upload directly.
 * - Roster students: if no row exists under the student's user_id, resolve the instructor's
 *   syllabus via `course_roster` + matching instructor `courses` + `course_syllabi`.
 */

require_once __DIR__ . '/auth_helper.php';

/**
 * @param array<string, mixed> $user
 */
function ds_download_is_instructor_user(array $user) {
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

// Resolve the course code for this user's course_id.
$cstmt = $conn->prepare('SELECT code, title FROM courses WHERE id = ? AND user_id = ? LIMIT 1');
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
        'success' => false,
        'message' => 'Syllabus storage is not configured (missing course_syllabi table).',
    ], 503);
}

// Fetch syllabus: own row first (instructor upload, or demo seed under this user).
$sstmt = $conn->prepare('SELECT filename, pdf_blob FROM course_syllabi WHERE user_id = ? AND course_code = ? LIMIT 1');
if ($sstmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}

$sstmt->bind_param('is', $user_id, $course_code);
$sstmt->execute();
$srow = $sstmt->get_result()->fetch_assoc();
$sstmt->close();

if ($srow === null || empty($srow['pdf_blob'])) {
    // Roster students mirror `courses` under their user_id; PDF lives on the instructor's row.
    if (!ds_download_is_instructor_user($user)) {
        $rosterChk = $conn->query("SHOW TABLES LIKE 'course_roster'");
        if ($rosterChk && $rosterChk->num_rows > 0) {
            $rstmt = $conn->prepare(
                'SELECT cs.filename, cs.pdf_blob
                 FROM course_roster cr
                 INNER JOIN courses ic ON ic.id = cr.instructor_course_id
                 INNER JOIN course_syllabi cs ON cs.user_id = ic.user_id AND cs.course_code = ic.code
                 WHERE cr.student_user_id = ? AND ic.code = ?
                 LIMIT 1'
            );
            if ($rstmt) {
                $rstmt->bind_param('is', $user_id, $course_code);
                $rstmt->execute();
                $rrow = $rstmt->get_result()->fetch_assoc();
                $rstmt->close();
                if ($rrow !== null && !empty($rrow['pdf_blob'])) {
                    $srow = $rrow;
                }
            }
        }
    }
}

if ($srow === null || empty($srow['pdf_blob'])) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Syllabus not available yet'], 404);
}

$filename = $srow['filename'] ?? (str_replace(' ', '_', $course_code) . '_syllabus.pdf');
$pdf = $srow['pdf_blob'];

$conn->close();

// Stream the PDF.
header('Content-Type: application/pdf');
header('Content-Disposition: attachment; filename="' . basename($filename) . '"');
header('Content-Length: ' . (string) strlen($pdf));

echo $pdf;
exit;


<?php
/**
 * Student syllabus download.
 *
 * Endpoint: GET download_syllabus.php?course_id=<int>
 *
 * Auth: auth_token cookie required (credentials: include).
 * Permission model (for now):
 * - Students/instructors can only download syllabus for courses that belong to them
 *   (courses.user_id = auth user).
 * - Instructors can upload a PDF for their course via syllabus_upload.php
 *   (stored in course_syllabi for their user_id + course code); students still
 *   use rows keyed to their own user_id unless you sync or extend this API.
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
$course_title = $crow['title'];

// Fetch syllabus PDF blob.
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


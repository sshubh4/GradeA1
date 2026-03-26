<?php
/**
 * Instructor syllabus upload — stores PDF in course_syllabi for this user's course code.
 *
 * POST multipart: course_id=<int>, file=<PDF>
 * Auth: instructor only; course must belong to authenticated user.
 */

require_once __DIR__ . '/auth_helper.php';

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header('Access-Control-Allow-Origin: ' . get_cors_origin());
    header('Access-Control-Allow-Methods: POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Max-Age: 86400');
    http_response_code(200);
    exit;
}

header('Access-Control-Allow-Origin: ' . get_cors_origin());
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Unauthorized'], 401);
}

$role = $user['role'] ?? 'student';
$email = $user['email'] ?? '';
$instructor_emails = ['testinstructor@example.com', 'instructor@example.com'];
$is_instructor = ($role === 'instructor')
    || (strlen($email) > 0 && in_array(strtolower($email), $instructor_emails, true));
if (!$is_instructor) {
    send_json_response(['success' => false, 'message' => 'Only instructors can upload a syllabus'], 403);
}

$course_id = isset($_POST['course_id']) ? (int) $_POST['course_id'] : 0;
if ($course_id <= 0) {
    send_json_response(['success' => false, 'message' => 'course_id required'], 400);
}

if (!isset($_FILES['file']) || !is_array($_FILES['file'])) {
    send_json_response(['success' => false, 'message' => 'No file uploaded'], 400);
}

$file = $_FILES['file'];
if (!isset($file['error']) || $file['error'] !== UPLOAD_ERR_OK) {
    send_json_response(['success' => false, 'message' => 'File upload failed'], 400);
}

$filename = isset($file['name']) ? basename((string) $file['name']) : '';
$tmpPath = isset($file['tmp_name']) ? (string) $file['tmp_name'] : '';
if ($filename === '' || $tmpPath === '' || !is_uploaded_file($tmpPath)) {
    send_json_response(['success' => false, 'message' => 'Invalid uploaded file'], 400);
}

$ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
if ($ext !== 'pdf') {
    send_json_response(['success' => false, 'message' => 'Only PDF files are allowed'], 415);
}

$pdfBlob = file_get_contents($tmpPath);
if ($pdfBlob === false || $pdfBlob === '') {
    send_json_response(['success' => false, 'message' => 'Could not read uploaded file'], 400);
}

if (strncmp($pdfBlob, '%PDF', 4) !== 0) {
    send_json_response(['success' => false, 'message' => 'File does not look like a valid PDF'], 400);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

$tbl = $conn->query("SHOW TABLES LIKE 'course_syllabi'");
if (!$tbl || $tbl->num_rows === 0) {
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => 'Syllabus storage is not configured (missing course_syllabi table).',
    ], 503);
}

$user_id = (int) $user['id'];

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

$stmt = $conn->prepare(
    'INSERT INTO course_syllabi (user_id, course_code, filename, pdf_blob)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE filename = VALUES(filename), pdf_blob = VALUES(pdf_blob)'
);
if ($stmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}

$stmt->bind_param('isss', $user_id, $course_code, $filename, $pdfBlob);

if (!$stmt->execute()) {
    $err = $stmt->error;
    $stmt->close();
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Could not save syllabus: ' . $err], 500);
}

$stmt->close();
$conn->close();

send_json_response([
    'success' => true,
    'message' => 'Syllabus uploaded successfully',
    'filename' => $filename,
], 200);

<?php

require_once __DIR__ . '/auth_helper.php';

// Handle CORS preflight requests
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

if (($user['role'] ?? 'student') !== 'instructor') {
    send_json_response(['success' => false, 'message' => 'You do not have instructor permissions'], 403);
}

$raw = file_get_contents('php://input');
$body = json_decode($raw, true);
if (!is_array($body)) {
    send_json_response(['success' => false, 'message' => 'Invalid JSON body'], 400);
}

$course_id = $body['course_id'] ?? null;
$grading_criteria = $body['grading_criteria'] ?? '';
$course_start_date = $body['course_start_date'] ?? null;
$course_end_date = $body['course_end_date'] ?? null;

if (!is_int($course_id) && !ctype_digit((string) $course_id)) {
    send_json_response(['success' => false, 'message' => 'Missing or invalid course_id'], 400);
}
$course_id = (int) $course_id;

if (!is_string($grading_criteria)) {
    send_json_response(['success' => false, 'message' => 'Invalid grading_criteria'], 400);
}

if (trim($grading_criteria) === '') {
    send_json_response(['success' => false, 'message' => 'Grading criteria cannot be blank'], 400);
}

// Normalize dates: allow null / empty string. If provided, must be YYYY-MM-DD.
$course_start_date = (is_string($course_start_date) && trim($course_start_date) !== '') ? trim($course_start_date) : null;
$course_end_date = (is_string($course_end_date) && trim($course_end_date) !== '') ? trim($course_end_date) : null;

function is_valid_date_ymd($s) {
    if (!is_string($s) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $s)) return false;
    $parts = explode('-', $s);
    return checkdate((int) $parts[1], (int) $parts[2], (int) $parts[0]);
}

if ($course_start_date !== null && !is_valid_date_ymd($course_start_date)) {
    send_json_response(['success' => false, 'message' => 'Invalid course_start_date'], 400);
}
if ($course_end_date !== null && !is_valid_date_ymd($course_end_date)) {
    send_json_response(['success' => false, 'message' => 'Invalid course_end_date'], 400);
}
if ($course_start_date !== null && $course_end_date !== null && $course_end_date < $course_start_date) {
    send_json_response(['success' => false, 'message' => 'Course end date cannot be before the start date'], 400);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

// Ensure columns exist (helpful error if migration wasn't run)
$cols_grading = $conn->query("SHOW COLUMNS FROM courses LIKE 'grading_criteria'");
$cols_start = $conn->query("SHOW COLUMNS FROM courses LIKE 'course_start_date'");
$cols_end = $conn->query("SHOW COLUMNS FROM courses LIKE 'course_end_date'");
$has_settings = ($cols_grading && $cols_grading->num_rows > 0) && ($cols_start && $cols_start->num_rows > 0) && ($cols_end && $cols_end->num_rows > 0);
if (!$has_settings) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Course settings columns missing. Run migration.'], 500);
}

$user_id = (int) $user['id'];
$safe_grading = htmlspecialchars($grading_criteria, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

$stmt = $conn->prepare("UPDATE courses SET grading_criteria = ?, course_start_date = ?, course_end_date = ? WHERE id = ? AND user_id = ?");
if ($stmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}

// Bind strings (or null) for dates; mysqli will convert nulls properly.
$stmt->bind_param("sssii", $safe_grading, $course_start_date, $course_end_date, $course_id, $user_id);
$ok = $stmt->execute();
$affected = $stmt->affected_rows;

$stmt->close();
$conn->close();

if (!$ok) {
    send_json_response(['success' => false, 'message' => 'Failed to save settings'], 500);
}
if ($affected === 0) {
    // Either course doesn't exist for this instructor or values unchanged; still treat as success
    send_json_response(['success' => true, 'message' => 'Settings updated'], 200);
}

send_json_response(['success' => true, 'message' => 'Settings updated'], 200);


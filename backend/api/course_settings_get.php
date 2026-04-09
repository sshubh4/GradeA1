<?php

require_once __DIR__ . '/auth_helper.php';

// Handle CORS preflight requests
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

if (($user['role'] ?? 'student') !== 'instructor') {
    send_json_response(['success' => false, 'message' => 'You do not have instructor permissions'], 403);
}

$course_id_raw = $_GET['course_id'] ?? null;
if ($course_id_raw === null || $course_id_raw === '' || !ctype_digit((string) $course_id_raw)) {
    send_json_response(['success' => false, 'message' => 'Missing or invalid course_id'], 400);
}
$course_id = (int) $course_id_raw;

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

// Backward compatibility: if settings columns aren't present yet, return null values.
$cols_grading = $conn->query("SHOW COLUMNS FROM courses LIKE 'grading_criteria'");
$cols_start = $conn->query("SHOW COLUMNS FROM courses LIKE 'course_start_date'");
$cols_end = $conn->query("SHOW COLUMNS FROM courses LIKE 'course_end_date'");
$has_settings = ($cols_grading && $cols_grading->num_rows > 0) && ($cols_start && $cols_start->num_rows > 0) && ($cols_end && $cols_end->num_rows > 0);

$select_cols = $has_settings
    ? "id, code, title, grading_criteria, course_start_date, course_end_date"
    : "id, code, title";

$stmt = $conn->prepare("SELECT $select_cols FROM courses WHERE id = ? AND user_id = ? LIMIT 1");
if ($stmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}

$user_id = (int) $user['id'];
$stmt->bind_param("ii", $course_id, $user_id);
$stmt->execute();
$res = $stmt->get_result();
$row = $res->fetch_assoc();

$stmt->close();
$conn->close();

if (!$row) {
    send_json_response(['success' => false, 'message' => 'Course not found'], 404);
}

// grading_criteria may be stored with htmlspecialchars; decode for form display
$grading_out = null;
if ($has_settings && isset($row['grading_criteria']) && $row['grading_criteria'] !== null && $row['grading_criteria'] !== '') {
    $grading_out = html_entity_decode((string) $row['grading_criteria'], ENT_QUOTES | ENT_HTML5, 'UTF-8');
}

$course = [
    'id' => (int) $row['id'],
    'code' => $row['code'],
    'title' => $row['title'],
    'grading_criteria' => $has_settings ? $grading_out : null,
    'course_start_date' => $has_settings ? ($row['course_start_date'] ?? null) : null,
    'course_end_date' => $has_settings ? ($row['course_end_date'] ?? null) : null,
];

send_json_response(['success' => true, 'course' => $course], 200);


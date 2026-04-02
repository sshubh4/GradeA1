<?php
/**
 * Retrieve the stored student work schedule for the authenticated user.
 *
 * GET → { success: true, schedule: { original_filename, file_type, file_contents, uploaded_at } | null }
 */

require_once __DIR__ . '/auth_helper.php';

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header('Access-Control-Allow-Origin: ' . get_cors_origin());
    header('Access-Control-Allow-Methods: GET, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Max-Age: 86400');
    http_response_code(204);
    exit;
}

header('Access-Control-Allow-Origin: ' . get_cors_origin());
header('Access-Control-Allow-Credentials: true');
header('Content-Type: application/json');

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Authentication required'], 401);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

$user_id = (int) $user['id'];

$tableCheck = $conn->query("SHOW TABLES LIKE 'student_schedules'");
if (!$tableCheck || $tableCheck->num_rows === 0) {
    $conn->close();
    send_json_response(['success' => true, 'schedule' => null], 200);
}

$stmt = $conn->prepare(
    'SELECT original_filename, file_type, file_contents, uploaded_at
     FROM student_schedules WHERE user_id = ? ORDER BY uploaded_at DESC LIMIT 1'
);
if ($stmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}

$stmt->bind_param('i', $user_id);
$stmt->execute();
$result = $stmt->get_result();
$row = $result->fetch_assoc();
$stmt->close();
$conn->close();

if ($row === null) {
    send_json_response(['success' => true, 'schedule' => null], 200);
}

send_json_response([
    'success' => true,
    'schedule' => [
        'original_filename' => $row['original_filename'],
        'file_type' => $row['file_type'],
        'file_contents' => $row['file_contents'],
        'uploaded_at' => $row['uploaded_at'],
    ]
], 200);

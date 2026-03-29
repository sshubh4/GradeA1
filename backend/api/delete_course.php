<?php
/**
 * Delete Course API
 * POST: Delete a course for the authenticated instructor.
 * Requires the course to belong to the user.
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

$input = json_decode(file_get_contents('php://input'), true);
if ($input === null) {
    send_json_response(['success' => false, 'message' => 'Invalid JSON'], 400);
}

$course_id = isset($input['course_id']) ? (int) $input['course_id'] : 0;
if ($course_id <= 0) {
    send_json_response(['success' => false, 'message' => 'Invalid course_id'], 400);
}

// Require instructor: role from DB, or known instructor emails (e.g. testinstructor@example.com)
$role = $user['role'] ?? 'student';
$email = $user['email'] ?? '';
$instructor_emails = ['testinstructor@example.com', 'instructor@example.com'];
$is_instructor = ($role === 'instructor') || (strlen($email) > 0 && in_array(strtolower($email), $instructor_emails, true));
if (!$is_instructor) {
    send_json_response(['success' => false, 'message' => 'Only instructors can delete courses'], 403);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

// Verify course exists and belongs to this user
$stmt = $conn->prepare('SELECT id FROM courses WHERE id = ? AND user_id = ?');
if ($stmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}

$user_id = (int) $user['id'];
$stmt->bind_param('ii', $course_id, $user_id);
$stmt->execute();
$result = $stmt->get_result();

if ($result->num_rows === 0) {
    $stmt->close();
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Course not found or you do not have permission to delete it'], 404);
}

$stmt->close();

// Delete the course (deadlines may have FK - check schema)
$deleteStmt = $conn->prepare('DELETE FROM courses WHERE id = ? AND user_id = ?');
if ($deleteStmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}

$deleteStmt->bind_param('ii', $course_id, $user_id);
$deleted = $deleteStmt->execute();
$deleteStmt->close();
$conn->close();

if (!$deleted) {
    send_json_response(['success' => false, 'message' => 'Failed to delete course'], 500);
}

send_json_response(['success' => true], 200);

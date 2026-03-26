<?php
/**
 * Instructor classlist — manual student enrollment.
 * Contract: documents/BACKEND_INSTRUCTOR_CLASSLIST_ROSTER.md
 *
 * GET  ?course_id=<int>     → { success, roster }
 * POST JSON { course_id, email } → 201 + "Student added to roster"
 */
require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/course_roster_lib.php';

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header('Access-Control-Allow-Origin: ' . get_cors_origin());
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Max-Age: 86400');
    http_response_code(200);
    exit;
}

header('Access-Control-Allow-Origin: ' . get_cors_origin());
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Content-Type: application/json; charset=utf-8');

$user = get_authenticated_user();
if ($user === null) {
    roster_exit(401, 'Unauthorized');
}

$conn = get_db_connection();
if ($conn === null) {
    roster_exit(500, 'Database connection failed');
}
$userId = (int) $user['id'];

$me = roster_get_user_row($conn, $userId);
if (!$me) {
    roster_exit(500, 'Server error');
}

if (!roster_is_instructor_user($me)) {
    roster_exit(403, 'Only instructors can modify the classlist');
}

roster_assert_table($conn);

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $courseId = isset($_GET['course_id']) ? $_GET['course_id'] : null;
    if ($courseId === null || $courseId === '' || !ctype_digit((string) $courseId)) {
        roster_exit(400, 'Missing or invalid course_id');
    }
    $cid = (int) $courseId;
    if ($cid < 1) {
        roster_exit(400, 'Missing or invalid course_id');
    }

    if (!roster_assert_course_owner($conn, $cid, $userId)) {
        roster_exit(404, 'Course not found');
    }

    echo json_encode(['success' => true, 'roster' => roster_get_roster($conn, $cid)]);
    $conn->close();
    exit;
}

if ($method === 'POST') {
    $raw = file_get_contents('php://input');
    $data = null;
    if (trim((string) $raw) !== '') {
        $data = json_decode($raw, true);
        if (json_last_error() !== JSON_ERROR_NONE) {
            roster_exit(400, 'Invalid JSON');
        }
        if (!is_array($data)) {
            roster_exit(400, 'Invalid JSON');
        }
    } else {
        $data = $_POST;
        if (!is_array($data)) {
            $data = [];
        }
    }

    roster_execute_post_enrollment($conn, $userId, $me, $data, 201, 'Student added to roster');
}

roster_exit(405, 'Method not allowed');



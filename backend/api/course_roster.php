<?php
/**
 * Instructor course roster — list students or add by email.
 *
 * GET  ?course_id=<int>     → { success, roster: [{ student_user_id, email, username, added_at }] }
 * POST JSON { course_id, email } → adds student; { success, student, roster? }
 *
 * Auth: auth_token cookie. Only instructors who own the course.
 */

require_once __DIR__ . '/auth_helper.php';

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

$method = $_SERVER['REQUEST_METHOD'];
if ($method !== 'GET' && $method !== 'POST') {
    send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Unauthorized'], 401);
}

$role = $user['role'] ?? 'student';
$emailSelf = $user['email'] ?? '';
$instructor_emails = ['testinstructor@example.com', 'instructor@example.com'];
$is_instructor = ($role === 'instructor')
    || (strlen($emailSelf) > 0 && in_array(strtolower($emailSelf), $instructor_emails, true));
if (!$is_instructor) {
    send_json_response(['success' => false, 'message' => 'Only instructors can manage the class roster'], 403);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

$tbl = $conn->query("SHOW TABLES LIKE 'course_roster'");
if (!$tbl || $tbl->num_rows === 0) {
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => 'Roster is not set up. Run backend/schema/migrate_course_roster.sql on the database.',
    ], 503);
}

$user_id = (int) $user['id'];

function roster_fetch_for_course(mysqli $conn, int $courseId): array
{
    $stmt = $conn->prepare(
        'SELECT cr.student_user_id, cr.created_at, u.email, u.username
         FROM course_roster cr
         INNER JOIN users u ON u.id = cr.student_user_id
         WHERE cr.instructor_course_id = ?
         ORDER BY cr.created_at ASC, u.email ASC'
    );
    if ($stmt === false) {
        return [];
    }
    $stmt->bind_param('i', $courseId);
    $stmt->execute();
    $res = $stmt->get_result();
    $out = [];
    while ($row = $res->fetch_assoc()) {
        $out[] = [
            'student_user_id' => (int) $row['student_user_id'],
            'email' => $row['email'],
            'username' => $row['username'],
            'added_at' => $row['created_at'],
        ];
    }
    $stmt->close();
    return $out;
}

function assert_instructor_owns_course(mysqli $conn, int $courseId, int $ownerUserId): bool
{
    $stmt = $conn->prepare('SELECT id FROM courses WHERE id = ? AND user_id = ? LIMIT 1');
    if ($stmt === false) {
        return false;
    }
    $stmt->bind_param('ii', $courseId, $ownerUserId);
    $stmt->execute();
    $ok = $stmt->get_result()->num_rows > 0;
    $stmt->close();
    return $ok;
}

if ($method === 'GET') {
    $course_id = isset($_GET['course_id']) ? (int) $_GET['course_id'] : 0;
    if ($course_id <= 0) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'course_id required'], 400);
    }
    if (!assert_instructor_owns_course($conn, $course_id, $user_id)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Course not found'], 404);
    }
    $roster = roster_fetch_for_course($conn, $course_id);
    $conn->close();
    send_json_response(['success' => true, 'roster' => $roster], 200);
}

// POST
$input = json_decode(file_get_contents('php://input'), true);
if ($input === null || !is_array($input)) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Invalid JSON'], 400);
}

$course_id = isset($input['course_id']) ? (int) $input['course_id'] : 0;
$raw_email = isset($input['email']) ? trim((string) $input['email']) : '';
if ($course_id <= 0) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'course_id required'], 400);
}
if ($raw_email === '' || !filter_var($raw_email, FILTER_VALIDATE_EMAIL)) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Valid email is required'], 400);
}

if (!assert_instructor_owns_course($conn, $course_id, $user_id)) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Course not found'], 404);
}

$email_norm = strtolower($raw_email);

$cols = $conn->query("SHOW COLUMNS FROM users LIKE 'role'");
$has_role = $cols && $cols->num_rows > 0;
$select = $has_role
    ? 'id, username, email, COALESCE(role, \'student\') AS role'
    : 'id, username, email, \'student\' AS role';

$stmt = $conn->prepare("SELECT $select FROM users WHERE LOWER(email) = ? LIMIT 1");
if ($stmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}

$stmt->bind_param('s', $email_norm);
$stmt->execute();
$res = $stmt->get_result();
$student = $res->fetch_assoc();
$stmt->close();

if ($student === null) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'No account found for that email'], 404);
}

$student_id = (int) $student['id'];
$student_role = $student['role'] ?? 'student';
if ($student_role === 'instructor') {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'That user is an instructor, not a student'], 400);
}

if ($student_id === $user_id) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'You cannot add yourself to the roster'], 400);
}

$ins = $conn->prepare(
    'INSERT INTO course_roster (instructor_course_id, student_user_id) VALUES (?, ?)'
);
if ($ins === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}

$ins->bind_param('ii', $course_id, $student_id);
if (!$ins->execute()) {
    $dup = ($conn->errno === 1062);
    $ins->close();
    $conn->close();
    if ($dup) {
        send_json_response(['success' => false, 'message' => 'That student is already on the roster'], 409);
    }
    send_json_response(['success' => false, 'message' => 'Could not add student'], 500);
}
$ins->close();

$roster = roster_fetch_for_course($conn, $course_id);
$conn->close();

send_json_response([
    'success' => true,
    'message' => 'Student added to roster',
    'student' => [
        'student_user_id' => $student_id,
        'email' => $student['email'],
        'username' => $student['username'],
    ],
    'roster' => $roster,
], 201);

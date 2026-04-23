<?php
/**
 * Create Course API
 * POST: Create a new course for the authenticated user (instructor)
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

$course_name = isset($input['course_name']) ? trim($input['course_name']) : '';
$course_code = isset($input['course_code']) ? trim($input['course_code']) : '';
$department = isset($input['department']) ? trim($input['department']) : '';
$course_description = isset($input['course_description']) ? trim($input['course_description']) : '';
$schedule_days = isset($input['schedule_days']) ? $input['schedule_days'] : [];
$schedule_start = isset($input['schedule_start']) ? trim($input['schedule_start']) : '';
$schedule_end = isset($input['schedule_end']) ? trim($input['schedule_end']) : '';

if ($course_name === '' || $course_code === '' || $department === '' || $course_description === '') {
    send_json_response(['success' => false, 'message' => 'Course name, code, department, and description are required'], 400);
}

if (!is_array($schedule_days) || count($schedule_days) === 0) {
    send_json_response(['success' => false, 'message' => 'Select at least one day for the weekly schedule'], 400);
}

if ($schedule_start === '' || $schedule_end === '') {
    send_json_response(['success' => false, 'message' => 'Start and end times are required'], 400);
}

$valid_days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
$schedule_days = array_values(array_intersect($valid_days, $schedule_days));
if (count($schedule_days) === 0) {
    send_json_response(['success' => false, 'message' => 'Invalid schedule days'], 400);
}

$schedule_days_str = implode(',', $schedule_days);

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

$cols = $conn->query("SHOW COLUMNS FROM courses LIKE 'schedule_days'");
if ($cols && $cols->num_rows === 0) {
    $conn->query("ALTER TABLE courses ADD COLUMN schedule_days VARCHAR(64) NULL AFTER progress");
    $conn->query("ALTER TABLE courses ADD COLUMN schedule_start VARCHAR(16) NULL AFTER schedule_days");
    $conn->query("ALTER TABLE courses ADD COLUMN schedule_end VARCHAR(16) NULL AFTER schedule_start");
}

$day_map = ['Mon' => 1, 'Tue' => 2, 'Wed' => 3, 'Thu' => 4, 'Fri' => 5, 'Sat' => 6, 'Sun' => 7];
$today = (int) date('N');
$schedule_indices = array_map(function ($d) use ($day_map) {
    return $day_map[$d];
}, $schedule_days);
sort($schedule_indices);

$next_day_num = null;
foreach ($schedule_indices as $d) {
    if ($d >= $today) {
        $next_day_num = $d;
        break;
    }
}
if ($next_day_num === null) {
    $next_day_num = $schedule_indices[0];
}

$day_names = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
$day_abbrev = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
$next_day_name = $day_names[$next_day_num];

if ($next_day_num === $today) {
    $next_class = "Today, " . $schedule_start;
} elseif ($next_day_num === $today + 1 || ($today === 7 && $next_day_num === 1)) {
    $next_class = "Tomorrow, " . $schedule_start;
} else {
    $next_class = $next_day_name . ", " . $schedule_start;
}

$user_id = (int) $user['id'];
$progress = 0;

/*
 * Duplicate-course policy:
 *  1. Same instructor cannot have two courses on their own account with the
 *     same code AND the same title (case-insensitive).
 *  2. Two different instructors cannot share the same course code globally
 *     (regardless of title). Only other *instructor*-owned rows count; students
 *     have demo/seed rows in this table that must not block instructor creates.
 */
$check = $conn->prepare("SELECT id FROM courses WHERE user_id = ? AND code = ? AND LOWER(title) = LOWER(?) LIMIT 1");
if ($check === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}
$check->bind_param("iss", $user_id, $course_code, $course_name);
$check->execute();
if ($check->get_result()->num_rows > 0) {
    $check->close();
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => 'You already have a course with this code and title on your account. Use a different code or title.'
    ], 409);
}
$check->close();

$crossCheck = $conn->prepare(
    "SELECT c.id FROM courses c INNER JOIN users u ON u.id = c.user_id
     WHERE c.user_id <> ? AND u.role = 'instructor' AND c.code = ? LIMIT 1"
);
if ($crossCheck === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}
$crossCheck->bind_param("is", $user_id, $course_code);
$crossCheck->execute();
if ($crossCheck->get_result()->num_rows > 0) {
    $crossCheck->close();
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => 'Another instructor has already created a course with this code. Please choose a different course code.'
    ], 409);
}
$crossCheck->close();

$stmt = $conn->prepare("INSERT INTO courses (user_id, code, title, next_class, progress, schedule_days, schedule_start, schedule_end) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
if ($stmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}

$stmt->bind_param("isssisss", $user_id, $course_code, $course_name, $next_class, $progress, $schedule_days_str, $schedule_start, $schedule_end);

if ($stmt->execute()) {
    $course_id = $conn->insert_id;
    $stmt->close();
    $conn->close();
    send_json_response([
        'success' => true,
        'message' => 'Course created successfully',
        'course' => [
            'id' => (int) $course_id,
            'code' => $course_code,
            'title' => $course_name,
            'next' => $next_class,
            'progress' => $progress
        ]
    ], 201);
} else {
    $err = $stmt->error;
    $stmt->close();
    $conn->close();
    if (strpos($err, 'Duplicate') !== false) {
        send_json_response(['success' => false, 'message' => 'A course with this code already exists'], 409);
    }
    send_json_response(['success' => false, 'message' => 'Failed to create course'], 500);
}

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

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

function compute_next_class($schedule_days_str, $schedule_start) {
    if (empty($schedule_days_str) || empty($schedule_start)) {
        return null;
    }
    $day_map = ['Mon' => 1, 'Tue' => 2, 'Wed' => 3, 'Thu' => 4, 'Fri' => 5, 'Sat' => 6, 'Sun' => 7];
    $day_names = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    $today = (int) date('N');
    $schedule_days = array_map('trim', explode(',', $schedule_days_str));
    $schedule_indices = [];
    foreach ($schedule_days as $d) {
        if (isset($day_map[$d])) {
            $schedule_indices[] = $day_map[$d];
        }
    }
    if (empty($schedule_indices)) {
        return null;
    }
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
    $next_day_name = $day_names[$next_day_num];
    if ($next_day_num === $today) {
        return "Today, " . $schedule_start;
    }
    if ($next_day_num === $today + 1 || ($today === 7 && $next_day_num === 1)) {
        return "Tomorrow, " . $schedule_start;
    }
    return $next_day_name . ", " . $schedule_start;
}

$user_id = (int) $user['id'];
$has_schedule = false;
$cols = $conn->query("SHOW COLUMNS FROM courses LIKE 'schedule_days'");
if ($cols && $cols->num_rows > 0) {
    $has_schedule = true;
}
$cols_grading = $conn->query("SHOW COLUMNS FROM courses LIKE 'grading_criteria'");
$cols_start = $conn->query("SHOW COLUMNS FROM courses LIKE 'course_start_date'");
$cols_end = $conn->query("SHOW COLUMNS FROM courses LIKE 'course_end_date'");
$has_settings = ($cols_grading && $cols_grading->num_rows > 0) && ($cols_start && $cols_start->num_rows > 0) && ($cols_end && $cols_end->num_rows > 0);
$select_cols = $has_schedule
    ? "id, code, title, next_class, progress, schedule_days, schedule_start, schedule_end"
    : "id, code, title, next_class, progress";
$select_cols = $has_settings ? ($select_cols . ", grading_criteria, course_start_date, course_end_date") : $select_cols;
$stmt = $conn->prepare("SELECT $select_cols FROM courses WHERE user_id = ? ORDER BY id ASC");
if ($stmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}

$stmt->bind_param("i", $user_id);
$stmt->execute();
$result = $stmt->get_result();

$courses = [];
while ($row = $result->fetch_assoc()) {
    $next = $row['next_class'];
    if ($has_schedule && !empty($row['schedule_days']) && !empty($row['schedule_start'])) {
        $computed = compute_next_class($row['schedule_days'], $row['schedule_start']);
        if ($computed !== null) {
            $next = $computed;
        }
    }
    $course_payload = [
        'id' => (int) $row['id'],
        'code' => $row['code'],
        'title' => $row['title'],
        'next' => $next,
        'progress' => (int) $row['progress']
    ];
    if ($has_schedule) {
        $course_payload['schedule_days'] = $row['schedule_days'] ?? null;
        $course_payload['schedule_start'] = $row['schedule_start'] ?? null;
        $course_payload['schedule_end'] = $row['schedule_end'] ?? null;
    }
    if ($has_settings) {
        $course_payload['grading_criteria'] = $row['grading_criteria'] ?? null;
        $course_payload['course_start_date'] = $row['course_start_date'] ?? null;
        $course_payload['course_end_date'] = $row['course_end_date'] ?? null;
    }
    $courses[] = $course_payload;
}

$stmt->close();
$conn->close();

send_json_response(['success' => true, 'courses' => $courses], 200);

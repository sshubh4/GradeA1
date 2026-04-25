<?php
/**
 * Single course for the authenticated user (course home page)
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

/** Match frontend src/utils/userRole.js — who counts as instructor for display fallback */
function course_api_user_treated_as_instructor(array $u) {
    if (($u['role'] ?? 'student') === 'instructor') {
        return true;
    }
    $email = strtolower(trim($u['email'] ?? ''));
    if ($email === '') {
        return false;
    }
    static $fallback = ['testinstructor@example.com', 'instructor@example.com', 'emptyinstructor@example.com'];
    return in_array($email, $fallback, true);
}

$has_instructor = false;
$cols = $conn->query("SHOW COLUMNS FROM courses LIKE 'instructor_name'");
if ($cols && $cols->num_rows > 0) {
    $has_instructor = true;
}

$has_schedule = false;
$cols = $conn->query("SHOW COLUMNS FROM courses LIKE 'schedule_days'");
if ($cols && $cols->num_rows > 0) {
    $has_schedule = true;
}

$has_msfu = false;
$colsMsfu = $conn->query("SHOW COLUMNS FROM courses LIKE 'meeting_schedule_file_uploaded'");
if ($colsMsfu && $colsMsfu->num_rows > 0) {
    $has_msfu = true;
}

$has_term = false;
$colsTerm = $conn->query("SHOW COLUMNS FROM courses LIKE 'term'");
if ($colsTerm && $colsTerm->num_rows > 0) {
    $has_term = true;
}

$select = $has_instructor
    ? 'id, code, title, instructor_name, next_class, progress, schedule_days, schedule_start, schedule_end'
    : 'id, code, title, next_class, progress, schedule_days, schedule_start, schedule_end';
if (!$has_schedule) {
    $select = $has_instructor
        ? 'id, code, title, instructor_name, next_class, progress'
        : 'id, code, title, next_class, progress';
}
if ($has_msfu) {
    $select .= ', meeting_schedule_file_uploaded';
}
if ($has_term) {
    $select .= ', term';
}

$stmt = $conn->prepare("SELECT $select FROM courses WHERE id = ? AND user_id = ? LIMIT 1");
if ($stmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}

$stmt->bind_param('ii', $course_id, $user_id);
$stmt->execute();
$result = $stmt->get_result();
$row = $result->fetch_assoc();
$stmt->close();

if ($row === null) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Course not found'], 404);
}

// Count courses for this user ("N courses" in UI)
$r2 = $conn->query("SELECT COUNT(*) AS cnt FROM courses WHERE user_id = $user_id");
$enrolled = 0;
if ($r2) {
    $enrolled = (int) ($r2->fetch_assoc()['cnt'] ?? 0);
}

$conn->close();

function compute_next_class_ch($schedule_days_str, $schedule_start) {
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

$next = $row['next_class'];
$sched_days = $row['schedule_days'] ?? null;
$sched_start = $row['schedule_start'] ?? null;
if ($has_schedule && !empty($sched_days) && !empty($sched_start)) {
    $computed = compute_next_class_ch($sched_days, $sched_start);
    if ($computed !== null) {
        $next = $computed;
    }
}

$out = [
    'id' => (int) $row['id'],
    'code' => $row['code'],
    'title' => $row['title'],
    'next' => $next,
    'progress' => (int) $row['progress'],
    'enrolled_course_count' => $enrolled,
];
if ($has_term) {
    $out['term'] = $row['term'] ?? null;
}
if ($has_instructor) {
    $raw = $row['instructor_name'] ?? null;
    $trimmed = is_string($raw) ? trim($raw) : '';
    if ($trimmed !== '') {
        $out['instructor_name'] = $raw;
    } elseif (course_api_user_treated_as_instructor($user)) {
        $out['instructor_name'] = $user['username'];
    } else {
        $out['instructor_name'] = null;
    }
} else {
    $out['instructor_name'] = null;
}

if ($has_msfu) {
    $out['meeting_schedule_file_uploaded'] = !empty($row['meeting_schedule_file_uploaded']);
}

send_json_response(['success' => true, 'course' => $out], 200);

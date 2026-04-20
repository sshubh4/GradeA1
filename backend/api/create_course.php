<?php
/**
 * Create Course API
 * POST: Create a new course for the authenticated user (instructor)
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/course_roster_lib.php';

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
$course_code_raw = isset($input['course_code']) ? trim((string) $input['course_code']) : '';
$course_code = trim(preg_replace('/\s+/', ' ', $course_code_raw));
$department = isset($input['department']) ? trim($input['department']) : '';
$course_description = isset($input['course_description']) ? trim($input['course_description']) : '';
$schedule_days = isset($input['schedule_days']) ? $input['schedule_days'] : [];
$schedule_start = isset($input['schedule_start']) ? trim($input['schedule_start']) : '';
$schedule_end = isset($input['schedule_end']) ? trim($input['schedule_end']) : '';
$course_start_date = isset($input['course_start_date']) ? trim((string) $input['course_start_date']) : '';
$course_end_date = isset($input['course_end_date']) ? trim((string) $input['course_end_date']) : '';

if ($course_name === '' || $course_code === '' || $department === '' || $course_description === '') {
    send_json_response(['success' => false, 'message' => 'Course name, code, department, and description are required'], 400);
}

function create_course_is_valid_date_ymd($s)
{
    if (!is_string($s) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $s)) {
        return false;
    }
    $parts = explode('-', $s);
    return checkdate((int) $parts[1], (int) $parts[2], (int) $parts[0]);
}

function create_course_parse_time_to_minutes($time_str)
{
    $time_str = trim((string) $time_str);
    if (preg_match('/^(\d{1,2}):(\d{2})\s*([AaPp][Mm])$/', $time_str, $m)) {
        $hour = (int) $m[1];
        $minute = (int) $m[2];
        $period = strtoupper($m[3]);
        if ($hour < 1 || $hour > 12 || $minute < 0 || $minute > 59) {
            return null;
        }
        if ($hour === 12) {
            $hour = 0;
        }
        if ($period === 'PM') {
            $hour += 12;
        }
        return ($hour * 60) + $minute;
    }

    if (preg_match('/^(\d{1,2}):(\d{2})$/', $time_str, $m)) {
        $hour = (int) $m[1];
        $minute = (int) $m[2];
        if ($hour < 0 || $hour > 23 || $minute < 0 || $minute > 59) {
            return null;
        }
        return ($hour * 60) + $minute;
    }

    return null;
}

if (!is_array($schedule_days) || count($schedule_days) === 0) {
    send_json_response(['success' => false, 'message' => 'Select at least one day for the weekly schedule'], 400);
}

if ($schedule_start === '' || $schedule_end === '') {
    send_json_response(['success' => false, 'message' => 'Start and end times are required'], 400);
}

$start_minutes = create_course_parse_time_to_minutes($schedule_start);
$end_minutes = create_course_parse_time_to_minutes($schedule_end);
if ($start_minutes === null || $end_minutes === null) {
    send_json_response(['success' => false, 'message' => 'Invalid schedule time format'], 422);
}
if ($end_minutes <= $start_minutes) {
    send_json_response(['success' => false, 'message' => 'Class end time must be after start time'], 422);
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

$cols_grading = $conn->query("SHOW COLUMNS FROM courses LIKE 'grading_criteria'");
if ($cols_grading && $cols_grading->num_rows === 0) {
    $conn->query('ALTER TABLE courses ADD COLUMN grading_criteria TEXT NULL');
}
$cols_sd = $conn->query("SHOW COLUMNS FROM courses LIKE 'course_start_date'");
if ($cols_sd && $cols_sd->num_rows === 0) {
    $conn->query('ALTER TABLE courses ADD COLUMN course_start_date DATE NULL');
}
$cols_ed = $conn->query("SHOW COLUMNS FROM courses LIKE 'course_end_date'");
if ($cols_ed && $cols_ed->num_rows === 0) {
    $conn->query('ALTER TABLE courses ADD COLUMN course_end_date DATE NULL');
}
$cols_inst = $conn->query("SHOW COLUMNS FROM courses LIKE 'instructor_name'");
if ($cols_inst && $cols_inst->num_rows === 0) {
    $conn->query('ALTER TABLE courses ADD COLUMN instructor_name VARCHAR(255) NULL AFTER title');
}

$r_cs = $conn->query("SHOW COLUMNS FROM courses LIKE 'course_start_date'");
$has_course_start = $r_cs && $r_cs->num_rows > 0;
$r_ce = $conn->query("SHOW COLUMNS FROM courses LIKE 'course_end_date'");
$has_course_end = $r_ce && $r_ce->num_rows > 0;
if ($has_course_start && $has_course_end) {
    if ($course_start_date === '' || $course_end_date === '') {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Course start date and end date are required'], 400);
    }
    if (!create_course_is_valid_date_ymd($course_start_date) || !create_course_is_valid_date_ymd($course_end_date)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid course dates (use YYYY-MM-DD)'], 422);
    }
    if ($course_end_date < $course_start_date) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Course end date cannot be before the start date'], 422);
    }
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

$new_code_key = roster_normalize_course_code_key($course_code);
$list = $conn->prepare('SELECT id, code FROM courses WHERE user_id = ?');
if ($list === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}
$list->bind_param('i', $user_id);
$list->execute();
$lr = $list->get_result();
while ($lr && ($crow = $lr->fetch_assoc())) {
    if (roster_normalize_course_code_key($crow['code']) === $new_code_key) {
        $list->close();
        $conn->close();
        send_json_response(['success' => false, 'message' => 'A course with this code already exists'], 409);
    }
}
$list->close();

$instructor_display = trim((string) ($user['username'] ?? ''));
if ($instructor_display === '') {
    $instructor_display = trim((string) ($user['email'] ?? ''));
}

$insert_cols = 'user_id, code, title, next_class, progress, schedule_days, schedule_start, schedule_end';
$insert_placeholders = '?, ?, ?, ?, ?, ?, ?, ?';
$bind_types = 'isssisss';
$bind_params = [$user_id, $course_code, $course_name, $next_class, $progress, $schedule_days_str, $schedule_start, $schedule_end];

$r_in = $conn->query("SHOW COLUMNS FROM courses LIKE 'instructor_name'");
$has_inst_col = $r_in && $r_in->num_rows > 0;
if ($has_inst_col) {
    $insert_cols .= ', instructor_name';
    $insert_placeholders .= ', ?';
    $bind_types .= 's';
    $bind_params[] = $instructor_display;
}
if ($has_course_start && $has_course_end) {
    $insert_cols .= ', course_start_date, course_end_date';
    $insert_placeholders .= ', ?, ?';
    $bind_types .= 'ss';
    $bind_params[] = $course_start_date;
    $bind_params[] = $course_end_date;
}

$sql = "INSERT INTO courses ($insert_cols) VALUES ($insert_placeholders)";
$stmt = $conn->prepare($sql);
if ($stmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}

$stmt->bind_param($bind_types, ...$bind_params);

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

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

/**
 * @param string $schedule_days_str Comma-separated day abbreviations from DB
 * @return string[]
 */
function create_course_days_from_csv($schedule_days_str)
{
    $out = [];
    foreach (preg_split('/\s*,\s*/', trim((string) $schedule_days_str)) as $p) {
        $p = trim($p);
        if ($p !== '') {
            $out[] = $p;
        }
    }
    return $out;
}

function create_course_ymd_ranges_overlap_soft($s1, $e1, $s2, $e2)
{
    $v1 = create_course_is_valid_date_ymd($s1) && create_course_is_valid_date_ymd($e1);
    $v2 = create_course_is_valid_date_ymd($s2) && create_course_is_valid_date_ymd($e2);
    if ($v1 && $v2) {
        return !($e1 < $s2 || $e2 < $s1);
    }
    return true;
}

/**
 * True if weekly meeting times overlap on at least one shared day (strict overlap, not edge-touch).
 */
function create_course_weekly_time_overlap(array $daysNew, $startMinNew, $endMinNew, $daysStrExisting, $startExisting, $endExisting, $courseStartNew, $courseEndNew, $courseStartEx, $courseEndEx)
{
    $valid_days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    $daysEx = array_values(array_intersect($valid_days, create_course_days_from_csv($daysStrExisting)));
    $daysN = array_values(array_intersect($valid_days, $daysNew));
    if ($startMinNew >= $endMinNew) {
        return false;
    }
    $smE = create_course_parse_time_to_minutes($startExisting);
    $emE = create_course_parse_time_to_minutes($endExisting);
    if ($smE === null || $emE === null || $smE >= $emE) {
        return false;
    }
    if (!create_course_ymd_ranges_overlap_soft($courseStartNew, $courseEndNew, $courseStartEx, $courseEndEx)) {
        return false;
    }
    $common = array_intersect($daysN, $daysEx);
    if (count($common) === 0) {
        return false;
    }
    return max($startMinNew, $smE) < min($endMinNew, $emE);
}

$input = json_decode(file_get_contents('php://input'), true);
if ($input === null) {
    send_json_response(['success' => false, 'message' => 'Invalid JSON'], 400);
}

$course_name = isset($input['course_name']) ? trim($input['course_name']) : '';
$course_code_raw = isset($input['course_code']) ? trim((string) $input['course_code']) : '';
$course_code = trim(preg_replace('/\s+/', ' ', $course_code_raw));
$term = isset($input['term']) ? trim((string) $input['term']) : '';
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

/*
 * Term must come from a fixed list; the same course code can be reused across
 * different terms but not twice in the same term (enforced further below).
 */
$ALLOWED_TERMS = ['Spring 2026', 'Fall 2026', 'Spring 2027'];
if (!in_array($term, $ALLOWED_TERMS, true)) {
    send_json_response([
        'success' => false,
        'message' => 'Please select a valid course term (Spring 2026, Fall 2026, or Spring 2027).',
    ], 400);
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

$term_col = $conn->query("SHOW COLUMNS FROM courses LIKE 'term'");
if ($term_col && $term_col->num_rows === 0) {
    $conn->query('ALTER TABLE courses ADD COLUMN term VARCHAR(32) NULL AFTER code');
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
$next_day_name = $day_names[$next_day_num];

if ($next_day_num === $today) {
    $next_class = 'Today, ' . $schedule_start;
} elseif ($next_day_num === $today + 1 || ($today === 7 && $next_day_num === 1)) {
    $next_class = 'Tomorrow, ' . $schedule_start;
} else {
    $next_class = $next_day_name . ', ' . $schedule_start;
}

$user_id = (int) $user['id'];
$progress = 0;

/*
 * Duplicate-course policy is scoped by course term:
 *  - The same course code may be reused across different terms.
 *  - Within a single term, the course code must be unique across all
 *    instructors; the same instructor cannot create the same code twice
 *    in that term either.
 *  - Student-owned demo rows in `courses` are ignored for the cross-instructor check.
 */
$check = $conn->prepare('SELECT id FROM courses WHERE user_id = ? AND code = ? AND term = ? LIMIT 1');
if ($check === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}
$check->bind_param('iss', $user_id, $course_code, $term);
$check->execute();
if ($check->get_result()->num_rows > 0) {
    $check->close();
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => "You already have a course with this code for $term. Use a different code or choose a different term.",
    ], 409);
}
$check->close();

$crossCheck = $conn->prepare(
    'SELECT c.id FROM courses c INNER JOIN users u ON u.id = c.user_id
     WHERE c.user_id <> ? AND u.role = \'instructor\' AND c.code = ? AND c.term = ? LIMIT 1'
);
if ($crossCheck === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}
$crossCheck->bind_param('iss', $user_id, $course_code, $term);
$crossCheck->execute();
if ($crossCheck->get_result()->num_rows > 0) {
    $crossCheck->close();
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => "Another instructor has already created a course with this code for $term. Please choose a different course code or a different term.",
    ], 409);
}
$crossCheck->close();

$overlapStmt = $conn->prepare(
    'SELECT schedule_days, schedule_start, schedule_end, course_start_date, course_end_date, code
     FROM courses WHERE user_id = ? AND term = ?'
);
if ($overlapStmt !== false) {
    $overlapStmt->bind_param('is', $user_id, $term);
    $overlapStmt->execute();
    $or = $overlapStmt->get_result();
    while ($ex = $or->fetch_assoc()) {
        $exStart = isset($ex['course_start_date']) ? trim((string) $ex['course_start_date']) : '';
        $exEnd = isset($ex['course_end_date']) ? trim((string) $ex['course_end_date']) : '';
        if (create_course_weekly_time_overlap(
            $schedule_days,
            $start_minutes,
            $end_minutes,
            (string) ($ex['schedule_days'] ?? ''),
            (string) ($ex['schedule_start'] ?? ''),
            (string) ($ex['schedule_end'] ?? ''),
            $course_start_date,
            $course_end_date,
            $exStart,
            $exEnd
        )) {
            $overlapStmt->close();
            $conn->close();
            send_json_response([
                'success' => false,
                'message' => 'This meeting pattern overlaps another section you already teach this term (same day and overlapping times). Choose different days or times.',
            ], 409);
        }
    }
    $overlapStmt->close();
}

$instructor_display = trim((string) ($user['username'] ?? ''));
if ($instructor_display === '') {
    $instructor_display = trim((string) ($user['email'] ?? ''));
}

$insert_cols = 'user_id, code, term, title, next_class, progress, schedule_days, schedule_start, schedule_end';
$insert_placeholders = '?, ?, ?, ?, ?, ?, ?, ?, ?';
$bind_types = 'issssisss';
$bind_params = [$user_id, $course_code, $term, $course_name, $next_class, $progress, $schedule_days_str, $schedule_start, $schedule_end];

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

$refs = [];
$refs[] = &$bind_types;
foreach ($bind_params as $k => $_v) {
    $refs[] = &$bind_params[$k];
}
if (!call_user_func_array([$stmt, 'bind_param'], $refs)) {
    $stmt->close();
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}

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
            'term' => $term,
            'title' => $course_name,
            'next' => $next_class,
            'progress' => $progress,
        ],
    ], 201);
}

$err = $stmt->error;
$stmt->close();
$conn->close();
if (strpos($err, 'Duplicate') !== false) {
    send_json_response([
        'success' => false,
        'message' => "A course with this code already exists for $term.",
    ], 409);
}
send_json_response(['success' => false, 'message' => 'Failed to create course'], 500);

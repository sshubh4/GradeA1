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
$is_instructor = (($user['role'] ?? 'student') === 'instructor');

function courses_table_has_column($conn, $name) {
    $esc = $conn->real_escape_string($name);
    $r = $conn->query("SHOW COLUMNS FROM courses LIKE '$esc'");
    return $r && $r->num_rows > 0;
}

/**
 * For students: pull grading + term dates from the instructor's canonical course row
 * (roster link if present, else same course code on an instructor account).
 */
function course_roster_table_exists($conn) {
    $r = $conn->query("SHOW TABLES LIKE 'course_roster'");
    return $r && $r->num_rows > 0;
}

function users_table_has_role($conn) {
    $r = $conn->query("SHOW COLUMNS FROM users LIKE 'role'");
    return $r && $r->num_rows > 0;
}

function fetch_instructor_settings_overlay(mysqli $conn, int $student_user_id, string $course_code, bool $has_roster) {
    if ($has_roster) {
        $stmt = $conn->prepare(
            'SELECT ic.grading_criteria, ic.course_start_date, ic.course_end_date
             FROM course_roster cr
             INNER JOIN courses ic ON ic.id = cr.instructor_course_id
             WHERE cr.student_user_id = ? AND ic.code = ?
             LIMIT 1'
        );
        if ($stmt) {
            $stmt->bind_param('is', $student_user_id, $course_code);
            $stmt->execute();
            $res = $stmt->get_result();
            $row = $res->fetch_assoc();
            $stmt->close();
            if ($row) {
                return $row;
            }
        }
    }
    $has_role = users_table_has_role($conn);
    if ($has_role) {
        $stmt = $conn->prepare(
            'SELECT c.grading_criteria, c.course_start_date, c.course_end_date
             FROM courses c
             INNER JOIN users u ON u.id = c.user_id
             WHERE c.code = ? AND COALESCE(u.role, \'student\') = \'instructor\'
             ORDER BY c.id ASC
             LIMIT 1'
        );
    } else {
        $stmt = $conn->prepare(
            'SELECT c.grading_criteria, c.course_start_date, c.course_end_date
             FROM courses c
             WHERE c.code = ?
             ORDER BY (CASE WHEN c.grading_criteria IS NOT NULL AND TRIM(c.grading_criteria) <> \'\' THEN 0 ELSE 1 END), c.id ASC
             LIMIT 1'
        );
    }
    if ($stmt === false) {
        return null;
    }
    $stmt->bind_param('s', $course_code);
    $stmt->execute();
    $res = $stmt->get_result();
    $row = $res->fetch_assoc();
    $stmt->close();
    return $row ?: null;
}

$has_next_class = courses_table_has_column($conn, 'next_class');
$has_schedule_days = courses_table_has_column($conn, 'schedule_days');
$has_schedule_start = courses_table_has_column($conn, 'schedule_start');
$has_schedule_end = courses_table_has_column($conn, 'schedule_end');
$has_schedule = $has_schedule_days && $has_schedule_start;
$has_grading = courses_table_has_column($conn, 'grading_criteria');
$has_course_start = courses_table_has_column($conn, 'course_start_date');
$has_course_end = courses_table_has_column($conn, 'course_end_date');
$has_settings = $has_grading && $has_course_start && $has_course_end;
$has_roster = course_roster_table_exists($conn);

$select_parts = ['id', 'code', 'title'];
if ($has_next_class) {
    $select_parts[] = 'next_class';
}
$select_parts[] = 'progress';
if ($has_schedule_days) {
    $select_parts[] = 'schedule_days';
}
if ($has_schedule_start) {
    $select_parts[] = 'schedule_start';
}
if ($has_schedule_end) {
    $select_parts[] = 'schedule_end';
}
if ($has_settings) {
    $select_parts[] = 'grading_criteria';
    $select_parts[] = 'course_start_date';
    $select_parts[] = 'course_end_date';
}
$select_cols = implode(', ', $select_parts);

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
    $next = $has_next_class ? ($row['next_class'] ?? '') : '';
    $start_raw = $row['schedule_start'] ?? null;
    if ($start_raw !== null && $start_raw !== '') {
        if (strpos((string) $start_raw, ':') !== false) {
            $p = explode(':', (string) $start_raw);
            $start_raw = sprintf('%02d:%02d', (int) $p[0], isset($p[1]) ? (int) $p[1] : 0);
        }
    }
    if ($has_schedule && !empty($row['schedule_days']) && !empty($start_raw)) {
        $computed = compute_next_class($row['schedule_days'], $start_raw);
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
    if ($has_schedule_days) {
        $course_payload['schedule_days'] = $row['schedule_days'] ?? null;
    }
    if ($has_schedule_start) {
        $course_payload['schedule_start'] = $row['schedule_start'] ?? null;
    }
    if ($has_schedule_end) {
        $course_payload['schedule_end'] = $row['schedule_end'] ?? null;
    }
    if ($has_settings) {
        $g = $row['grading_criteria'] ?? null;
        if ($g !== null && $g !== '') {
            $g = html_entity_decode((string) $g, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        }
        $start_d = $row['course_start_date'] ?? null;
        $end_d = $row['course_end_date'] ?? null;

        if (!$is_instructor) {
            $ov = fetch_instructor_settings_overlay($conn, $user_id, (string) $row['code'], $has_roster);
            if ($ov !== null) {
                if (isset($ov['grading_criteria']) && $ov['grading_criteria'] !== null && trim((string) $ov['grading_criteria']) !== '') {
                    $g = html_entity_decode((string) $ov['grading_criteria'], ENT_QUOTES | ENT_HTML5, 'UTF-8');
                }
                if (!empty($ov['course_start_date'])) {
                    $start_d = $ov['course_start_date'];
                }
                if (!empty($ov['course_end_date'])) {
                    $end_d = $ov['course_end_date'];
                }
            }
        }

        $course_payload['grading_criteria'] = $g;
        $course_payload['course_start_date'] = $start_d;
        $course_payload['course_end_date'] = $end_d;
    }
    $courses[] = $course_payload;
}

$stmt->close();
$conn->close();

send_json_response(['success' => true, 'courses' => $courses], 200);

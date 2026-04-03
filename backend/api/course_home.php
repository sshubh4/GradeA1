<?php
/**
 * Student course home — single backend entry for course header + deadlines.
 *
 * GET course_home.php?course_id=<int>              → { success, course, deadlines } (full page)
 * GET course_home.php?course_id=<int>&part=course   → { success, course } only
 * GET course_home.php?course_id=<int>&part=deadlines → { success, deadlines } for that course
 * GET course_home.php?part=deadlines               → { success, deadlines } for all user's courses
 *
 * Auth: auth_token cookie (same stack as course.php / deadlines.php via auth_helper.php).
 */
require_once __DIR__ . '/auth_helper.php';

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header('Access-Control-Allow-Origin: ' . get_cors_origin());
    header('Access-Control-Allow-Methods: GET, OPTIONS');
    header('Access-Control-Allow-Headers: ' . 'Content-Type');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Max-Age: 86400');
    http_response_code(200);
    exit;
}

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: ' . get_cors_origin());
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    send_json_response(['success' => false, 'error' => 'Method not allowed'], 405);
}

$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Not authenticated'], 401);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

$userId = (int) $user['id'];

$part = isset($_GET['part']) ? strtolower(trim((string) $_GET['part'])) : '';
if ($part !== '' && !in_array($part, ['course', 'deadlines', 'full'], true)) {
    send_json_response(['success' => false, 'error' => 'Invalid part (use course, deadlines, full, or omit)'], 400);
}

$rawCourseId = isset($_GET['course_id']) ? $_GET['course_id'] : null;
$hasCourseId = $rawCourseId !== null && $rawCourseId !== '' && ctype_digit((string) $rawCourseId);
$courseId = $hasCourseId ? (int) $rawCourseId : 0;

if (!$hasCourseId) {
    if ($part === 'course' || $part === 'full') {
        $conn->close();
        send_json_response(['success' => false, 'error' => 'Invalid or missing course_id'], 400);
    }
    $deadlines = course_home_fetch_deadlines_json($conn, $userId, null, $user);
    $conn->close();
    send_json_response(['success' => true, 'deadlines' => $deadlines], 200);
}

if ($courseId < 1) {
    $conn->close();
    send_json_response(['success' => false, 'error' => 'Invalid or missing course_id'], 400);
}

$row = course_home_fetch_course_row($conn, $userId, $courseId);
if (!$row) {
    $conn->close();
    send_json_response(['success' => false, 'error' => 'Not found'], 404);
}

$courseJson = course_home_build_course_json($conn, $userId, $row);
$code = $row['code'];

if ($part === 'course') {
    $conn->close();
    send_json_response(['success' => true, 'course' => $courseJson], 200);
}

$deadlinesJson = course_home_fetch_deadlines_json($conn, $userId, $code, $user);

if ($part === 'deadlines') {
    $conn->close();
    send_json_response(['success' => true, 'deadlines' => $deadlinesJson], 200);
}

$conn->close();
send_json_response([
    'success' => true,
    'course' => $courseJson,
    'deadlines' => $deadlinesJson,
], 200);

// -------------------------------------------------------------------------
// Helpers
// -------------------------------------------------------------------------

/**
 * Human-readable next deadline line (replaces missing deadline_helpers::humanize_next_datetime).
 */
function course_home_humanize_next_datetime(DateTime $dt, DateTime $now)
{
    return $dt->format('D, M j') . ' · ' . $dt->format('g:i A');
}

/**
 * Same shape as deadlines.php deadline_payload_from_row (stress_weight uses heavy/light/moderate strings).
 *
 * @param array $row
 * @param bool $has_event_kind
 * @return array
 */
function course_home_deadline_payload_from_row(array $row, $has_event_kind)
{
    $dt = new DateTime($row['due_date']);
    $date_formatted = $dt->format('M j') . ' · ' . $dt->format('g:i A');
    $date_short = $dt->format('M j');
    $due_ts = strtotime($row['due_date']);
    $now = time();
    if ($due_ts >= $now) {
        $status = 'upcoming';
    } else {
        $days_past = (int) floor(($now - $due_ts) / 86400);
        $status = ($days_past <= 14) ? 'overdue' : 'completed';
    }

    $color = $row['color'];
    $stress = 'moderate';
    if ($color === 'red') {
        $stress = 'heavy';
    } elseif ($color === 'green') {
        $stress = 'light';
    } elseif ($color === 'yellow') {
        $stress = 'moderate';
    }

    $event_kind = 'assignment';
    if ($has_event_kind && isset($row['event_kind']) && $row['event_kind'] === 'exam') {
        $event_kind = 'exam';
    } elseif (!$has_event_kind) {
        $t = strtolower($row['title']);
        if (strpos($t, 'exam') !== false || strpos($t, 'midterm') !== false || strpos($t, 'final exam') !== false) {
            $event_kind = 'exam';
        }
    }

    return [
        'id' => (int) $row['id'],
        'title' => $row['title'],
        'course' => $row['course_code'],
        'date' => $date_formatted,
        'date_short' => $date_short,
        'due_date_iso' => $dt->format('c'),
        'color' => strtolower((string) $color),
        'status' => $status,
        'stress_weight' => $stress,
        'event_kind' => $event_kind,
    ];
}

function course_home_deadlines_user_is_instructor(array $user)
{
    $role = isset($user['role']) ? (string) $user['role'] : '';
    if ($role === 'instructor') {
        return true;
    }
    $email = strtolower((string) ($user['email'] ?? ''));
    $fallback = ['testinstructor@example.com', 'instructor@example.com', 'emptyinstructor@example.com'];
    return in_array($email, $fallback, true);
}

/**
 * Some DBs have no deadlines.completed column; avoid SQL that references it.
 */
function course_home_deadlines_has_completed_column(mysqli $conn)
{
    static $cache = null;
    if ($cache !== null) {
        return $cache;
    }
    $r = $conn->query("SHOW COLUMNS FROM deadlines LIKE 'completed'");
    $cache = $r && $r->num_rows > 0;
    return $cache;
}

/**
 * Columns to load if present (Aptitude DBs may lag migrations; missing columns must not 404 the route).
 *
 * @return string comma-separated list for SELECT
 */
function course_home_course_select_list(mysqli $conn)
{
    static $cache = null;
    if ($cache !== null) {
        return $cache;
    }
    $have = [];
    $r = $conn->query('SHOW COLUMNS FROM courses');
    while ($r && ($row = $r->fetch_assoc())) {
        $have[$row['Field']] = true;
    }
    $candidates = [
        'id', 'user_id', 'code', 'title', 'progress',
        'instructor_name', 'credits', 'term_label',
        'schedule_days', 'schedule_start', 'syllabus_path',
    ];
    $parts = [];
    foreach ($candidates as $c) {
        if (!empty($have[$c])) {
            $parts[] = $c;
        }
    }
    $cache = count($parts) > 0 ? implode(', ', $parts) : 'id, user_id, code, title, progress';
    return $cache;
}

/**
 * @return array|null course row
 */
function course_home_fetch_course_row(mysqli $conn, $userId, $courseId)
{
    $select = course_home_course_select_list($conn);
    $sql = "SELECT $select FROM courses WHERE id = ? AND user_id = ? LIMIT 1";
    $stmt = $conn->prepare($sql);
    if (!$stmt) {
        return null;
    }
    $stmt->bind_param('ii', $courseId, $userId);
    $stmt->execute();
    $res = $stmt->get_result();
    $row = $res ? $res->fetch_assoc() : null;
    $stmt->close();
    return $row;
}

/**
 * @return array course object for JSON
 */
function course_home_build_course_json(mysqli $conn, $userId, array $row)
{
    $cntStmt = $conn->prepare('SELECT COUNT(*) AS c FROM courses WHERE user_id = ?');
    $cntStmt->bind_param('i', $userId);
    $cntStmt->execute();
    $cntRes = $cntStmt->get_result();
    $enrolledCount = 0;
    if ($cntRes) {
        $fa = $cntRes->fetch_assoc();
        $enrolledCount = (int) ($fa['c'] ?? 0);
    }
    $cntStmt->close();

    $code = $row['code'];
    if (course_home_deadlines_has_completed_column($conn)) {
        $ndSql = 'SELECT due_date FROM deadlines WHERE user_id = ? AND course_code = ? AND completed = 0 ORDER BY due_date ASC LIMIT 1';
    } else {
        $ndSql = 'SELECT due_date FROM deadlines WHERE user_id = ? AND course_code = ? ORDER BY due_date ASC LIMIT 1';
    }
    $ndStmt = $conn->prepare($ndSql);
    $ndRow = null;
    if ($ndStmt) {
        $ndStmt->bind_param('is', $userId, $code);
        $ndStmt->execute();
        $ndRes = $ndStmt->get_result();
        if ($ndRes) {
            $ndRow = $ndRes->fetch_assoc();
        }
        $ndStmt->close();
    }

    if ($ndRow && !empty($ndRow['due_date'])) {
        $dt = new DateTime($ndRow['due_date']);
        $now = new DateTime('now');
        $nextStr = course_home_humanize_next_datetime($dt, $now);
    } elseif (!empty($row['schedule_days'])) {
        $start = '';
        if (!empty($row['schedule_start'])) {
            $t = DateTime::createFromFormat('H:i:s', $row['schedule_start'])
                ?: DateTime::createFromFormat('H:i', $row['schedule_start']);
            if ($t) {
                $start = $t->format('g:i A');
            }
        }
        $nextStr = 'Schedule: ' . $row['schedule_days'] . ($start !== '' ? ' · ' . $start : '');
    } else {
        $nextStr = 'No upcoming events';
    }

    $course = [
        'id' => (int) $row['id'],
        'code' => $row['code'],
        'title' => $row['title'],
        'next' => $nextStr,
        'progress' => isset($row['progress']) ? (int) $row['progress'] : 0,
        'enrolled_course_count' => $enrolledCount,
        'instructor_name' => isset($row['instructor_name']) && $row['instructor_name'] !== ''
            ? $row['instructor_name']
            : null,
        'syllabus_url' => isset($row['syllabus_path']) && $row['syllabus_path'] !== ''
            ? $row['syllabus_path']
            : null,
    ];

    if (array_key_exists('credits', $row) && $row['credits'] !== null) {
        $course['credits'] = (int) $row['credits'];
    }
    if (!empty($row['term_label'])) {
        $course['term_label'] = $row['term_label'];
    }

    return $course;
}

/**
 * @param string|null $courseCode filter by course code, or null for all courses
 * @param array $user auth user (for instructor vs student queries)
 * @return array list of deadline objects
 */
function course_home_fetch_deadlines_json(mysqli $conn, $userId, $courseCode, array $user)
{
    $has_event_kind = false;
    $ek = $conn->query("SHOW COLUMNS FROM deadlines LIKE 'event_kind'");
    if ($ek && $ek->num_rows > 0) {
        $has_event_kind = true;
    }

    $is_instructor = course_home_deadlines_user_is_instructor($user);

    $select_d = $has_event_kind
        ? 'd.id, d.title, d.course_code, d.due_date, d.color, d.event_kind'
        : 'd.id, d.title, d.course_code, d.due_date, d.color';

    if ($courseCode !== null) {
        if ($is_instructor) {
            $sql = "SELECT $select_d FROM deadlines d
                    INNER JOIN courses c ON c.code = d.course_code AND c.user_id = ?
                    WHERE c.code = ?
                    ORDER BY d.due_date ASC";
            $stmt = $conn->prepare($sql);
            if (!$stmt) {
                return [];
            }
            $stmt->bind_param('is', $userId, $courseCode);
        } else {
            $select_cols = $has_event_kind
                ? 'id, title, course_code, due_date, color, event_kind'
                : 'id, title, course_code, due_date, color';
            $sql = "SELECT $select_cols FROM deadlines WHERE user_id = ? AND course_code = ? ORDER BY due_date ASC";
            $stmt = $conn->prepare($sql);
            if (!$stmt) {
                return [];
            }
            $stmt->bind_param('is', $userId, $courseCode);
        }
    } else {
        if ($is_instructor) {
            $sql = "SELECT $select_d FROM deadlines d
                    INNER JOIN courses c ON c.code = d.course_code AND c.user_id = ?
                    ORDER BY d.due_date ASC";
            $stmt = $conn->prepare($sql);
            if (!$stmt) {
                return [];
            }
            $stmt->bind_param('i', $userId);
        } else {
            $select_cols = $has_event_kind
                ? 'id, title, course_code, due_date, color, event_kind'
                : 'id, title, course_code, due_date, color';
            $sql = "SELECT $select_cols FROM deadlines WHERE user_id = ? ORDER BY due_date ASC";
            $stmt = $conn->prepare($sql);
            if (!$stmt) {
                return [];
            }
            $stmt->bind_param('i', $userId);
        }
    }

    if (!$stmt->execute()) {
        $stmt->close();
        return [];
    }

    $result = $stmt->get_result();
    if (!$result) {
        $stmt->close();
        return [];
    }
    $rows = [];
    while ($row = $result->fetch_assoc()) {
        $rows[] = $row;
    }
    $stmt->close();

    if ($is_instructor && count($rows) > 0) {
        $seen = [];
        $deduped = [];
        foreach ($rows as $row) {
            $key = $row['course_code'] . "\0" . $row['title'] . "\0" . $row['due_date'];
            if (isset($seen[$key])) {
                continue;
            }
            $seen[$key] = true;
            $deduped[] = $row;
        }
        $rows = $deduped;
    }

    $out = [];
    foreach ($rows as $row) {
        $out[] = course_home_deadline_payload_from_row($row, $has_event_kind);
    }

    return $out;
}

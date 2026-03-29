<?php
/**
 * Student course home — single backend entry for course header + deadlines.
 *
 * GET course_home.php?course_id=<int>              → { success, course, deadlines } (full page)
 * GET course_home.php?course_id=<int>&part=course   → { success, course } only
 * GET course_home.php?course_id=<int>&part=deadlines → { success, deadlines } for that course
 * GET course_home.php?part=deadlines               → { success, deadlines } for all user's courses
 *
 * Auth: auth_token cookie (credentials: include from frontend).
 */
require_once __DIR__ . '/../includes/db_connect.php';
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/deadline_helpers.php';
require_once __DIR__ . '/../includes/cors.php';

header('Content-Type: application/json; charset=utf-8');
api_cors_headers();

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    api_json_exit(405, ['success' => false, 'error' => 'Method not allowed']);
}

$conn = api_db_connect();
$userId = require_auth_user_id($conn);

$part = isset($_GET['part']) ? strtolower(trim((string) $_GET['part'])) : '';
if ($part !== '' && !in_array($part, ['course', 'deadlines', 'full'], true)) {
    api_json_exit(400, ['success' => false, 'error' => 'Invalid part (use course, deadlines, full, or omit)']);
}

$rawCourseId = isset($_GET['course_id']) ? $_GET['course_id'] : null;
$hasCourseId = $rawCourseId !== null && $rawCourseId !== '' && ctype_digit((string) $rawCourseId);
$courseId = $hasCourseId ? (int) $rawCourseId : 0;

// Legacy: all deadlines for user (like old deadlines.php with no course_id)
if (!$hasCourseId) {
    if ($part === 'course' || $part === 'full') {
        api_json_exit(400, ['success' => false, 'error' => 'Invalid or missing course_id']);
    }
    $deadlines = course_home_fetch_deadlines_json($conn, $userId, null);
    echo json_encode(['success' => true, 'deadlines' => $deadlines]);
    $conn->close();
    exit;
}

if ($courseId < 1) {
    api_json_exit(400, ['success' => false, 'error' => 'Invalid or missing course_id']);
}

$row = course_home_fetch_course_row($conn, $userId, $courseId);
if (!$row) {
    api_json_exit(404, ['success' => false, 'error' => 'Not found']);
}

$courseJson = course_home_build_course_json($conn, $userId, $row);
$code = $row['code'];

if ($part === 'course') {
    echo json_encode(['success' => true, 'course' => $courseJson]);
    $conn->close();
    exit;
}

$deadlinesJson = course_home_fetch_deadlines_json($conn, $userId, $code);

if ($part === 'deadlines') {
    echo json_encode(['success' => true, 'deadlines' => $deadlinesJson]);
    $conn->close();
    exit;
}

// Default / full: both course + deadlines for this course
echo json_encode([
    'success' => true,
    'course' => $courseJson,
    'deadlines' => $deadlinesJson,
]);
$conn->close();

// -------------------------------------------------------------------------
// Helpers
// -------------------------------------------------------------------------

/**
 * Updated to include syllabus_path
 * @return array|null course row
 */
function course_home_fetch_course_row(mysqli $conn, $userId, $courseId)
{
    $stmt = $conn->prepare(
        'SELECT id, user_id, code, title, instructor_name, credits, term_label, schedule_days, schedule_start, progress, syllabus_path
         FROM courses WHERE id = ? AND user_id = ? LIMIT 1'
    );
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
 * Updated to include syllabus_url
 * @return array course object for JSON
 */
function course_home_build_course_json(mysqli $conn, $userId, array $row)
{
    $cntStmt = $conn->prepare('SELECT COUNT(*) AS c FROM courses WHERE user_id = ?');
    $cntStmt->bind_param('i', $userId);
    $cntStmt->execute();
    $cntRes = $cntStmt->get_result()->fetch_assoc();
    $enrolledCount = (int) ($cntRes['c'] ?? 0);
    $cntStmt->close();

    $code = $row['code'];
    $ndStmt = $conn->prepare(
        'SELECT due_date FROM deadlines WHERE user_id = ? AND course_code = ? AND completed = 0 ORDER BY due_date ASC LIMIT 1'
    );
    $ndStmt->bind_param('is', $userId, $code);
    $ndStmt->execute();
    $ndRow = $ndStmt->get_result()->fetch_assoc();
    $ndStmt->close();

    if ($ndRow && !empty($ndRow['due_date'])) {
        $dt = new DateTime($ndRow['due_date']);
        $now = new DateTime('now');
        $nextStr = humanize_next_datetime($dt, $now);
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
        // Added for download functionality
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
 * @return array list of deadline objects
 */
function course_home_fetch_deadlines_json(mysqli $conn, $userId, $courseCode)
{
    if ($courseCode !== null) {
        $stmt = $conn->prepare(
            'SELECT id, title, course_code, due_date, color, event_kind, completed
             FROM deadlines WHERE user_id = ? AND course_code = ? ORDER BY due_date ASC'
        );
        $stmt->bind_param('is', $userId, $courseCode);
    } else {
        $stmt = $conn->prepare(
            'SELECT id, title, course_code, due_date, color, event_kind, completed
             FROM deadlines WHERE user_id = ? ORDER BY due_date ASC'
        );
        $stmt->bind_param('i', $userId);
    }

    if (!$stmt || !$stmt->execute()) {
        return [];
    }

    $result = $stmt->get_result();
    $now = new DateTime('now');
    $nowTs = $now->getTimestamp();
    $out = [];

    while ($row = $result->fetch_assoc()) {
        $dt = new DateTime($row['due_date']);
        $dueTs = $dt->getTimestamp();
        $status = deadline_status_from_row($row['completed'], $dueTs, $nowTs);
        $eventKind = deadline_event_kind($row);
        $color = strtolower((string) $row['color']);
        if (!in_array($color, ['red', 'yellow', 'green'], true)) {
            $color = 'yellow';
        }

        $out[] = [
            'id' => (int) $row['id'],
            'title' => $row['title'],
            'course' => $row['course_code'],
            'date' => format_deadline_display($dt, $now),
            'date_short' => format_deadline_short($dt),
            'due_date_iso' => $dt->format('c'),
            'color' => $color,
            'status' => $status,
            'stress_weight' => stress_weight_from_color($color),
            'event_kind' => $eventKind,
        ];
    }

    $stmt->close();
    return $out;
}

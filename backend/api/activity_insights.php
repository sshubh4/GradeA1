<?php
/**
 * Rule-based insights from activity logs + upcoming deadlines (student only).
 * GET ?week_start=YYYY-MM-DD (Monday of week; optional, defaults to current week Monday)
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/student_tracking_helper.php';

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

$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Unauthorized'], 401);
}

if (tracking_user_is_instructor_like($user)) {
    send_json_response(['success' => false, 'message' => 'Not available for instructor accounts'], 403);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

$has_activity = tracking_table_exists($conn, 'student_activity_logs');
$has_deadlines = tracking_table_exists($conn, 'deadlines');

$user_id = (int) $user['id'];

$week_raw = isset($_GET['week_start']) ? trim((string) $_GET['week_start']) : '';
if ($week_raw === '') {
    $now = new DateTime('now');
    $dow = (int) $now->format('N');
    $monday = clone $now;
    $monday->modify('-' . ($dow - 1) . ' days');
    $monday->setTime(0, 0, 0);
    $week_start = $monday->format('Y-m-d');
} else {
    $dt = DateTime::createFromFormat('Y-m-d', $week_raw);
    if ($dt === false || $dt->format('Y-m-d') !== $week_raw) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid week_start'], 400);
    }
    $week_start = $week_raw;
}

$ws = new DateTime($week_start);
$sunday = clone $ws;
$sunday->modify('+6 days');
$week_end = $sunday->format('Y-m-d');

$minutes_by_course = [];
$total_minutes_week = 0;
$last_log_date = null;

if ($has_activity) {
    $stmt = $conn->prepare(
        'SELECT course_code, SUM(duration_minutes) AS mins
         FROM student_activity_logs
         WHERE user_id = ? AND occurred_date >= ? AND occurred_date <= ?
         GROUP BY course_code'
    );
    if ($stmt) {
        $stmt->bind_param('iss', $user_id, $week_start, $week_end);
        $stmt->execute();
        $res = $stmt->get_result();
        while ($row = $res->fetch_assoc()) {
            $code = $row['course_code'];
            if ($code === null || $code === '') {
                $code = '(general)';
            }
            $m = (int) ($row['mins'] ?? 0);
            $minutes_by_course[$code] = $m;
            $total_minutes_week += $m;
        }
        $stmt->close();
    }

    $stmt = $conn->prepare(
        'SELECT MAX(occurred_date) AS d FROM student_activity_logs WHERE user_id = ?'
    );
    if ($stmt) {
        $stmt->bind_param('i', $user_id);
        $stmt->execute();
        $row = $stmt->get_result()->fetch_assoc();
        $last_log_date = $row['d'] ?? null;
        $stmt->close();
    }
}

$upcoming_7d = 0;
$upcoming_14d = 0;
$due_72h = 0;

if ($has_deadlines) {
    $stmt = $conn->prepare(
        'SELECT COUNT(*) AS c FROM deadlines WHERE user_id = ? AND due_date >= NOW() AND due_date < DATE_ADD(NOW(), INTERVAL 7 DAY)'
    );
    if ($stmt) {
        $stmt->bind_param('i', $user_id);
        $stmt->execute();
        $upcoming_7d = (int) ($stmt->get_result()->fetch_assoc()['c'] ?? 0);
        $stmt->close();
    }
    $stmt = $conn->prepare(
        'SELECT COUNT(*) AS c FROM deadlines WHERE user_id = ? AND due_date >= NOW() AND due_date < DATE_ADD(NOW(), INTERVAL 14 DAY)'
    );
    if ($stmt) {
        $stmt->bind_param('i', $user_id);
        $stmt->execute();
        $upcoming_14d = (int) ($stmt->get_result()->fetch_assoc()['c'] ?? 0);
        $stmt->close();
    }
    $stmt = $conn->prepare(
        'SELECT COUNT(*) AS c FROM deadlines WHERE user_id = ? AND due_date >= NOW() AND due_date < DATE_ADD(NOW(), INTERVAL 72 HOUR)'
    );
    if ($stmt) {
        $stmt->bind_param('i', $user_id);
        $stmt->execute();
        $due_72h = (int) ($stmt->get_result()->fetch_assoc()['c'] ?? 0);
        $stmt->close();
    }
}

$conn->close();

$insights = [];
$h = round($total_minutes_week / 60, 1);

if ($total_minutes_week > 0) {
    arsort($minutes_by_course);
    $top = array_key_first($minutes_by_course);
    $top_h = round(($minutes_by_course[$top] ?? 0) / 60, 1);
    $insights[] = "You logged about {$h} h this week" . ($top && $top !== '(general)'
        ? ", most on {$top} (~{$top_h} h)."
        : '.');
} else {
    $insights[] = 'No activity logged yet this week — add blocks on your calendar to track study time.';
}

if ($upcoming_7d > 0) {
    $insights[] = "{$upcoming_7d} deadline(s) due in the next 7 days.";
}
if ($due_72h >= 3) {
    $insights[] = 'Overload risk: several items due in the next 72 hours — prioritize and break work into smaller blocks.';
} elseif ($due_72h > 0 && $total_minutes_week < 60) {
    $insights[] = 'Upcoming deadlines soon — consider logging short focus blocks to stay on track.';
}

if ($last_log_date !== null && $has_deadlines && $upcoming_7d > 0) {
    $last = new DateTime($last_log_date);
    $today = new DateTime('today');
    $gap = (int) $today->diff($last)->format('%a');
    if ($last < $today && $gap >= 3) {
        $insights[] = "No activity logged in a few days — your next deadlines may need attention.";
    }
}

send_json_response([
    'success' => true,
    'week_start' => $week_start,
    'week_end' => $week_end,
    'minutes_by_course' => $minutes_by_course,
    'total_minutes_week' => $total_minutes_week,
    'upcoming_7d' => $upcoming_7d,
    'upcoming_14d' => $upcoming_14d,
    'due_72h' => $due_72h,
    'last_log_date' => $last_log_date,
    'insights' => $insights,
], 200);

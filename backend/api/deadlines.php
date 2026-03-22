<?php
/**
 * Deadlines API Endpoint
 * Returns deadlines for the authenticated user.
 * Optional: ?course_id=N — only deadlines for that course (must belong to user).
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

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

$user_id = (int) $user['id'];

$course_code_filter = null;
$course_id_param = isset($_GET['course_id']) ? (int) $_GET['course_id'] : 0;
if ($course_id_param > 0) {
    $cstmt = $conn->prepare('SELECT code FROM courses WHERE id = ? AND user_id = ? LIMIT 1');
    if ($cstmt === false) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $cstmt->bind_param('ii', $course_id_param, $user_id);
    $cstmt->execute();
    $crow = $cstmt->get_result()->fetch_assoc();
    $cstmt->close();
    if ($crow === null) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Course not found'], 404);
    }
    $course_code_filter = $crow['code'];
}

$has_event_kind = false;
$ek = $conn->query("SHOW COLUMNS FROM deadlines LIKE 'event_kind'");
if ($ek && $ek->num_rows > 0) {
    $has_event_kind = true;
}

$select_cols = $has_event_kind
    ? 'id, title, course_code, due_date, color, event_kind'
    : 'id, title, course_code, due_date, color';

if ($course_code_filter !== null) {
    $sql = "SELECT $select_cols FROM deadlines WHERE user_id = ? AND course_code = ? ORDER BY due_date ASC";
    $stmt = $conn->prepare($sql);
    if ($stmt === false) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $stmt->bind_param('is', $user_id, $course_code_filter);
} else {
    $sql = "SELECT $select_cols FROM deadlines WHERE user_id = ? ORDER BY due_date ASC";
    $stmt = $conn->prepare($sql);
    if ($stmt === false) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $stmt->bind_param('i', $user_id);
}

$stmt->execute();
$result = $stmt->get_result();

/**
 * @param array $row
 * @param bool $has_event_kind
 * @return array
 */
function deadline_payload_from_row($row, $has_event_kind) {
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
        'color' => $color,
        'status' => $status,
        'stress_weight' => $stress,
        'event_kind' => $event_kind,
    ];
}

$deadlines = [];
while ($row = $result->fetch_assoc()) {
    $deadlines[] = deadline_payload_from_row($row, $has_event_kind);
}

$stmt->close();
$conn->close();

send_json_response(['success' => true, 'deadlines' => $deadlines], 200);

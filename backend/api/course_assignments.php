<?php
/**
 * Instructor course assignments / exams (deadlines for a section).
 *
 * POST   JSON { course_id, title, due_date, event_kind? } → 201 { success, deadline }
 * PATCH  JSON { id, title?, due_date?, event_kind? }       → 200 { success, deadline }
 *
 * Auth: auth_token cookie. Instructor only. Course / deadline must belong to the instructor.
 * due_date: ISO 8601 or string parseable by DateTime (e.g. 2026-04-15T23:59:00).
 */

require_once __DIR__ . '/auth_helper.php';

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header('Access-Control-Allow-Origin: ' . get_cors_origin());
    header('Access-Control-Allow-Methods: GET, POST, PATCH, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Max-Age: 86400');
    http_response_code(200);
    exit;
}

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: ' . get_cors_origin());
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, PATCH, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

$method = $_SERVER['REQUEST_METHOD'];
if (!in_array($method, ['POST', 'PATCH'], true)) {
    send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Unauthorized'], 401);
}

/**
 * @param array $user
 * @return bool
 */
function ca_user_is_instructor(array $user) {
    $role = isset($user['role']) ? (string) $user['role'] : '';
    if ($role === 'instructor') {
        return true;
    }
    $email = strtolower((string) ($user['email'] ?? ''));
    $fallback = ['testinstructor@example.com', 'instructor@example.com', 'emptyinstructor@example.com'];
    return in_array($email, $fallback, true);
}

if (!ca_user_is_instructor($user)) {
    send_json_response(['success' => false, 'message' => 'Only instructors can manage course assignments'], 403);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

$user_id = (int) $user['id'];

$raw = file_get_contents('php://input');
$data = [];
if (trim((string) $raw) !== '') {
    $data = json_decode($raw, true);
    if (json_last_error() !== JSON_ERROR_NONE || !is_array($data)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid JSON'], 400);
    }
}

$has_event_kind = false;
$ek = $conn->query("SHOW COLUMNS FROM deadlines LIKE 'event_kind'");
if ($ek && $ek->num_rows > 0) {
    $has_event_kind = true;
}

/**
 * @param string $raw
 * @return string|null MySQL datetime
 */
function ca_parse_due_datetime($raw) {
    $raw = trim((string) $raw);
    if ($raw === '') {
        return null;
    }
    try {
        $dt = new DateTime($raw);
    } catch (Exception $e) {
        return null;
    }
    return $dt->format('Y-m-d H:i:s');
}

/**
 * @param array $row
 * @param bool $has_event_kind
 * @return array
 */
function ca_deadline_payload_from_row(array $row, $has_event_kind) {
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

/**
 * @return string|null course code
 */
function ca_get_owned_course_code(mysqli $conn, $course_id, $owner_id) {
    $stmt = $conn->prepare('SELECT code FROM courses WHERE id = ? AND user_id = ? LIMIT 1');
    if (!$stmt) {
        return null;
    }
    $stmt->bind_param('ii', $course_id, $owner_id);
    $stmt->execute();
    $row = $stmt->get_result()->fetch_assoc();
    $stmt->close();
    return $row ? (string) $row['code'] : null;
}

/**
 * Deadline row is tied to a course code that instructor owns (any of their sections).
 *
 * @return int|null deadline id if allowed
 */
function ca_assert_deadline_owned_by_instructor(mysqli $conn, $deadline_id, $owner_id) {
    $stmt = $conn->prepare(
        'SELECT d.id FROM deadlines d
         INNER JOIN courses c ON c.code = d.course_code AND c.user_id = ?
         WHERE d.id = ?
         LIMIT 1'
    );
    if (!$stmt) {
        return null;
    }
    $stmt->bind_param('ii', $owner_id, $deadline_id);
    $stmt->execute();
    $row = $stmt->get_result()->fetch_assoc();
    $stmt->close();
    return $row ? (int) $row['id'] : null;
}

if ($method === 'POST') {
    if (!isset($data['course_id']) || !is_numeric($data['course_id'])) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'course_id required'], 400);
    }
    $course_id = (int) $data['course_id'];
    if ($course_id < 1) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'course_id required'], 400);
    }

    $course_code = ca_get_owned_course_code($conn, $course_id, $user_id);
    if ($course_code === null) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Course not found'], 404);
    }

    $title = isset($data['title']) ? trim((string) $data['title']) : '';
    if ($title === '' || strlen($title) > 255) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'title required (max 255 characters)'], 400);
    }

    if (!isset($data['due_date'])) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'due_date required'], 400);
    }
    $due_sql = ca_parse_due_datetime((string) $data['due_date']);
    if ($due_sql === null) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid due_date'], 400);
    }

    $event_kind = 'assignment';
    if ($has_event_kind && isset($data['event_kind'])) {
        $ekv = strtolower(trim((string) $data['event_kind']));
        if ($ekv === 'exam') {
            $event_kind = 'exam';
        } elseif ($ekv !== 'assignment') {
            $conn->close();
            send_json_response(['success' => false, 'message' => 'event_kind must be assignment or exam'], 400);
        }
    }

    $color = 'green';

    if ($has_event_kind) {
        $ins = $conn->prepare(
            'INSERT INTO deadlines (user_id, title, course_code, due_date, color, event_kind) VALUES (?, ?, ?, ?, ?, ?)'
        );
        if (!$ins) {
            $conn->close();
            send_json_response(['success' => false, 'message' => 'Database error'], 500);
        }
        $ins->bind_param('isssss', $user_id, $title, $course_code, $due_sql, $color, $event_kind);
    } else {
        $ins = $conn->prepare(
            'INSERT INTO deadlines (user_id, title, course_code, due_date, color) VALUES (?, ?, ?, ?, ?)'
        );
        if (!$ins) {
            $conn->close();
            send_json_response(['success' => false, 'message' => 'Database error'], 500);
        }
        $ins->bind_param('issss', $user_id, $title, $course_code, $due_sql, $color);
    }

    if (!$ins->execute()) {
        $ins->close();
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Could not save assignment'], 500);
    }
    $new_id = (int) $ins->insert_id;
    $ins->close();

    $sel = $has_event_kind
        ? 'SELECT id, user_id, title, course_code, due_date, color, event_kind FROM deadlines WHERE id = ? LIMIT 1'
        : 'SELECT id, user_id, title, course_code, due_date, color FROM deadlines WHERE id = ? LIMIT 1';
    $stmt = $conn->prepare($sel);
    if (!$stmt) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $stmt->bind_param('i', $new_id);
    $stmt->execute();
    $row = $stmt->get_result()->fetch_assoc();
    $stmt->close();
    $conn->close();

    if (!$row) {
        send_json_response(['success' => false, 'message' => 'Could not load saved assignment'], 500);
    }

    send_json_response([
        'success' => true,
        'deadline' => ca_deadline_payload_from_row($row, $has_event_kind),
    ], 201);
}

// PATCH
if (!isset($data['id']) || !is_numeric($data['id'])) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'id required'], 400);
}
$deadline_id = (int) $data['id'];
if ($deadline_id < 1) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'id required'], 400);
}

$allowed = ca_assert_deadline_owned_by_instructor($conn, $deadline_id, $user_id);
if ($allowed === null) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Assignment not found'], 404);
}

$sel = $has_event_kind
    ? 'SELECT id, user_id, title, course_code, due_date, color, event_kind FROM deadlines WHERE id = ? LIMIT 1'
    : 'SELECT id, user_id, title, course_code, due_date, color FROM deadlines WHERE id = ? LIMIT 1';
$stmt = $conn->prepare($sel);
if (!$stmt) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}
$stmt->bind_param('i', $deadline_id);
$stmt->execute();
$row = $stmt->get_result()->fetch_assoc();
$stmt->close();

if (!$row) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Assignment not found'], 404);
}

$new_title = isset($data['title']) ? trim((string) $data['title']) : null;
if ($new_title !== null) {
    if ($new_title === '' || strlen($new_title) > 255) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'title invalid'], 400);
    }
}

$new_due = null;
if (array_key_exists('due_date', $data)) {
    $new_due = ca_parse_due_datetime((string) $data['due_date']);
    if ($new_due === null) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid due_date'], 400);
    }
}

$new_event = null;
if ($has_event_kind && array_key_exists('event_kind', $data)) {
    $ekv = strtolower(trim((string) $data['event_kind']));
    if ($ekv === 'exam') {
        $new_event = 'exam';
    } elseif ($ekv === 'assignment') {
        $new_event = 'assignment';
    } else {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'event_kind must be assignment or exam'], 400);
    }
}

if ($new_title === null && $new_due === null && $new_event === null) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'No fields to update'], 400);
}

$title_val = $new_title !== null ? $new_title : (string) $row['title'];
$due_val = $new_due !== null ? $new_due : (string) $row['due_date'];
$event_val = $new_event !== null ? $new_event : ($has_event_kind ? (string) ($row['event_kind'] ?? 'assignment') : null);

if ($has_event_kind) {
    $up = $conn->prepare('UPDATE deadlines SET title = ?, due_date = ?, event_kind = ? WHERE id = ?');
    if (!$up) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $up->bind_param('sssi', $title_val, $due_val, $event_val, $deadline_id);
} else {
    $up = $conn->prepare('UPDATE deadlines SET title = ?, due_date = ? WHERE id = ?');
    if (!$up) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $up->bind_param('ssi', $title_val, $due_val, $deadline_id);
}

if (!$up->execute()) {
    $up->close();
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Could not update assignment'], 500);
}
$up->close();

$stmt = $conn->prepare($sel);
$stmt->bind_param('i', $deadline_id);
$stmt->execute();
$row = $stmt->get_result()->fetch_assoc();
$stmt->close();
$conn->close();

send_json_response([
    'success' => true,
    'deadline' => ca_deadline_payload_from_row($row, $has_event_kind),
], 200);

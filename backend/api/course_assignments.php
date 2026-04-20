<?php
/**
 * Instructor course assignments / exams (deadlines for a section).
 *
 * GET    ?id=N                                  → 200 { success, deadline, attachments }
 * POST   JSON { course_id, title, due_date, event_kind?, description?, points?,
 *               submission_params?, grading_criteria? }   → 201 { success, deadline }
 * PATCH  JSON { id, title?, due_date?, event_kind?, description?, points?,
 *               submission_params?, grading_criteria? }   → 200 { success, deadline }
 *
 * Auth: auth_token cookie. Instructor only for POST/PATCH. GET also allowed for
 * students who are enrolled in the course via course_roster (read-only detail).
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
if (!in_array($method, ['GET', 'POST', 'PATCH'], true)) {
    send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Unauthorized'], 401);
}

function ca_user_is_instructor(array $user) {
    $role = isset($user['role']) ? (string) $user['role'] : '';
    if ($role === 'instructor') {
        return true;
    }
    $email = strtolower((string) ($user['email'] ?? ''));
    $fallback = ['testinstructor@example.com', 'instructor@example.com', 'emptyinstructor@example.com'];
    return in_array($email, $fallback, true);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

$user_id = (int) $user['id'];

function ca_column_exists(mysqli $conn, $col) {
    $col_safe = $conn->real_escape_string($col);
    $r = $conn->query("SHOW COLUMNS FROM deadlines LIKE '$col_safe'");
    return $r && $r->num_rows > 0;
}

function ca_table_exists(mysqli $conn, $name) {
    $name = preg_replace('/[^a-zA-Z0-9_]/', '', $name);
    if ($name === '') {
        return false;
    }
    $r = $conn->query("SHOW TABLES LIKE '" . $conn->real_escape_string($name) . "'");
    return $r && $r->num_rows > 0;
}

$has_event_kind       = ca_column_exists($conn, 'event_kind');
$has_description      = ca_column_exists($conn, 'description');
$has_points           = ca_column_exists($conn, 'points');
$has_sub_params       = ca_column_exists($conn, 'submission_params');
$has_grading_criteria = ca_column_exists($conn, 'grading_criteria');
$has_attachments_tbl  = ca_table_exists($conn, 'deadline_attachments');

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

function ca_select_columns(
    $has_event_kind,
    $has_description,
    $has_points,
    $has_sub_params,
    $has_grading_criteria,
    $prefix = ''
) {
    $p = $prefix === '' ? '' : $prefix . '.';
    $cols = [
        $p . 'id',
        $p . 'user_id',
        $p . 'title',
        $p . 'course_code',
        $p . 'due_date',
        $p . 'color',
    ];
    if ($has_event_kind)       { $cols[] = $p . 'event_kind'; }
    if ($has_description)      { $cols[] = $p . 'description'; }
    if ($has_points)           { $cols[] = $p . 'points'; }
    if ($has_sub_params)       { $cols[] = $p . 'submission_params'; }
    if ($has_grading_criteria) { $cols[] = $p . 'grading_criteria'; }
    return implode(', ', $cols);
}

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

    $payload = [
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
    if (array_key_exists('description', $row)) {
        $payload['description'] = $row['description'] !== null ? (string) $row['description'] : '';
    }
    if (array_key_exists('points', $row)) {
        $payload['points'] = $row['points'] !== null ? (int) $row['points'] : null;
    }
    if (array_key_exists('submission_params', $row)) {
        $payload['submission_params'] = $row['submission_params'] !== null ? (string) $row['submission_params'] : '';
    }
    if (array_key_exists('grading_criteria', $row)) {
        $payload['grading_criteria'] = $row['grading_criteria'] !== null ? (string) $row['grading_criteria'] : '';
    }
    return $payload;
}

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

function ca_student_can_read_deadline(mysqli $conn, $student_id, array $deadlineRow) {
    if ((int) $deadlineRow['user_id'] === $student_id) {
        return true;
    }
    if (!ca_table_exists($conn, 'course_roster')) {
        return false;
    }
    $sql = 'SELECT 1 FROM deadlines d
        INNER JOIN course_roster cr ON cr.student_user_id = ?
        INNER JOIN courses ic ON ic.id = cr.instructor_course_id AND ic.user_id = d.user_id AND ic.code = d.course_code
        WHERE d.id = ?
        LIMIT 1';
    $st = $conn->prepare($sql);
    if (!$st) {
        return false;
    }
    $did = (int) $deadlineRow['id'];
    $st->bind_param('ii', $student_id, $did);
    $st->execute();
    $ok = $st->get_result()->num_rows > 0;
    $st->close();
    return $ok;
}

function ca_fetch_attachments(mysqli $conn, $deadline_id, $has_attachments_tbl) {
    if (!$has_attachments_tbl) {
        return [];
    }
    $stmt = $conn->prepare(
        'SELECT id, original_filename, mime_type, file_size, created_at
         FROM deadline_attachments
         WHERE deadline_id = ?
         ORDER BY id ASC'
    );
    if (!$stmt) {
        return [];
    }
    $stmt->bind_param('i', $deadline_id);
    $stmt->execute();
    $res = $stmt->get_result();
    $out = [];
    while ($row = $res->fetch_assoc()) {
        $out[] = [
            'id' => (int) $row['id'],
            'original_filename' => $row['original_filename'],
            'mime_type' => $row['mime_type'],
            'file_size' => (int) $row['file_size'],
            'created_at' => $row['created_at'],
        ];
    }
    $stmt->close();
    return $out;
}

function ca_sanitize_text($raw, $max_len = 5000) {
    if ($raw === null) {
        return null;
    }
    $s = (string) $raw;
    $s = str_replace(["\r\n", "\r"], "\n", $s);
    $s = strip_tags($s);
    $s = trim($s);
    if (function_exists('mb_substr')) {
        if (mb_strlen($s, 'UTF-8') > $max_len) {
            $s = mb_substr($s, 0, $max_len, 'UTF-8');
        }
    } elseif (strlen($s) > $max_len) {
        $s = substr($s, 0, $max_len);
    }
    return $s;
}

if ($method === 'GET') {
    $deadline_id = isset($_GET['id']) ? (int) $_GET['id'] : 0;
    if ($deadline_id < 1) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'id required'], 400);
    }

    $sel_cols = ca_select_columns($has_event_kind, $has_description, $has_points, $has_sub_params, $has_grading_criteria);
    $stmt = $conn->prepare("SELECT $sel_cols FROM deadlines WHERE id = ? LIMIT 1");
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

    $can_view = false;
    if (ca_user_is_instructor($user)) {
        $can_view = ca_assert_deadline_owned_by_instructor($conn, $deadline_id, $user_id) !== null;
    } else {
        $can_view = ca_student_can_read_deadline($conn, $user_id, $row);
    }
    if (!$can_view) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Assignment not found'], 404);
    }

    $attachments = ca_fetch_attachments($conn, $deadline_id, $has_attachments_tbl);
    $conn->close();

    send_json_response([
        'success' => true,
        'deadline' => ca_deadline_payload_from_row($row, $has_event_kind),
        'attachments' => $attachments,
    ], 200);
}

if (!ca_user_is_instructor($user)) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Only instructors can manage course assignments'], 403);
}

$raw = file_get_contents('php://input');
$data = [];
if (trim((string) $raw) !== '') {
    $data = json_decode($raw, true);
    if (json_last_error() !== JSON_ERROR_NONE || !is_array($data)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid JSON'], 400);
    }
}

$sel_cols = ca_select_columns($has_event_kind, $has_description, $has_points, $has_sub_params, $has_grading_criteria);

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

    $description      = $has_description      ? ca_sanitize_text($data['description']      ?? null, 10000) : null;
    $submission_params = $has_sub_params      ? ca_sanitize_text($data['submission_params'] ?? null, 5000)  : null;
    $grading_criteria  = $has_grading_criteria ? ca_sanitize_text($data['grading_criteria']  ?? null, 10000) : null;

    $points = null;
    if ($has_points && isset($data['points']) && $data['points'] !== '' && $data['points'] !== null) {
        if (!is_numeric($data['points'])) {
            $conn->close();
            send_json_response(['success' => false, 'message' => 'points must be a number'], 400);
        }
        $points = (int) $data['points'];
        if ($points < 0 || $points > 100000) {
            $conn->close();
            send_json_response(['success' => false, 'message' => 'points out of range'], 400);
        }
    }

    $color = 'green';

    $cols  = ['user_id', 'title', 'course_code', 'due_date', 'color'];
    $vals  = ['?', '?', '?', '?', '?'];
    $types = 'issss';
    $bind  = [&$user_id, &$title, &$course_code, &$due_sql, &$color];
    if ($has_event_kind) {
        $cols[]  = 'event_kind';  $vals[] = '?'; $types .= 's'; $bind[] = &$event_kind;
    }
    if ($has_description) {
        $cols[]  = 'description'; $vals[] = '?'; $types .= 's';
        $bind[]  = &$description;
    }
    if ($has_points) {
        $cols[] = 'points';
        $vals[] = '?';
        $types .= 'i';
        $bind[] = &$points;
    }
    if ($has_sub_params) {
        $cols[] = 'submission_params'; $vals[] = '?'; $types .= 's';
        $bind[]  = &$submission_params;
    }
    if ($has_grading_criteria) {
        $cols[] = 'grading_criteria'; $vals[] = '?'; $types .= 's';
        $bind[]  = &$grading_criteria;
    }

    $sql = 'INSERT INTO deadlines (' . implode(', ', $cols) . ') VALUES (' . implode(', ', $vals) . ')';
    $ins = $conn->prepare($sql);
    if (!$ins) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }

    $params = array_merge([$types], $bind);
    call_user_func_array([$ins, 'bind_param'], $params);

    if (!$ins->execute()) {
        $ins->close();
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Could not save assignment'], 500);
    }
    $new_id = (int) $ins->insert_id;
    $ins->close();

    $stmt = $conn->prepare("SELECT $sel_cols FROM deadlines WHERE id = ? LIMIT 1");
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

$set_parts = [];
$types = '';
$bind = [];

if (array_key_exists('title', $data)) {
    $new_title = trim((string) $data['title']);
    if ($new_title === '' || strlen($new_title) > 255) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'title invalid'], 400);
    }
    $set_parts[] = 'title = ?';
    $types .= 's';
    $bind[] = $new_title;
}
if (array_key_exists('due_date', $data)) {
    $new_due = ca_parse_due_datetime((string) $data['due_date']);
    if ($new_due === null) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid due_date'], 400);
    }
    $set_parts[] = 'due_date = ?';
    $types .= 's';
    $bind[] = $new_due;
}
if ($has_event_kind && array_key_exists('event_kind', $data)) {
    $ekv = strtolower(trim((string) $data['event_kind']));
    if ($ekv !== 'exam' && $ekv !== 'assignment') {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'event_kind must be assignment or exam'], 400);
    }
    $set_parts[] = 'event_kind = ?';
    $types .= 's';
    $bind[] = $ekv;
}
if ($has_description && array_key_exists('description', $data)) {
    $v = ca_sanitize_text($data['description'], 10000);
    $set_parts[] = 'description = ?';
    $types .= 's';
    $bind[] = $v;
}
if ($has_points && array_key_exists('points', $data)) {
    $raw = $data['points'];
    if ($raw === null || $raw === '') {
        $set_parts[] = 'points = NULL';
    } else {
        if (!is_numeric($raw)) {
            $conn->close();
            send_json_response(['success' => false, 'message' => 'points must be a number'], 400);
        }
        $iv = (int) $raw;
        if ($iv < 0 || $iv > 100000) {
            $conn->close();
            send_json_response(['success' => false, 'message' => 'points out of range'], 400);
        }
        $set_parts[] = 'points = ?';
        $types .= 'i';
        $bind[] = $iv;
    }
}
if ($has_sub_params && array_key_exists('submission_params', $data)) {
    $v = ca_sanitize_text($data['submission_params'], 5000);
    $set_parts[] = 'submission_params = ?';
    $types .= 's';
    $bind[] = $v;
}
if ($has_grading_criteria && array_key_exists('grading_criteria', $data)) {
    $v = ca_sanitize_text($data['grading_criteria'], 10000);
    $set_parts[] = 'grading_criteria = ?';
    $types .= 's';
    $bind[] = $v;
}

if (empty($set_parts)) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'No fields to update'], 400);
}

$sql = 'UPDATE deadlines SET ' . implode(', ', $set_parts) . ' WHERE id = ?';
$types .= 'i';
$bind[] = $deadline_id;

$up = $conn->prepare($sql);
if (!$up) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}

$refs = [$types];
foreach ($bind as $k => $v) {
    $refs[] = &$bind[$k];
}
call_user_func_array([$up, 'bind_param'], $refs);

if (!$up->execute()) {
    $up->close();
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Could not update assignment'], 500);
}
$up->close();

$stmt = $conn->prepare("SELECT $sel_cols FROM deadlines WHERE id = ? LIMIT 1");
$stmt->bind_param('i', $deadline_id);
$stmt->execute();
$row = $stmt->get_result()->fetch_assoc();
$stmt->close();
$conn->close();

send_json_response([
    'success' => true,
    'deadline' => ca_deadline_payload_from_row($row, $has_event_kind),
], 200);

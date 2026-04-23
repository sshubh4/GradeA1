<?php
/**
 * Student activity / habit log (time blocks per day).
 * GET ?start=YYYY-MM-DD&end=YYYY-MM-DD
 * POST JSON create
 * PUT JSON update { id, ... }
 * DELETE ?id=
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/student_tracking_helper.php';

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header('Access-Control-Allow-Origin: ' . get_cors_origin());
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Max-Age: 86400');
    http_response_code(200);
    exit;
}

header('Access-Control-Allow-Origin: ' . get_cors_origin());
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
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

if (!tracking_table_exists($conn, 'student_activity_logs')) {
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => 'Tracking tables not installed. Run backend/schema/migrate_student_performance_tracking.sql',
    ], 503);
}

$user_id = (int) $user['id'];

/**
 * A student is allowed to reference a deadline in their activity log if EITHER:
 *   (a) they own the deadline row directly (personal to-do), OR
 *   (b) the deadline belongs to a course they are enrolled in via course_roster
 *       (so instructor-posted course assignments show up in the "Link to
 *       deadline" dropdown and save without an Invalid deadline_id error).
 *
 * Previously this function only matched (a), which caused every
 * instructor-owned course deadline picked from the dropdown to be rejected
 * even when the due date was days in the future.
 */
function activity_validate_deadline_for_user(mysqli $conn, $user_id, $deadline_id) {
    if ($deadline_id === null || $deadline_id <= 0) {
        return true;
    }

    // (a) personal deadline
    $stmt = $conn->prepare('SELECT id FROM deadlines WHERE id = ? AND user_id = ? LIMIT 1');
    if ($stmt !== false) {
        $stmt->bind_param('ii', $deadline_id, $user_id);
        $stmt->execute();
        $own = (bool) $stmt->get_result()->fetch_assoc();
        $stmt->close();
        if ($own) {
            return true;
        }
    }

    // (b) course-roster deadline
    if (!tracking_table_exists($conn, 'course_roster')) {
        return false;
    }
    $sql = 'SELECT 1
            FROM deadlines d
            INNER JOIN courses ic
                ON ic.user_id = d.user_id AND ic.code = d.course_code
            INNER JOIN course_roster cr
                ON cr.instructor_course_id = ic.id AND cr.student_user_id = ?
            WHERE d.id = ?
            LIMIT 1';
    $stmt = $conn->prepare($sql);
    if ($stmt === false) {
        return false;
    }
    $stmt->bind_param('ii', $user_id, $deadline_id);
    $stmt->execute();
    $enrolled = (bool) $stmt->get_result()->fetch_assoc();
    $stmt->close();
    return $enrolled;
}

function activity_row_payload(array $row) {
    $cc = $row['course_code'];
    if ($cc === null || $cc === '') {
        $cc = null;
    }
    return [
        'id' => (int) $row['id'],
        'occurred_date' => $row['occurred_date'],
        'duration_minutes' => (int) $row['duration_minutes'],
        'course_code' => $cc,
        'deadline_id' => isset($row['deadline_id']) && $row['deadline_id'] !== null ? (int) $row['deadline_id'] : null,
        'label' => $row['label'],
        'notes' => (isset($row['notes']) && $row['notes'] !== '') ? $row['notes'] : null,
    ];
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $start = isset($_GET['start']) ? trim((string) $_GET['start']) : '';
    $end = isset($_GET['end']) ? trim((string) $_GET['end']) : '';
    if ($start === '' || $end === '') {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'start and end (YYYY-MM-DD) required'], 400);
    }
    $ds = DateTime::createFromFormat('Y-m-d', $start);
    $de = DateTime::createFromFormat('Y-m-d', $end);
    if ($ds === false || $ds->format('Y-m-d') !== $start || $de === false || $de->format('Y-m-d') !== $end) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid date range'], 400);
    }

    $stmt = $conn->prepare(
        'SELECT id, occurred_date, duration_minutes, course_code, deadline_id, label, notes
         FROM student_activity_logs
         WHERE user_id = ? AND occurred_date >= ? AND occurred_date <= ?
         ORDER BY occurred_date ASC, id ASC'
    );
    if ($stmt === false) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $stmt->bind_param('iss', $user_id, $start, $end);
    $stmt->execute();
    $res = $stmt->get_result();
    $entries = [];
    while ($row = $res->fetch_assoc()) {
        $entries[] = activity_row_payload($row);
    }
    $stmt->close();
    $conn->close();
    send_json_response(['success' => true, 'entries' => $entries], 200);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $raw = file_get_contents('php://input');
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid JSON'], 400);
    }

    $occurred = isset($data['occurred_date']) ? trim((string) $data['occurred_date']) : '';
    $d = DateTime::createFromFormat('Y-m-d', $occurred);
    if ($d === false || $d->format('Y-m-d') !== $occurred) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'occurred_date required (Y-m-d)'], 400);
    }

    $duration = isset($data['duration_minutes']) ? (int) $data['duration_minutes'] : 30;
    if ($duration < 5 || $duration > 24 * 60) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'duration_minutes must be 5–1440'], 400);
    }

    $course_code = isset($data['course_code']) ? trim((string) $data['course_code']) : '';
    $course_code = $course_code === '' ? null : substr($course_code, 0, 64);

    $deadline_id = isset($data['deadline_id']) ? (int) $data['deadline_id'] : null;
    if ($deadline_id !== null && $deadline_id <= 0) {
        $deadline_id = null;
    }
    if (!activity_validate_deadline_for_user($conn, $user_id, $deadline_id)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid deadline_id'], 400);
    }

    $label = isset($data['label']) ? trim((string) $data['label']) : 'Study';
    if ($label === '') {
        $label = 'Study';
    }
    $label = substr($label, 0, 128);

    $notes = isset($data['notes']) ? trim((string) $data['notes']) : null;
    if ($notes === '') {
        $notes = null;
    }

    $cc_bind = $course_code === null ? '' : $course_code;
    $notes_bind = $notes === null ? '' : $notes;

    if ($deadline_id === null) {
        $stmt = $conn->prepare(
            'INSERT INTO student_activity_logs (user_id, occurred_date, duration_minutes, course_code, deadline_id, label, notes)
             VALUES (?, ?, ?, ?, NULL, ?, ?)'
        );
        if ($stmt === false) {
            $conn->close();
            send_json_response(['success' => false, 'message' => 'Database error'], 500);
        }
        $stmt->bind_param('isisss', $user_id, $occurred, $duration, $cc_bind, $label, $notes_bind);
    } else {
        $stmt = $conn->prepare(
            'INSERT INTO student_activity_logs (user_id, occurred_date, duration_minutes, course_code, deadline_id, label, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        if ($stmt === false) {
            $conn->close();
            send_json_response(['success' => false, 'message' => 'Database error'], 500);
        }
        $stmt->bind_param('isisiss', $user_id, $occurred, $duration, $cc_bind, $deadline_id, $label, $notes_bind);
    }
    if (!$stmt->execute()) {
        $stmt->close();
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Insert failed'], 500);
    }
    $new_id = (int) $stmt->insert_id;
    $stmt->close();
    $conn->close();

    send_json_response([
        'success' => true,
        'entry' => [
            'id' => $new_id,
            'occurred_date' => $occurred,
            'duration_minutes' => $duration,
            'course_code' => $course_code,
            'deadline_id' => $deadline_id,
            'label' => $label,
            'notes' => $notes,
        ],
    ], 201);
}

if ($_SERVER['REQUEST_METHOD'] === 'PUT') {
    $raw = file_get_contents('php://input');
    $data = json_decode($raw, true);
    if (!is_array($data) || !isset($data['id'])) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'id required'], 400);
    }
    $id = (int) $data['id'];
    if ($id <= 0) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid id'], 400);
    }

    $stmt = $conn->prepare(
        'SELECT id, occurred_date, duration_minutes, course_code, deadline_id, label, notes
         FROM student_activity_logs WHERE id = ? AND user_id = ? LIMIT 1'
    );
    if ($stmt === false) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $stmt->bind_param('ii', $id, $user_id);
    $stmt->execute();
    $existing = $stmt->get_result()->fetch_assoc();
    $stmt->close();
    if (!$existing) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Not found'], 404);
    }

    $occurred = isset($data['occurred_date']) ? trim((string) $data['occurred_date']) : $existing['occurred_date'];
    $d = DateTime::createFromFormat('Y-m-d', $occurred);
    if ($d === false || $d->format('Y-m-d') !== $occurred) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid occurred_date'], 400);
    }

    $duration = isset($data['duration_minutes']) ? (int) $data['duration_minutes'] : (int) $existing['duration_minutes'];
    if ($duration < 5 || $duration > 24 * 60) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'duration_minutes must be 5–1440'], 400);
    }

    $course_code = array_key_exists('course_code', $data)
        ? trim((string) $data['course_code'])
        : (string) ($existing['course_code'] ?? '');
    $course_code = $course_code === '' ? null : substr($course_code, 0, 64);

    $deadline_id = array_key_exists('deadline_id', $data) ? $data['deadline_id'] : $existing['deadline_id'];
    if ($deadline_id === '' || $deadline_id === null) {
        $deadline_id = null;
    } else {
        $deadline_id = (int) $deadline_id;
    }
    if (!activity_validate_deadline_for_user($conn, $user_id, $deadline_id)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid deadline_id'], 400);
    }

    $label = isset($data['label']) ? trim((string) $data['label']) : $existing['label'];
    if ($label === '') {
        $label = 'Study';
    }
    $label = substr($label, 0, 128);

    $notes = array_key_exists('notes', $data) ? trim((string) $data['notes']) : (string) ($existing['notes'] ?? '');
    if ($notes === '') {
        $notes = null;
    }

    $cc_bind = $course_code === null ? '' : $course_code;
    $notes_bind = $notes === null ? '' : $notes;

    if ($deadline_id === null) {
        $stmt = $conn->prepare(
            'UPDATE student_activity_logs SET occurred_date = ?, duration_minutes = ?, course_code = ?, deadline_id = NULL, label = ?, notes = ?
             WHERE id = ? AND user_id = ?'
        );
        if ($stmt === false) {
            $conn->close();
            send_json_response(['success' => false, 'message' => 'Database error'], 500);
        }
        $stmt->bind_param('sisssii', $occurred, $duration, $cc_bind, $label, $notes_bind, $id, $user_id);
    } else {
        $stmt = $conn->prepare(
            'UPDATE student_activity_logs SET occurred_date = ?, duration_minutes = ?, course_code = ?, deadline_id = ?, label = ?, notes = ?
             WHERE id = ? AND user_id = ?'
        );
        if ($stmt === false) {
            $conn->close();
            send_json_response(['success' => false, 'message' => 'Database error'], 500);
        }
        $stmt->bind_param('sisissii', $occurred, $duration, $cc_bind, $deadline_id, $label, $notes_bind, $id, $user_id);
    }
    $stmt->execute();
    $stmt->close();
    $conn->close();

    send_json_response([
        'success' => true,
        'entry' => [
            'id' => $id,
            'occurred_date' => $occurred,
            'duration_minutes' => $duration,
            'course_code' => $course_code,
            'deadline_id' => $deadline_id,
            'label' => $label,
            'notes' => $notes,
        ],
    ], 200);
}

if ($_SERVER['REQUEST_METHOD'] === 'DELETE') {
    $id = isset($_GET['id']) ? (int) $_GET['id'] : 0;
    if ($id <= 0) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'id required'], 400);
    }
    $stmt = $conn->prepare('DELETE FROM student_activity_logs WHERE id = ? AND user_id = ?');
    if ($stmt === false) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $stmt->bind_param('ii', $id, $user_id);
    $stmt->execute();
    $stmt->close();
    $conn->close();
    send_json_response(['success' => true], 200);
}

$conn->close();
send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);

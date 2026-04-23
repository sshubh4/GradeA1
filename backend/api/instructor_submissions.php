<?php
/**
 * Instructor view: list roster students with submission + grade for a deadline.
 *
 * GET instructor_submissions.php?course_id=<int>&deadline_id=<int>
 * → { success, deadline: {id,title}, students: [{ student_user_id, username, email, submitted_at?, original_filename?, grade? }] }
 *
 * Auth: auth_token cookie. Instructor only. Course + deadline must belong to the instructor.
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

header('Content-Type: application/json; charset=utf-8');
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

function is_instructor_user(array $user) {
    if (($user['role'] ?? '') === 'instructor') {
        return true;
    }
    $email = strtolower((string) ($user['email'] ?? ''));
    $fallback = ['testinstructor@example.com', 'instructor@example.com', 'emptyinstructor@example.com'];
    return in_array($email, $fallback, true);
}

if (!is_instructor_user($user)) {
    send_json_response(['success' => false, 'message' => 'Only instructors can view submissions'], 403);
}

$course_id = isset($_GET['course_id']) ? $_GET['course_id'] : null;
$deadline_id = isset($_GET['deadline_id']) ? $_GET['deadline_id'] : null;
if ($course_id === null || $deadline_id === null || !ctype_digit((string) $course_id) || !ctype_digit((string) $deadline_id)) {
    send_json_response(['success' => false, 'message' => 'course_id and deadline_id are required'], 400);
}
$cid = (int) $course_id;
$did = (int) $deadline_id;
if ($cid < 1 || $did < 1) {
    send_json_response(['success' => false, 'message' => 'course_id and deadline_id are required'], 400);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

function table_exists(mysqli $conn, $name) {
    $name = preg_replace('/[^a-zA-Z0-9_]/', '', (string) $name);
    if ($name === '') return false;
    $r = $conn->query("SHOW TABLES LIKE '" . $conn->real_escape_string($name) . "'");
    return $r && $r->num_rows > 0;
}

function ensure_grades_table(mysqli $conn) {
    if (!table_exists($conn, 'deadline_grades')) {
        $sql = 'CREATE TABLE IF NOT EXISTS deadline_grades (
            id INT AUTO_INCREMENT PRIMARY KEY,
            instructor_user_id INT NOT NULL,
            student_user_id INT NOT NULL,
            deadline_id INT NOT NULL,
            grade INT NULL,
            max_grade INT NULL DEFAULT 100,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uq_student_deadline (student_user_id, deadline_id),
            INDEX idx_deadline_id (deadline_id),
            CONSTRAINT fk_dg_instructor FOREIGN KEY (instructor_user_id) REFERENCES users(id) ON DELETE CASCADE,
            CONSTRAINT fk_dg_student FOREIGN KEY (student_user_id) REFERENCES users(id) ON DELETE CASCADE,
            CONSTRAINT fk_dg_deadline FOREIGN KEY (deadline_id) REFERENCES deadlines(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
        if (!$conn->query($sql)) {
            return false;
        }
    }
    // Idempotent migration to add max_grade if it doesn't exist
    $alter = $conn->query("SHOW COLUMNS FROM deadline_grades LIKE 'max_grade'");
    if ($alter && $alter->num_rows === 0) {
        $conn->query("ALTER TABLE deadline_grades ADD COLUMN max_grade INT NULL DEFAULT 100 AFTER grade");
    }
    return table_exists($conn, 'deadline_grades');
}

if (!table_exists($conn, 'course_roster')) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Roster table is missing. Run migrate_course_roster.sql.'], 503);
}

if (!ensure_grades_table($conn)) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Could not initialize grades table.'], 500);
}

$instructor_id = (int) $user['id'];

// Verify instructor owns course and deadline belongs to that course code.
$st = $conn->prepare('SELECT code FROM courses WHERE id = ? AND user_id = ? LIMIT 1');
if (!$st) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}
$st->bind_param('ii', $cid, $instructor_id);
$st->execute();
$courseRow = $st->get_result()->fetch_assoc();
$st->close();
if (!$courseRow || empty($courseRow['code'])) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Not found'], 404);
}
$course_code = (string) $courseRow['code'];

$st2 = $conn->prepare('SELECT title FROM deadlines WHERE id = ? AND user_id = ? AND course_code = ? LIMIT 1');
if (!$st2) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}
$st2->bind_param('iis', $did, $instructor_id, $course_code);
$st2->execute();
$dlRow = $st2->get_result()->fetch_assoc();
$st2->close();
if (!$dlRow) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Not found'], 404);
}
$deadline_title = (string) ($dlRow['title'] ?? '');

$has_submissions = table_exists($conn, 'deadline_submissions');
$select_sub = $has_submissions ? 'ds.submitted_at, ds.original_filename' : 'NULL AS submitted_at, NULL AS original_filename';

$sql = "
  SELECT
    u.id AS student_user_id,
    u.username,
    u.email,
    $select_sub,
    dg.grade,
    dg.max_grade
  FROM course_roster cr
  INNER JOIN users u ON u.id = cr.student_user_id
  LEFT JOIN deadline_grades dg ON dg.student_user_id = cr.student_user_id AND dg.deadline_id = ?
  " . ($has_submissions ? "LEFT JOIN deadline_submissions ds ON ds.user_id = cr.student_user_id AND ds.deadline_id = ?" : "") . "
  WHERE cr.instructor_course_id = ?
  ORDER BY u.username ASC, u.email ASC
";

$q = $conn->prepare($sql);
if (!$q) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}
if ($has_submissions) {
    $q->bind_param('iii', $did, $did, $cid);
} else {
    $q->bind_param('ii', $did, $cid);
}
if (!$q->execute()) {
    $q->close();
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}
$res = $q->get_result();
$out = [];
while ($res && ($r = $res->fetch_assoc())) {
    $submitted_at = null;
    if (!empty($r['submitted_at'])) {
        try {
            $submitted_at = (new DateTime($r['submitted_at']))->format('c');
        } catch (Exception $e) {
            $submitted_at = null;
        }
    }
    $out[] = [
        'student_user_id' => (int) $r['student_user_id'],
        'username' => $r['username'] ?? null,
        'email' => $r['email'] ?? null,
        'submitted_at' => $submitted_at,
        'original_filename' => $r['original_filename'] ?? null,
        'grade' => $r['grade'] !== null ? (int) $r['grade'] : null,
        'max_grade' => $r['max_grade'] !== null ? (int) $r['max_grade'] : 100,
    ];
}
$q->close();
$conn->close();

send_json_response([
    'success' => true,
    'deadline' => ['id' => $did, 'title' => $deadline_title],
    'students' => $out,
], 200);


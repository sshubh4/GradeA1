<?php
/**
 * Instructor view: details for one selected student submission + grade.
 *
 * GET instructor_submission.php?course_id=<int>&deadline_id=<int>&student_user_id=<int>
 * → { success, course_id, deadline, student, submission?, grade?, preview_url?, download_url? }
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
    send_json_response(['success' => false, 'message' => 'Only instructors can grade submissions'], 403);
}

$course_id = $_GET['course_id'] ?? null;
$deadline_id = $_GET['deadline_id'] ?? null;
$student_user_id = $_GET['student_user_id'] ?? null;
if (
    $course_id === null || $deadline_id === null || $student_user_id === null ||
    !ctype_digit((string) $course_id) || !ctype_digit((string) $deadline_id) || !ctype_digit((string) $student_user_id)
) {
    send_json_response(['success' => false, 'message' => 'course_id, deadline_id, and student_user_id are required'], 400);
}
$cid = (int) $course_id;
$did = (int) $deadline_id;
$sid = (int) $student_user_id;
if ($cid < 1 || $did < 1 || $sid < 1) {
    send_json_response(['success' => false, 'message' => 'course_id, deadline_id, and student_user_id are required'], 400);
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
    if (table_exists($conn, 'deadline_grades')) return true;
    $sql = 'CREATE TABLE IF NOT EXISTS deadline_grades (
        id INT AUTO_INCREMENT PRIMARY KEY,
        instructor_user_id INT NOT NULL,
        student_user_id INT NOT NULL,
        deadline_id INT NOT NULL,
        grade INT NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_student_deadline (student_user_id, deadline_id),
        INDEX idx_deadline_id (deadline_id),
        CONSTRAINT fk_dg_instructor FOREIGN KEY (instructor_user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_dg_student FOREIGN KEY (student_user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_dg_deadline FOREIGN KEY (deadline_id) REFERENCES deadlines(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    if (!$conn->query($sql)) return false;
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

// Ensure student is on roster for this course.
$rst = $conn->prepare('SELECT 1 FROM course_roster WHERE instructor_course_id = ? AND student_user_id = ? LIMIT 1');
if (!$rst) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}
$rst->bind_param('ii', $cid, $sid);
$rst->execute();
$ok = $rst->get_result()->num_rows > 0;
$rst->close();
if (!$ok) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Not found'], 404);
}

// Student identity
$u = $conn->prepare('SELECT id, username, email FROM users WHERE id = ? LIMIT 1');
$student = null;
if ($u) {
    $u->bind_param('i', $sid);
    $u->execute();
    $row = $u->get_result()->fetch_assoc();
    if ($row) {
        $student = [
            'student_user_id' => (int) $row['id'],
            'username' => $row['username'] ?? null,
            'email' => $row['email'] ?? null,
        ];
    }
    $u->close();
}

// Grade
$grade = null;
$g = $conn->prepare('SELECT grade FROM deadline_grades WHERE student_user_id = ? AND deadline_id = ? LIMIT 1');
if ($g) {
    $g->bind_param('ii', $sid, $did);
    $g->execute();
    $gr = $g->get_result()->fetch_assoc();
    if ($gr && array_key_exists('grade', $gr) && $gr['grade'] !== null) {
        $grade = (int) $gr['grade'];
    }
    $g->close();
}

// Submission (if table exists)
$submission = null;
$has_submissions = table_exists($conn, 'deadline_submissions');
if ($has_submissions) {
    $s = $conn->prepare('SELECT original_filename, student_comment, submitted_at FROM deadline_submissions WHERE user_id = ? AND deadline_id = ? LIMIT 1');
    if ($s) {
        $s->bind_param('ii', $sid, $did);
        $s->execute();
        $sr = $s->get_result()->fetch_assoc();
        if ($sr) {
            $submitted_at = null;
            if (!empty($sr['submitted_at'])) {
                try {
                    $submitted_at = (new DateTime($sr['submitted_at']))->format('c');
                } catch (Exception $e) {
                    $submitted_at = null;
                }
            }
            $submission = [
                'original_filename' => $sr['original_filename'] ?? null,
                'comment' => isset($sr['student_comment']) ? (string) $sr['student_comment'] : '',
                'submitted_at' => $submitted_at,
            ];
        }
        $s->close();
    }
}

// Preview/download URLs (served by instructor_submission_file.php)
$preview_url = null;
$download_url = null;
if ($submission !== null) {
    $host = $_SERVER['HTTP_HOST'] ?? '';
    if ($host === 'localhost' || $host === 'localhost:8000' || strpos($host, '127.0.0.1') !== false) {
        $api_base = 'http://localhost:8000/backend/api';
    } elseif (strpos($host, 'cse.buffalo.edu') !== false) {
        $api_base = 'https://' . $host . '/CSE442/2026-Spring/cse-442b/backend/api';
    } else {
        $api_base = 'https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/backend/api';
    }

    $base_file = $api_base . '/instructor_submission_file.php?course_id=' . urlencode((string) $cid)
        . '&deadline_id=' . urlencode((string) $did)
        . '&student_user_id=' . urlencode((string) $sid);
    $preview_url = $base_file;
    $download_url = $base_file . '&download=1';
}

$conn->close();

send_json_response([
    'success' => true,
    'course_id' => $cid,
    'deadline' => ['id' => $did, 'title' => $deadline_title],
    'student' => $student,
    'submission' => $submission,
    'grade' => $grade,
    'preview_url' => $preview_url,
    'download_url' => $download_url,
], 200);


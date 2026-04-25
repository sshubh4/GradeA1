<?php
/**
 * Delete Course API
 * POST: Delete a course for the authenticated instructor.
 * Requires the course to belong to the user.
 *
 * Removes instructor-owned data for that section: deadlines (and cascaded
 * submissions / attachments), syllabus row, then the course row (forum posts
 * and roster rows cascade via FK). Orphaned activity log deadline_id refs are cleared.
 */

require_once __DIR__ . '/auth_helper.php';

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header('Access-Control-Allow-Origin: ' . get_cors_origin());
    header('Access-Control-Allow-Methods: POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Max-Age: 86400');
    http_response_code(200);
    exit;
}

header('Access-Control-Allow-Origin: ' . get_cors_origin());
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Unauthorized'], 401);
}

$input = json_decode(file_get_contents('php://input'), true);
if ($input === null) {
    send_json_response(['success' => false, 'message' => 'Invalid JSON'], 400);
}

$course_id = isset($input['course_id']) ? (int) $input['course_id'] : 0;
if ($course_id <= 0) {
    send_json_response(['success' => false, 'message' => 'Invalid course_id'], 400);
}

$role = $user['role'] ?? 'student';
$email = $user['email'] ?? '';
$instructor_emails = ['testinstructor@example.com', 'instructor@example.com'];
$is_instructor = ($role === 'instructor') || (strlen($email) > 0 && in_array(strtolower($email), $instructor_emails, true));
if (!$is_instructor) {
    send_json_response(['success' => false, 'message' => 'Only instructors can delete courses'], 403);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

$user_id = (int) $user['id'];

$stmt = $conn->prepare('SELECT id, code FROM courses WHERE id = ? AND user_id = ? LIMIT 1');
if ($stmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}

$stmt->bind_param('ii', $course_id, $user_id);
$stmt->execute();
$result = $stmt->get_result();
$row = $result->fetch_assoc();
$stmt->close();

if ($row === null) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Course not found or you do not have permission to delete it'], 404);
}

$course_code = (string) ($row['code'] ?? '');

function dc_table_exists(mysqli $conn, $name) {
    $name = preg_replace('/[^a-zA-Z0-9_]/', '', $name);
    if ($name === '') {
        return false;
    }
    $r = $conn->query("SHOW TABLES LIKE '" . $conn->real_escape_string($name) . "'");
    return $r && $r->num_rows > 0;
}

function dc_bind_param_int_list(mysqli_stmt $stmt, $types, array $ids)
{
    $params = array_merge([(string) $types], $ids);
    $refs = [];
    foreach ($params as $k => $v) {
        $refs[$k] = &$params[$k];
    }
    call_user_func_array([$stmt, 'bind_param'], $refs);
}

function dc_safe_unlink_in_dir($dir, $filename) {
    $fn = basename((string) $filename);
    if ($fn === '' || $fn === '.' || $fn === '..') {
        return;
    }
    $base = realpath($dir);
    if ($base === false) {
        return;
    }
    $full = $base . DIRECTORY_SEPARATOR . $fn;
    if (is_file($full)) {
        @unlink($full);
    }
}

$submissions_dir = __DIR__ . '/../uploads/submissions';
$assign_att_dir = __DIR__ . '/../uploads/assignment_attachments';

$deadline_ids = [];
if ($course_code !== '' && dc_table_exists($conn, 'deadlines')) {
    $dq = $conn->prepare('SELECT id FROM deadlines WHERE user_id = ? AND course_code = ?');
    if ($dq) {
        $dq->bind_param('is', $user_id, $course_code);
        $dq->execute();
        $dr = $dq->get_result();
        while ($drow = $dr->fetch_assoc()) {
            $deadline_ids[] = (int) $drow['id'];
        }
        $dq->close();
    }
}

$conn->begin_transaction();

try {
    if (count($deadline_ids) > 0) {
        $in_list = implode(',', array_fill(0, count($deadline_ids), '?'));
        $types = str_repeat('i', count($deadline_ids));

        if (dc_table_exists($conn, 'student_activity_logs')) {
            $uq = $conn->prepare("UPDATE student_activity_logs SET deadline_id = NULL WHERE deadline_id IN ($in_list)");
            if ($uq) {
                dc_bind_param_int_list($uq, $types, $deadline_ids);
                $uq->execute();
                $uq->close();
            }
        }

        if (dc_table_exists($conn, 'deadline_submissions')) {
            $sq = $conn->prepare("SELECT stored_filename FROM deadline_submissions WHERE deadline_id IN ($in_list)");
            if ($sq) {
                dc_bind_param_int_list($sq, $types, $deadline_ids);
                $sq->execute();
                $sr = $sq->get_result();
                while ($srow = $sr->fetch_assoc()) {
                    if (isset($srow['stored_filename'])) {
                        dc_safe_unlink_in_dir($submissions_dir, $srow['stored_filename']);
                    }
                }
                $sq->close();
            }
        }

        if (dc_table_exists($conn, 'deadline_attachments')) {
            $aq = $conn->prepare("SELECT stored_filename FROM deadline_attachments WHERE deadline_id IN ($in_list)");
            if ($aq) {
                dc_bind_param_int_list($aq, $types, $deadline_ids);
                $aq->execute();
                $ar = $aq->get_result();
                while ($arow = $ar->fetch_assoc()) {
                    if (isset($arow['stored_filename'])) {
                        dc_safe_unlink_in_dir($assign_att_dir, $arow['stored_filename']);
                    }
                }
                $aq->close();
            }
        }

        $delDead = $conn->prepare("DELETE FROM deadlines WHERE user_id = ? AND course_code = ?");
        if ($delDead === false) {
            throw new Exception('prepare deadlines delete');
        }
        $delDead->bind_param('is', $user_id, $course_code);
        if (!$delDead->execute()) {
            $delDead->close();
            throw new Exception('delete deadlines');
        }
        $delDead->close();
    }

    if ($course_code !== '' && dc_table_exists($conn, 'course_syllabi')) {
        $sy = $conn->prepare('DELETE FROM course_syllabi WHERE user_id = ? AND course_code = ?');
        if ($sy) {
            $sy->bind_param('is', $user_id, $course_code);
            $sy->execute();
            $sy->close();
        }
    }

    $deleteStmt = $conn->prepare('DELETE FROM courses WHERE id = ? AND user_id = ?');
    if ($deleteStmt === false) {
        throw new Exception('prepare course delete');
    }
    $deleteStmt->bind_param('ii', $course_id, $user_id);
    if (!$deleteStmt->execute()) {
        $deleteStmt->close();
        throw new Exception('delete course');
    }
    $deleteStmt->close();

    $conn->commit();
    $conn->close();
} catch (Exception $_e) {
    $conn->rollback();
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Failed to delete course'], 500);
}

send_json_response(['success' => true], 200);

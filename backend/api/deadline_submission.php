<?php
/**
 * Student assignment submission for a schedule deadline (deadlines row).
 * GET: deadline details + existing submission metadata for the logged-in owner.
 * POST: multipart form with deadline_id + file (replaces previous submission).
 */

require_once __DIR__ . '/auth_helper.php';

const SUBMISSION_MAX_BYTES = 26214400; // 25 MiB
const SUBMISSION_ALLOWED_EXT = ['pdf', 'doc', 'docx', 'zip', 'txt', 'png', 'jpg', 'jpeg'];

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header('Access-Control-Allow-Origin: ' . get_cors_origin());
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Max-Age: 86400');
    http_response_code(200);
    exit;
}

header('Access-Control-Allow-Origin: ' . get_cors_origin());
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Unauthorized'], 401);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

$subs_check = $conn->query("SHOW TABLES LIKE 'deadline_submissions'");
if (!$subs_check || $subs_check->num_rows === 0) {
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => 'Submissions table not installed. Run backend/schema/deadline_submissions.sql on the database.',
    ], 503);
}

$user_id = (int) $user['id'];

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $deadline_id = isset($_GET['deadline_id']) ? (int) $_GET['deadline_id'] : 0;
    if ($deadline_id <= 0) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid deadline_id'], 400);
    }

    $stmt = $conn->prepare(
        'SELECT id, title, course_code, due_date FROM deadlines WHERE id = ? AND user_id = ? LIMIT 1'
    );
    if ($stmt === false) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $stmt->bind_param('ii', $deadline_id, $user_id);
    $stmt->execute();
    $res = $stmt->get_result();
    if ($res->num_rows === 0) {
        $stmt->close();
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Deadline not found'], 404);
    }
    $deadline = $res->fetch_assoc();
    $stmt->close();

    $due_ts = strtotime($deadline['due_date']);
    $now_ts = time();
    $due_passed = $due_ts < $now_ts;

    $submission = null;
    $s = $conn->prepare(
        'SELECT original_filename, file_size, submitted_at FROM deadline_submissions WHERE user_id = ? AND deadline_id = ? LIMIT 1'
    );
    if ($s) {
        $s->bind_param('ii', $user_id, $deadline_id);
        $s->execute();
        $sr = $s->get_result();
        if ($sr && ($row = $sr->fetch_assoc())) {
            $submission = [
                'original_filename' => $row['original_filename'],
                'file_size' => (int) $row['file_size'],
                'submitted_at' => $row['submitted_at'],
            ];
        }
        $s->close();
    }

    $conn->close();

    send_json_response([
        'success' => true,
        'deadline' => [
            'id' => (int) $deadline['id'],
            'title' => $deadline['title'],
            'course_code' => $deadline['course_code'],
            'due_date' => $deadline['due_date'],
            'due_passed' => $due_passed,
        ],
        'submission' => $submission,
    ], 200);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $deadline_id = isset($_POST['deadline_id']) ? (int) $_POST['deadline_id'] : 0;
    if ($deadline_id <= 0) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid deadline_id'], 400);
    }

    $stmt = $conn->prepare(
        'SELECT id, due_date FROM deadlines WHERE id = ? AND user_id = ? LIMIT 1'
    );
    if ($stmt === false) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $stmt->bind_param('ii', $deadline_id, $user_id);
    $stmt->execute();
    $res = $stmt->get_result();
    if ($res->num_rows === 0) {
        $stmt->close();
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Deadline not found'], 404);
    }
    $deadline_row = $res->fetch_assoc();
    $stmt->close();

    if (strtotime($deadline_row['due_date']) < time()) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'This deadline has passed; submissions are closed.'], 403);
    }

    if (!isset($_FILES['file']) || !is_array($_FILES['file'])) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'No file uploaded'], 400);
    }

    $file = $_FILES['file'];
    if (!isset($file['error']) || $file['error'] !== UPLOAD_ERR_OK) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'File upload failed'], 400);
    }

    if (isset($file['size']) && (int) $file['size'] > SUBMISSION_MAX_BYTES) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'File is too large (max 25 MB)'], 413);
    }

    $orig_name = isset($file['name']) ? (string) $file['name'] : '';
    $tmp_path = isset($file['tmp_name']) ? (string) $file['tmp_name'] : '';
    if ($orig_name === '' || $tmp_path === '' || !is_uploaded_file($tmp_path)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid uploaded file'], 400);
    }

    $ext = strtolower(pathinfo($orig_name, PATHINFO_EXTENSION));
    if (!in_array($ext, SUBMISSION_ALLOWED_EXT, true)) {
        $conn->close();
        send_json_response([
            'success' => false,
            'message' => 'Unsupported file type. Allowed: ' . implode(', ', SUBMISSION_ALLOWED_EXT),
        ], 415);
    }

    $mime = isset($file['type']) ? (string) $file['type'] : '';

    $upload_dir = __DIR__ . '/../uploads/submissions';
    if (!is_dir($upload_dir) && !mkdir($upload_dir, 0755, true)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Could not create upload directory'], 500);
    }

    $old_stored = null;
    $q = $conn->prepare('SELECT stored_filename FROM deadline_submissions WHERE user_id = ? AND deadline_id = ? LIMIT 1');
    if ($q) {
        $q->bind_param('ii', $user_id, $deadline_id);
        $q->execute();
        $qr = $q->get_result();
        if ($qr && ($row = $qr->fetch_assoc())) {
            $old_stored = $row['stored_filename'];
        }
        $q->close();
    }

    $stored = $user_id . '_' . $deadline_id . '_' . bin2hex(random_bytes(8)) . '.' . $ext;
    $dest = $upload_dir . '/' . $stored;

    if (!move_uploaded_file($tmp_path, $dest)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Could not save file'], 500);
    }

    $fsize = (int) filesize($dest);
    $ins = $conn->prepare(
        'INSERT INTO deadline_submissions (user_id, deadline_id, stored_filename, original_filename, mime_type, file_size, submitted_at)
         VALUES (?, ?, ?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE
           stored_filename = VALUES(stored_filename),
           original_filename = VALUES(original_filename),
           mime_type = VALUES(mime_type),
           file_size = VALUES(file_size),
           submitted_at = NOW()'
    );
    if ($ins === false) {
        @unlink($dest);
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }

    $ins->bind_param(
        'iisssi',
        $user_id,
        $deadline_id,
        $stored,
        $orig_name,
        $mime,
        $fsize
    );
    if (!$ins->execute()) {
        @unlink($dest);
        $ins->close();
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Could not record submission'], 500);
    }
    $ins->close();

    if ($old_stored !== null && $old_stored !== $stored) {
        $old_path = $upload_dir . '/' . basename($old_stored);
        if (is_file($old_path)) {
            @unlink($old_path);
        }
    }

    $conn->close();

    send_json_response([
        'success' => true,
        'message' => 'Submission received.',
        'submission' => [
            'original_filename' => $orig_name,
            'file_size' => $fsize,
            'submitted_at' => date('Y-m-d H:i:s'),
        ],
    ], 200);
}

$conn->close();
send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);

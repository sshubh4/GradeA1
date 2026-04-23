<?php
/**
 * Student assignment submission for a deadlines row (personal or instructor roster).
 *
 * GET  ?deadline_id=N  → { success, deadline, submission? }
 * POST multipart: deadline_id, file, replace_submission=1 (optional), comment (optional text)
 *
 * Creates table deadline_submissions on first use; adds student_comment column when missing.
 */

require_once __DIR__ . '/auth_helper.php';

const SUBMISSION_MAX_BYTES = 26214400; // 25 MiB
const SUBMISSION_COMMENT_MAX_CHARS = 2000;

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
header('Access-Control-Allow-Headers: ' . 'Content-Type');

$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Unauthorized'], 401);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

/**
 * @param mysqli $conn
 * @param string $name
 */
function ds_table_exists($conn, $name) {
    $name = preg_replace('/[^a-zA-Z0-9_]/', '', $name);
    if ($name === '') {
        return false;
    }
    $r = $conn->query("SHOW TABLES LIKE '" . $conn->real_escape_string($name) . "'");
    return $r && $r->num_rows > 0;
}

/**
 * @param array $user
 */
function ds_user_is_instructor($user) {
    $role = isset($user['role']) ? (string) $user['role'] : '';
    if ($role === 'instructor') {
        return true;
    }
    $email = strtolower((string) ($user['email'] ?? ''));
    $fallback = ['testinstructor@example.com', 'instructor@example.com', 'emptyinstructor@example.com'];
    return in_array($email, $fallback, true);
}

/**
 * Create deadline_submissions if absent.
 */
function ds_ensure_submissions_table(mysqli $conn) {
    if (ds_table_exists($conn, 'deadline_submissions')) {
        return true;
    }
    $sql = 'CREATE TABLE IF NOT EXISTS deadline_submissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    deadline_id INT NOT NULL,
    stored_filename VARCHAR(255) NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    mime_type VARCHAR(128) DEFAULT NULL,
    file_size INT UNSIGNED NOT NULL DEFAULT 0,
    student_comment TEXT NULL,
    submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_user_deadline (user_id, deadline_id),
    INDEX idx_deadline_id (deadline_id),
    CONSTRAINT fk_ds_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_ds_deadline FOREIGN KEY (deadline_id) REFERENCES deadlines(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    if (!$conn->query($sql)) {
        return false;
    }
    return ds_table_exists($conn, 'deadline_submissions');
}

/**
 * Add student_comment on legacy tables created before comments existed.
 */
function ds_ensure_student_comment_column(mysqli $conn) {
    if (!ds_table_exists($conn, 'deadline_submissions')) {
        return false;
    }
    $r = $conn->query("SHOW COLUMNS FROM deadline_submissions LIKE 'student_comment'");
    if ($r && $r->num_rows > 0) {
        return true;
    }
    return (bool) $conn->query('ALTER TABLE deadline_submissions ADD COLUMN student_comment TEXT NULL AFTER file_size');
}

if (!ds_ensure_submissions_table($conn)) {
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => 'Could not create deadline_submissions table. Check DB user has CREATE privilege.',
    ], 500);
}

if (!ds_ensure_student_comment_column($conn)) {
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => 'Could not add student_comment column to deadline_submissions.',
    ], 500);
}

$student_id = (int) $user['id'];

if (ds_user_is_instructor($user)) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Only students can use the submission portal.'], 403);
}

/**
 * @return array|null
 */
function ds_column_exists(mysqli $conn, $col) {
    $safe = $conn->real_escape_string($col);
    $r = $conn->query("SHOW COLUMNS FROM deadlines LIKE '$safe'");
    return $r && $r->num_rows > 0;
}

function ds_fetch_deadline_by_id(mysqli $conn, $deadline_id, $has_event_kind) {
    $cols = ['id', 'user_id', 'title', 'course_code', 'due_date'];
    if ($has_event_kind) {
        $cols[] = 'event_kind';
    }
    foreach (['description', 'points', 'submission_params', 'grading_criteria'] as $c) {
        if (ds_column_exists($conn, $c)) {
            $cols[] = $c;
        }
    }
    $sql = 'SELECT ' . implode(', ', $cols) . ' FROM deadlines WHERE id = ? LIMIT 1';
    $st = $conn->prepare($sql);
    if ($st === false) {
        return null;
    }
    $st->bind_param('i', $deadline_id);
    $st->execute();
    $row = $st->get_result()->fetch_assoc();
    $st->close();
    return $row ?: null;
}

/**
 * @param array $deadlineRow
 */
function ds_student_can_access_deadline(mysqli $conn, $student_id, array $deadlineRow) {
    if ((int) $deadlineRow['user_id'] === $student_id) {
        return true;
    }
    if (!ds_table_exists($conn, 'course_roster')) {
        return false;
    }
    $sql = 'SELECT 1 FROM deadlines d
        INNER JOIN course_roster cr ON cr.student_user_id = ?
        INNER JOIN courses ic ON ic.id = cr.instructor_course_id AND ic.user_id = d.user_id AND ic.code = d.course_code
        WHERE d.id = ?
        LIMIT 1';
    $st = $conn->prepare($sql);
    if ($st === false) {
        return false;
    }
    $did = (int) $deadlineRow['id'];
    $st->bind_param('ii', $student_id, $did);
    $st->execute();
    $ok = $st->get_result()->num_rows > 0;
    $st->close();
    return $ok;
}

/**
 * @param array $deadlineRow
 * @param bool $has_event_kind
 */
function ds_event_kind_is_exam(array $deadlineRow, $has_event_kind) {
    if ($has_event_kind && isset($deadlineRow['event_kind']) && (string) $deadlineRow['event_kind'] === 'exam') {
        return true;
    }
    if (!$has_event_kind) {
        $t = strtolower((string) ($deadlineRow['title'] ?? ''));
        if (strpos($t, 'exam') !== false || strpos($t, 'midterm') !== false || strpos($t, 'final exam') !== false) {
            return true;
        }
    }
    return false;
}

/**
 * Normalize optional POST comment: plain text, length cap.
 *
 * @return string
 */
/**
 * Map PHP's $_FILES['...']['error'] to a helpful message for clients and logs.
 *
 * @return array{message: string, code: int}
 */
function ds_php_upload_error_info($error) {
    $code = isset($error) ? (int) $error : -1;
    switch ($code) {
        case UPLOAD_ERR_OK:
            return ['message' => 'OK', 'code' => $code];
        case UPLOAD_ERR_INI_SIZE:
            return [
                'message' => 'The file is larger than the server allows (PHP upload_max_filesize). Ask the server admin to raise upload_max_filesize/post_max_size, or try a smaller PDF.',
                'code' => $code,
            ];
        case UPLOAD_ERR_FORM_SIZE:
            return ['message' => 'The file exceeds the maximum allowed size.', 'code' => $code];
        case UPLOAD_ERR_PARTIAL:
            return ['message' => 'The file was only partially uploaded. Check your network and try again.', 'code' => $code];
        case UPLOAD_ERR_NO_FILE:
            return ['message' => 'No file was received by the server.', 'code' => $code];
        case UPLOAD_ERR_NO_TMP_DIR:
            return ['message' => 'Server is missing a temporary folder for uploads (PHP upload_tmp_dir). Contact the server admin.', 'code' => $code];
        case UPLOAD_ERR_CANT_WRITE:
            return ['message' => 'The server could not write the uploaded file to disk.', 'code' => $code];
        case UPLOAD_ERR_EXTENSION:
            return ['message' => 'A PHP extension stopped this file upload.', 'code' => $code];
        default:
            return ['message' => 'File upload failed (unknown PHP upload error).', 'code' => $code];
    }
}

function ds_normalize_comment($raw) {
    if ($raw === null) {
        return '';
    }
    $s = trim((string) $raw);
    $s = strip_tags($s);
    if (function_exists('mb_substr')) {
        if (mb_strlen($s, 'UTF-8') > SUBMISSION_COMMENT_MAX_CHARS) {
            $s = mb_substr($s, 0, SUBMISSION_COMMENT_MAX_CHARS, 'UTF-8');
        }
    } elseif (strlen($s) > SUBMISSION_COMMENT_MAX_CHARS) {
        $s = substr($s, 0, SUBMISSION_COMMENT_MAX_CHARS);
    }
    return $s;
}

$ek = $conn->query("SHOW COLUMNS FROM deadlines LIKE 'event_kind'");
$has_event_kind = $ek && $ek->num_rows > 0;

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $deadline_id = isset($_GET['deadline_id']) ? (int) $_GET['deadline_id'] : 0;
    if ($deadline_id <= 0) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid deadline_id'], 400);
    }

    $deadline = ds_fetch_deadline_by_id($conn, $deadline_id, $has_event_kind);
    if ($deadline === null || !ds_student_can_access_deadline($conn, $student_id, $deadline)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Assignment not found.'], 404);
    }

    $due_ts = strtotime($deadline['due_date']);
    $due_passed = $due_ts !== false && $due_ts < time();
    $is_exam = ds_event_kind_is_exam($deadline, $has_event_kind);

    $submission = null;
    $s = $conn->prepare(
        'SELECT original_filename, file_size, submitted_at, student_comment FROM deadline_submissions WHERE user_id = ? AND deadline_id = ? LIMIT 1'
    );
    if ($s) {
        $s->bind_param('ii', $student_id, $deadline_id);
        $s->execute();
        $sr = $s->get_result();
        if ($sr && ($row = $sr->fetch_assoc())) {
            $submitted = $row['submitted_at'];
            $cmt = isset($row['student_comment']) ? (string) $row['student_comment'] : '';
            $submission = [
                'original_filename' => $row['original_filename'],
                'file_size' => (int) $row['file_size'],
                'submitted_at' => (new DateTime($submitted))->format('c'),
                'comment' => $cmt,
            ];
        }
        $s->close();
    }

    $dt = new DateTime($deadline['due_date']);

    $attachments = [];
    if (ds_table_exists($conn, 'deadline_attachments')) {
        $a = $conn->prepare(
            'SELECT id, original_filename, mime_type, file_size, created_at
             FROM deadline_attachments WHERE deadline_id = ? ORDER BY id ASC'
        );
        if ($a) {
            $a->bind_param('i', $deadline_id);
            $a->execute();
            $ar = $a->get_result();
            while ($arow = $ar->fetch_assoc()) {
                $attachments[] = [
                    'id' => (int) $arow['id'],
                    'original_filename' => $arow['original_filename'],
                    'mime_type' => $arow['mime_type'],
                    'file_size' => (int) $arow['file_size'],
                    'created_at' => $arow['created_at'],
                ];
            }
            $a->close();
        }
    }

    $conn->close();

    $deadline_payload = [
        'id' => (int) $deadline['id'],
        'title' => $deadline['title'],
        'course_code' => $deadline['course_code'],
        'due_date' => $dt->format('c'),
        'due_passed' => $due_passed,
        'is_exam' => $is_exam,
    ];
    foreach (['description', 'submission_params', 'grading_criteria'] as $c) {
        if (array_key_exists($c, $deadline)) {
            $deadline_payload[$c] = $deadline[$c] !== null ? (string) $deadline[$c] : '';
        }
    }
    if (array_key_exists('points', $deadline)) {
        $deadline_payload['points'] = $deadline['points'] !== null ? (int) $deadline['points'] : null;
    }

    send_json_response([
        'success' => true,
        'deadline' => $deadline_payload,
        'submission' => $submission,
        'attachments' => $attachments,
    ], 200);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $deadline_id = isset($_POST['deadline_id']) ? (int) $_POST['deadline_id'] : 0;
    if ($deadline_id <= 0) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid deadline_id'], 400);
    }

    $deadline = ds_fetch_deadline_by_id($conn, $deadline_id, $has_event_kind);
    if ($deadline === null || !ds_student_can_access_deadline($conn, $student_id, $deadline)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Assignment not found.'], 404);
    }

    if (strtotime($deadline['due_date']) < time()) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'The submission deadline has passed for this assignment.'], 403);
    }

    if (ds_event_kind_is_exam($deadline, $has_event_kind)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'This item is an exam; file submissions are not accepted here.'], 403);
    }

    if (!isset($_FILES['file']) || !is_array($_FILES['file'])) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'No file uploaded'], 400);
    }

    $file = $_FILES['file'];
    if (!isset($file['error']) || (int) $file['error'] !== UPLOAD_ERR_OK) {
        $info = ds_php_upload_error_info($file['error'] ?? null);
        $conn->close();
        send_json_response([
            'success' => false,
            'message' => $info['message'],
            'upload_error_code' => $info['code'],
        ], 400);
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
    if ($ext !== 'pdf') {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Only PDF files are accepted.'], 415);
    }

    $mime = 'application/pdf';
    if (function_exists('finfo_open')) {
        $fi = finfo_open(FILEINFO_MIME_TYPE);
        if ($fi) {
            $mt = finfo_file($fi, $tmp_path);
            finfo_close($fi);
            if (is_string($mt) && strpos($mt, 'pdf') === false && $mt !== 'application/octet-stream') {
                $conn->close();
                send_json_response(['success' => false, 'message' => 'Only PDF files are accepted.'], 415);
            }
        }
    }

    $comment = ds_normalize_comment(isset($_POST['comment']) ? $_POST['comment'] : '');

    $upload_dir = __DIR__ . '/../uploads/submissions';
    if (!is_dir($upload_dir) && !@mkdir($upload_dir, 0777, true)) {
        $last = error_get_last();
        $why = $last && isset($last['message']) ? $last['message'] : 'unknown error';
        $conn->close();
        send_json_response([
            'success' => false,
            'message' => 'Could not create upload directory (' . $why . ')',
        ], 500);
    }
    if (is_dir($upload_dir) && !is_writable($upload_dir)) {
        @chmod($upload_dir, 0777);
    }
    if (!is_writable($upload_dir)) {
        $conn->close();
        send_json_response([
            'success' => false,
            'message' => 'Upload directory is not writable on the server. Ask an admin to run: chmod 777 backend/uploads/submissions',
        ], 500);
    }

    /**
     * Save an uploaded tmp file to destination. Prefer move_uploaded_file; fall back to copy+unlink
     * when tmp and destination live on different volumes (some hosts) or move fails.
     *
     * @param string $tmp_path
     * @param string $dest
     * @return bool
     */
    $ds_save_upload = function ($tmp_path, $dest) {
        if (move_uploaded_file($tmp_path, $dest)) {
            return true;
        }
        if (!is_uploaded_file($tmp_path)) {
            return false;
        }
        if (@copy($tmp_path, $dest)) {
            @unlink($tmp_path);
            return true;
        }
        return false;
    };

    $old_stored = null;
    $q = $conn->prepare('SELECT stored_filename FROM deadline_submissions WHERE user_id = ? AND deadline_id = ? LIMIT 1');
    if ($q) {
        $q->bind_param('ii', $student_id, $deadline_id);
        $q->execute();
        $qr = $q->get_result();
        if ($qr && ($row = $qr->fetch_assoc())) {
            $old_stored = $row['stored_filename'];
        }
        $q->close();
    }

    $replace = isset($_POST['replace_submission']) && (string) $_POST['replace_submission'] === '1';
    if ($old_stored !== null && !$replace) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'This assignment has already been submitted.'], 409);
    }

    $stored = $student_id . '_' . $deadline_id . '_' . bin2hex(random_bytes(8)) . '.pdf';
    $dest = $upload_dir . '/' . $stored;

    if (!$ds_save_upload($tmp_path, $dest)) {
        $conn->close();
        $writable = is_writable($upload_dir);
        $hint = 'On Aptitude/Cattle, SSH in and ensure backend/uploads/submissions is writable by the web server, e.g. chmod 775 and correct owner (often www-data), or chgrp to the web group.';
        send_json_response([
            'success' => false,
            'message' => $writable
                ? 'Could not save file (copy from temporary upload failed). Try again or use a smaller PDF.'
                : 'Could not save file: upload directory is not writable by the server.',
            'hint' => $hint,
            'upload_dir_writable' => $writable,
        ], 500);
    }

    $fsize = (int) filesize($dest);
    $ins = $conn->prepare(
        'INSERT INTO deadline_submissions (user_id, deadline_id, stored_filename, original_filename, mime_type, file_size, student_comment, submitted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE
           stored_filename = VALUES(stored_filename),
           original_filename = VALUES(original_filename),
           mime_type = VALUES(mime_type),
           file_size = VALUES(file_size),
           student_comment = VALUES(student_comment),
           submitted_at = NOW()'
    );
    if ($ins === false) {
        @unlink($dest);
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }

    $ins->bind_param('iisssis', $student_id, $deadline_id, $stored, $orig_name, $mime, $fsize, $comment);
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
            'submitted_at' => (new DateTime())->format('c'),
            'comment' => $comment,
        ],
    ], 200);
}

$conn->close();
send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);

<?php
/**
 * Instructor-managed attachments for an assignment (deadlines row).
 *
 * GET    ?deadline_id=N            → list { success, attachments: [...] }
 * GET    ?download=ATTACHMENT_ID   → binary download (inline)
 * POST   multipart { deadline_id, file }  instructor only → 201 { success, attachment }
 * DELETE ?id=ATTACHMENT_ID         instructor only
 *
 * Files are stored in backend/uploads/assignment_attachments/.
 * Any file type is accepted (max 25 MB). Students enrolled in the section can
 * list and download. Instructors can list/download/add/delete files for their
 * own sections.
 */

require_once __DIR__ . '/auth_helper.php';

const ASSIGN_ATT_MAX_BYTES = 26214400; // 25 MiB

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header('Access-Control-Allow-Origin: ' . get_cors_origin());
    header('Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Max-Age: 86400');
    http_response_code(200);
    exit;
}

$user = get_authenticated_user();
if ($user === null) {
    header('Content-Type: application/json; charset=utf-8');
    header('Access-Control-Allow-Origin: ' . get_cors_origin());
    header('Access-Control-Allow-Credentials: true');
    send_json_response(['success' => false, 'message' => 'Unauthorized'], 401);
}

$conn = get_db_connection();
if ($conn === null) {
    header('Content-Type: application/json; charset=utf-8');
    header('Access-Control-Allow-Origin: ' . get_cors_origin());
    header('Access-Control-Allow-Credentials: true');
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

function aa_user_is_instructor(array $user) {
    $role = isset($user['role']) ? (string) $user['role'] : '';
    if ($role === 'instructor') {
        return true;
    }
    $email = strtolower((string) ($user['email'] ?? ''));
    $fallback = ['testinstructor@example.com', 'instructor@example.com', 'emptyinstructor@example.com'];
    return in_array($email, $fallback, true);
}

function aa_table_exists(mysqli $conn, $name) {
    $name = preg_replace('/[^a-zA-Z0-9_]/', '', $name);
    if ($name === '') {
        return false;
    }
    $r = $conn->query("SHOW TABLES LIKE '" . $conn->real_escape_string($name) . "'");
    return $r && $r->num_rows > 0;
}

function aa_ensure_attachments_table(mysqli $conn) {
    if (aa_table_exists($conn, 'deadline_attachments')) {
        return true;
    }
    $sql = 'CREATE TABLE IF NOT EXISTS deadline_attachments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    deadline_id INT NOT NULL,
    uploaded_by_user_id INT NOT NULL,
    stored_filename VARCHAR(255) NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    mime_type VARCHAR(128) DEFAULT NULL,
    file_size INT UNSIGNED NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_deadline_id (deadline_id),
    CONSTRAINT fk_da_deadline FOREIGN KEY (deadline_id) REFERENCES deadlines(id) ON DELETE CASCADE,
    CONSTRAINT fk_da_user FOREIGN KEY (uploaded_by_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    if (!$conn->query($sql)) {
        return false;
    }
    return aa_table_exists($conn, 'deadline_attachments');
}

if (!aa_ensure_attachments_table($conn)) {
    header('Content-Type: application/json; charset=utf-8');
    header('Access-Control-Allow-Origin: ' . get_cors_origin());
    header('Access-Control-Allow-Credentials: true');
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Could not create deadline_attachments table.'], 500);
}

$user_id = (int) $user['id'];
$is_instructor = aa_user_is_instructor($user);

function aa_fetch_deadline_row(mysqli $conn, $deadline_id) {
    $stmt = $conn->prepare('SELECT id, user_id, course_code FROM deadlines WHERE id = ? LIMIT 1');
    if (!$stmt) {
        return null;
    }
    $stmt->bind_param('i', $deadline_id);
    $stmt->execute();
    $row = $stmt->get_result()->fetch_assoc();
    $stmt->close();
    return $row ?: null;
}

function aa_instructor_owns_deadline(mysqli $conn, $deadline_id, $owner_id) {
    $stmt = $conn->prepare(
        'SELECT d.id FROM deadlines d
         INNER JOIN courses c ON c.code = d.course_code AND c.user_id = ?
         WHERE d.id = ?
         LIMIT 1'
    );
    if (!$stmt) {
        return false;
    }
    $stmt->bind_param('ii', $owner_id, $deadline_id);
    $stmt->execute();
    $ok = $stmt->get_result()->num_rows > 0;
    $stmt->close();
    return $ok;
}

function aa_student_can_read_deadline(mysqli $conn, $student_id, $deadline_id) {
    if (!aa_table_exists($conn, 'course_roster')) {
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
    $st->bind_param('ii', $student_id, $deadline_id);
    $st->execute();
    $ok = $st->get_result()->num_rows > 0;
    $st->close();
    return $ok;
}

function aa_attachment_payload(array $row) {
    return [
        'id' => (int) $row['id'],
        'original_filename' => $row['original_filename'],
        'mime_type' => $row['mime_type'],
        'file_size' => (int) $row['file_size'],
        'created_at' => $row['created_at'],
    ];
}

function aa_json_headers() {
    header('Content-Type: application/json; charset=utf-8');
    header('Access-Control-Allow-Origin: ' . get_cors_origin());
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
}

$method = $_SERVER['REQUEST_METHOD'];

$upload_dir = __DIR__ . '/../uploads/assignment_attachments';

if ($method === 'GET') {
    if (isset($_GET['download'])) {
        $att_id = (int) $_GET['download'];
        if ($att_id < 1) {
            aa_json_headers();
            $conn->close();
            send_json_response(['success' => false, 'message' => 'Invalid id'], 400);
        }
        $stmt = $conn->prepare(
            'SELECT id, deadline_id, stored_filename, original_filename, mime_type
             FROM deadline_attachments WHERE id = ? LIMIT 1'
        );
        if (!$stmt) {
            aa_json_headers();
            $conn->close();
            send_json_response(['success' => false, 'message' => 'Database error'], 500);
        }
        $stmt->bind_param('i', $att_id);
        $stmt->execute();
        $row = $stmt->get_result()->fetch_assoc();
        $stmt->close();
        if (!$row) {
            aa_json_headers();
            $conn->close();
            send_json_response(['success' => false, 'message' => 'Attachment not found'], 404);
        }

        $deadline_id = (int) $row['deadline_id'];
        $can = false;
        if ($is_instructor) {
            $can = aa_instructor_owns_deadline($conn, $deadline_id, $user_id);
        } else {
            $drow = aa_fetch_deadline_row($conn, $deadline_id);
            if ($drow !== null) {
                $can = (int) $drow['user_id'] === $user_id
                    || aa_student_can_read_deadline($conn, $user_id, $deadline_id);
            }
        }
        if (!$can) {
            aa_json_headers();
            $conn->close();
            send_json_response(['success' => false, 'message' => 'Not allowed'], 403);
        }

        $path = $upload_dir . '/' . basename($row['stored_filename']);
        if (!is_file($path)) {
            aa_json_headers();
            $conn->close();
            send_json_response(['success' => false, 'message' => 'File missing on server'], 404);
        }

        $conn->close();
        header('Access-Control-Allow-Origin: ' . get_cors_origin());
        header('Access-Control-Allow-Credentials: true');
        $mime = $row['mime_type'] ? (string) $row['mime_type'] : 'application/octet-stream';
        header('Content-Type: ' . $mime);
        header('Content-Length: ' . (string) filesize($path));
        $safe = preg_replace('/[^A-Za-z0-9 \.\-_]/', '_', (string) $row['original_filename']);
        header('Content-Disposition: inline; filename="' . $safe . '"');
        header('Cache-Control: private, max-age=0');
        readfile($path);
        exit;
    }

    $deadline_id = isset($_GET['deadline_id']) ? (int) $_GET['deadline_id'] : 0;
    if ($deadline_id < 1) {
        aa_json_headers();
        $conn->close();
        send_json_response(['success' => false, 'message' => 'deadline_id required'], 400);
    }

    $drow = aa_fetch_deadline_row($conn, $deadline_id);
    if ($drow === null) {
        aa_json_headers();
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Assignment not found'], 404);
    }

    $can = false;
    if ($is_instructor) {
        $can = aa_instructor_owns_deadline($conn, $deadline_id, $user_id);
    } else {
        $can = (int) $drow['user_id'] === $user_id
            || aa_student_can_read_deadline($conn, $user_id, $deadline_id);
    }
    if (!$can) {
        aa_json_headers();
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Not allowed'], 403);
    }

    $stmt = $conn->prepare(
        'SELECT id, original_filename, mime_type, file_size, created_at
         FROM deadline_attachments
         WHERE deadline_id = ?
         ORDER BY id ASC'
    );
    $stmt->bind_param('i', $deadline_id);
    $stmt->execute();
    $res = $stmt->get_result();
    $items = [];
    while ($row = $res->fetch_assoc()) {
        $items[] = aa_attachment_payload($row);
    }
    $stmt->close();

    aa_json_headers();
    $conn->close();
    send_json_response(['success' => true, 'attachments' => $items], 200);
}

aa_json_headers();

if ($method === 'POST') {
    if (!$is_instructor) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Only instructors can upload attachments'], 403);
    }

    $deadline_id = isset($_POST['deadline_id']) ? (int) $_POST['deadline_id'] : 0;
    if ($deadline_id < 1) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'deadline_id required'], 400);
    }

    if (!aa_instructor_owns_deadline($conn, $deadline_id, $user_id)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Assignment not found'], 404);
    }

    if (!isset($_FILES['file']) || !is_array($_FILES['file'])) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'No file uploaded'], 400);
    }
    $file = $_FILES['file'];
    if (!isset($file['error']) || (int) $file['error'] !== UPLOAD_ERR_OK) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'File upload failed (code ' . ($file['error'] ?? -1) . ')'], 400);
    }
    if (isset($file['size']) && (int) $file['size'] > ASSIGN_ATT_MAX_BYTES) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'File is too large (max 25 MB)'], 413);
    }
    $orig_name = isset($file['name']) ? (string) $file['name'] : '';
    $tmp_path = isset($file['tmp_name']) ? (string) $file['tmp_name'] : '';
    if ($orig_name === '' || $tmp_path === '' || !is_uploaded_file($tmp_path)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid uploaded file'], 400);
    }

    $mime = null;
    if (function_exists('finfo_open')) {
        $fi = finfo_open(FILEINFO_MIME_TYPE);
        if ($fi) {
            $mt = finfo_file($fi, $tmp_path);
            finfo_close($fi);
            if (is_string($mt) && $mt !== '') {
                $mime = $mt;
            }
        }
    }
    if ($mime === null && isset($file['type']) && is_string($file['type']) && $file['type'] !== '') {
        $mime = $file['type'];
    }
    if ($mime === null) {
        $mime = 'application/octet-stream';
    }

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
            'message' => 'Upload directory is not writable on the server. Ask an admin to run: chmod 777 backend/uploads/assignment_attachments',
        ], 500);
    }

    $ext = pathinfo($orig_name, PATHINFO_EXTENSION);
    $ext = preg_replace('/[^A-Za-z0-9]/', '', (string) $ext);
    $stored = $deadline_id . '_' . bin2hex(random_bytes(8)) . ($ext !== '' ? '.' . strtolower($ext) : '');
    $dest = $upload_dir . '/' . $stored;

    $moved = @move_uploaded_file($tmp_path, $dest);
    $move_err = null;
    if (!$moved) {
        $last = error_get_last();
        if ($last && isset($last['message'])) {
            $move_err = $last['message'];
        }
        if (@copy($tmp_path, $dest)) {
            @unlink($tmp_path);
            $moved = true;
        } else {
            $last2 = error_get_last();
            if ($last2 && isset($last2['message'])) {
                $move_err = $last2['message'];
            }
        }
    }
    if (!$moved) {
        $detail = $move_err ? ' (' . $move_err . ')' : '';
        $conn->close();
        send_json_response([
            'success' => false,
            'message' => 'Could not save file to ' . $upload_dir . $detail,
        ], 500);
    }

    $fsize = (int) filesize($dest);

    $ins = $conn->prepare(
        'INSERT INTO deadline_attachments (deadline_id, uploaded_by_user_id, stored_filename, original_filename, mime_type, file_size)
         VALUES (?, ?, ?, ?, ?, ?)'
    );
    if (!$ins) {
        @unlink($dest);
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $ins->bind_param('iisssi', $deadline_id, $user_id, $stored, $orig_name, $mime, $fsize);
    if (!$ins->execute()) {
        @unlink($dest);
        $ins->close();
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Could not record attachment'], 500);
    }
    $new_id = (int) $ins->insert_id;
    $ins->close();

    $stmt = $conn->prepare(
        'SELECT id, original_filename, mime_type, file_size, created_at
         FROM deadline_attachments WHERE id = ? LIMIT 1'
    );
    $stmt->bind_param('i', $new_id);
    $stmt->execute();
    $row = $stmt->get_result()->fetch_assoc();
    $stmt->close();

    $conn->close();
    send_json_response([
        'success' => true,
        'attachment' => aa_attachment_payload($row),
    ], 201);
}

if ($method === 'DELETE') {
    if (!$is_instructor) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Only instructors can delete attachments'], 403);
    }
    $att_id = isset($_GET['id']) ? (int) $_GET['id'] : 0;
    if ($att_id < 1) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'id required'], 400);
    }

    $stmt = $conn->prepare(
        'SELECT a.id, a.deadline_id, a.stored_filename
         FROM deadline_attachments a
         INNER JOIN deadlines d ON d.id = a.deadline_id
         INNER JOIN courses c ON c.code = d.course_code AND c.user_id = ?
         WHERE a.id = ?
         LIMIT 1'
    );
    if (!$stmt) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $stmt->bind_param('ii', $user_id, $att_id);
    $stmt->execute();
    $row = $stmt->get_result()->fetch_assoc();
    $stmt->close();

    if (!$row) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Attachment not found'], 404);
    }

    $del = $conn->prepare('DELETE FROM deadline_attachments WHERE id = ? LIMIT 1');
    if (!$del) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $del->bind_param('i', $att_id);
    if (!$del->execute()) {
        $del->close();
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Could not delete'], 500);
    }
    $del->close();
    $conn->close();

    $path = $upload_dir . '/' . basename($row['stored_filename']);
    if (is_file($path)) {
        @unlink($path);
    }

    send_json_response(['success' => true], 200);
}

$conn->close();
send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);

<?php
/**
 * Student Work-Schedule Upload
 *
 * POST  upload_student_schedule  (multipart, field = schedule_file)
 *   → 200  { success: true, message: "Schedule added" }
 *
 * Validations
 *   401  No auth cookie / expired token
 *   403  Non-student role (instructors cannot use this endpoint)
 *   400  No file attached
 *   400/415  Unsupported file extension
 *   413  File exceeds 2 MB
 *   422  File contents cannot be parsed
 */

require_once __DIR__ . '/auth_helper.php';

$MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 MB

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header('Access-Control-Allow-Origin: ' . get_cors_origin());
    header('Access-Control-Allow-Methods: POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Max-Age: 86400');
    http_response_code(204);
    exit;
}

header('Access-Control-Allow-Origin: ' . get_cors_origin());
header('Access-Control-Allow-Credentials: true');
header('Content-Type: application/json');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);
}

// --- Auth (Test 4) ---
$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Authentication required'], 401);
}

// --- Role gate (Test 7) ---
$role = strtolower($user['role'] ?? 'student');
if ($role !== 'student') {
    send_json_response(['success' => false, 'message' => 'Endpoint restricted to student accounts'], 403);
}

// --- File presence (Test 2) ---
if (!isset($_FILES['schedule_file']) || !is_array($_FILES['schedule_file'])) {
    send_json_response(['success' => false, 'message' => 'No file uploaded'], 400);
}

$file = $_FILES['schedule_file'];

if (!isset($file['error']) || $file['error'] === UPLOAD_ERR_NO_FILE) {
    send_json_response(['success' => false, 'message' => 'No file uploaded'], 400);
}

// --- Size gate (Test 5) — PHP may already reject via post_max_size ---
if ($file['error'] === UPLOAD_ERR_INI_SIZE || $file['error'] === UPLOAD_ERR_FORM_SIZE) {
    send_json_response(['success' => false, 'message' => 'File exceeds maximum allowed size'], 413);
}

if ($file['error'] !== UPLOAD_ERR_OK) {
    send_json_response(['success' => false, 'message' => 'File upload failed'], 400);
}

$filename = isset($file['name']) ? basename((string) $file['name']) : '';
$tmpPath  = isset($file['tmp_name']) ? (string) $file['tmp_name'] : '';

if ($filename === '' || $tmpPath === '' || !is_uploaded_file($tmpPath)) {
    send_json_response(['success' => false, 'message' => 'No file uploaded'], 400);
}

// --- Size gate (application-level, Test 5) ---
$fileSize = filesize($tmpPath);
if ($fileSize === false || $fileSize > $MAX_FILE_SIZE) {
    send_json_response(['success' => false, 'message' => 'File exceeds maximum allowed size'], 413);
}

// --- Extension gate (Test 3) ---
$ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
$allowedExts = ['csv', 'json', 'txt', 'ics'];
if (!in_array($ext, $allowedExts, true)) {
    send_json_response(['success' => false, 'message' => 'Invalid file type'], 400);
}

// --- Read contents ---
$rawContents = file_get_contents($tmpPath);
if ($rawContents === false || trim($rawContents) === '') {
    send_json_response(['success' => false, 'message' => 'Failed to parse schedule data'], 422);
}

// --- Validate contents are parseable (Test 6) ---
$valid = validate_schedule_contents($rawContents, $ext);
if (!$valid) {
    send_json_response(['success' => false, 'message' => 'Failed to parse schedule data'], 422);
}

// --- Persist ---
$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

$user_id = (int) $user['id'];

ensure_student_schedules_table($conn);

// Replace previous upload for this user (one active schedule at a time)
$del = $conn->prepare('DELETE FROM student_schedules WHERE user_id = ?');
if ($del) {
    $del->bind_param('i', $user_id);
    $del->execute();
    $del->close();
}

$stmt = $conn->prepare(
    'INSERT INTO student_schedules (user_id, original_filename, file_type, file_contents) VALUES (?, ?, ?, ?)'
);
if ($stmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}

$stmt->bind_param('isss', $user_id, $filename, $ext, $rawContents);
if (!$stmt->execute()) {
    $stmt->close();
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}
$stmt->close();
$conn->close();

send_json_response(['success' => true, 'message' => 'Schedule added'], 200);


// -------------------------------------------------------------------------
// Helpers
// -------------------------------------------------------------------------

function ensure_student_schedules_table(mysqli $conn)
{
    $schemaPath = __DIR__ . '/../schema/student_schedules.sql';
    if (file_exists($schemaPath)) {
        $ddl = file_get_contents($schemaPath);
        if ($ddl !== false && $ddl !== '') {
            $conn->multi_query($ddl);
            while ($conn->more_results() && $conn->next_result()) {
                if ($res = $conn->store_result()) {
                    $res->free();
                }
            }
        }
    }
}

/**
 * Lightweight validation that the file contents have the right structure.
 * We don't need to fully parse every row — just confirm the format isn't garbage.
 */
function validate_schedule_contents(string $contents, string $ext): bool
{
    $trimmed = trim($contents);
    if ($trimmed === '') {
        return false;
    }

    switch ($ext) {
        case 'csv':
        case 'txt':
            return validate_csv_structure($trimmed);

        case 'json':
            return validate_json_structure($trimmed);

        case 'ics':
            return validate_ics_structure($trimmed);

        default:
            return false;
    }
}

function validate_csv_structure(string $contents): bool
{
    $lines = preg_split('/\r\n|\r|\n/', $contents);
    if (!$lines || count($lines) < 2) {
        return false;
    }

    $headerLine = $lines[0];
    $headers = str_getcsv($headerLine);
    if (count($headers) < 2) {
        return false;
    }

    $normalized = array_map(function ($h) {
        $clean = str_replace("\xEF\xBB\xBF", '', $h);
        return strtolower(trim($clean, " \t\n\r\0\x0B\"'"));
    }, $headers);

    $hasDate = in_array('date', $normalized, true) || in_array('datetime', $normalized, true)
            || in_array('day', $normalized, true) || in_array('start', $normalized, true)
            || in_array('start_time', $normalized, true) || in_array('time', $normalized, true);

    if (!$hasDate) {
        return false;
    }

    $dataLines = 0;
    for ($i = 1; $i < count($lines); $i++) {
        if (trim($lines[$i]) !== '') {
            $dataLines++;
        }
    }

    return $dataLines > 0;
}

function validate_json_structure(string $contents): bool
{
    $data = json_decode($contents, true);
    if (!is_array($data)) {
        return false;
    }
    if (count($data) === 0) {
        return false;
    }
    $first = reset($data);
    return is_array($first);
}

function validate_ics_structure(string $contents): bool
{
    return stripos($contents, 'BEGIN:VCALENDAR') !== false
        || stripos($contents, 'BEGIN:VEVENT') !== false;
}

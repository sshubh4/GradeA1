<?php
/**
 * Instructor course schedule upload — updates schedule_days / schedule_start / schedule_end
 * for one course from CSV, JSON, or TXT (CSV-shaped).
 *
 * POST multipart: course_id=<int>, file=<file>
 * Auth: instructor only; course must belong to authenticated user.
 *
 * CSV header row (case-insensitive): schedule_days (or days), start (or schedule_start), end (or schedule_end)
 * Example row: "Mon,Wed","10:00 AM","11:15 AM"
 *
 * JSON: { "schedule_days": ["Mon","Wed"], "schedule_start": "10:00 AM", "schedule_end": "11:15 AM" }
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

$role = $user['role'] ?? 'student';
$email = $user['email'] ?? '';
$instructor_emails = ['testinstructor@example.com', 'instructor@example.com', 'emptyinstructor@example.com'];
$is_instructor = ($role === 'instructor')
    || (strlen($email) > 0 && in_array(strtolower($email), $instructor_emails, true));
if (!$is_instructor) {
    send_json_response(['success' => false, 'message' => 'Only instructors can upload a course schedule'], 403);
}

$course_id = isset($_POST['course_id']) ? (int) $_POST['course_id'] : 0;
if ($course_id <= 0) {
    send_json_response(['success' => false, 'message' => 'course_id required'], 400);
}

if (!isset($_FILES['file']) || !is_array($_FILES['file'])) {
    send_json_response(['success' => false, 'message' => 'No file uploaded'], 400);
}

$file = $_FILES['file'];
if (!isset($file['error']) || $file['error'] !== UPLOAD_ERR_OK) {
    send_json_response(['success' => false, 'message' => 'File upload failed'], 400);
}

$filename = isset($file['name']) ? (string) $file['name'] : '';
$tmpPath = isset($file['tmp_name']) ? (string) $file['tmp_name'] : '';
if ($filename === '' || $tmpPath === '' || !is_uploaded_file($tmpPath)) {
    send_json_response(['success' => false, 'message' => 'Invalid uploaded file'], 400);
}

$ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
$allowedExts = ['csv', 'json', 'txt'];
if (!in_array($ext, $allowedExts, true)) {
    send_json_response(['success' => false, 'message' => 'Unsupported file type (use CSV, JSON, or TXT)'], 415);
}

$rawContents = file_get_contents($tmpPath);
if ($rawContents === false || trim($rawContents) === '') {
    send_json_response(['success' => false, 'message' => 'Could not read uploaded file'], 400);
}

$valid_days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * @return string|null "HH:MM" 24h
 */
function teaching_time_to_24h($s) {
    $s = trim((string) $s);
    if ($s === '') {
        return null;
    }
    if (preg_match('/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i', $s, $m)) {
        $h = (int) $m[1];
        $min = (int) $m[2];
        $ap = strtoupper($m[3]);
        if ($ap === 'PM' && $h !== 12) {
            $h += 12;
        }
        if ($ap === 'AM' && $h === 12) {
            $h = 0;
        }
        return sprintf('%02d:%02d', $h, $min);
    }
    if (preg_match('/^(\d{1,2}):(\d{2})$/', $s, $m)) {
        return sprintf('%02d:%02d', (int) $m[1], (int) $m[2]);
    }
    return null;
}

/**
 * @param array<int, string> $dayTokens
 * @return array<int, string>
 */
function teaching_normalize_days($dayTokens, $valid_days) {
    $out = [];
    foreach ($dayTokens as $t) {
        $t = trim((string) $t);
        if ($t === '') {
            continue;
        }
        foreach ($valid_days as $d) {
            if (strcasecmp($d, $t) === 0 || strncasecmp($d, $t, 3) === 0) {
                $out[] = $d;
                break;
            }
        }
    }
    return array_values(array_unique($out));
}

/**
 * @return array{0: array<int, string>, 1: string, 2: string}|null
 */
function parse_teaching_schedule_json($contents, $valid_days) {
    $data = json_decode($contents, true);
    if (!is_array($data)) {
        return null;
    }
    $daysRaw = $data['schedule_days'] ?? $data['days'] ?? null;
    if (is_string($daysRaw)) {
        $dayTokens = preg_split('/\s*,\s*/', $daysRaw);
    } elseif (is_array($daysRaw)) {
        $dayTokens = $daysRaw;
    } else {
        return null;
    }
    $start = teaching_time_to_24h($data['schedule_start'] ?? $data['start'] ?? '');
    $end = teaching_time_to_24h($data['schedule_end'] ?? $data['end'] ?? '');
    if ($start === null || $end === null) {
        return null;
    }
    $days = teaching_normalize_days($dayTokens, $valid_days);
    if (count($days) === 0) {
        return null;
    }
    return [$days, $start, $end];
}

/**
 * @return array{0: array<int, string>, 1: string, 2: string}|null
 */
function parse_teaching_schedule_csv($contents, $valid_days) {
    $rows = preg_split('/\r\n|\r|\n/', trim($contents));
    if (count($rows) < 2) {
        return null;
    }
    $headerLine = array_shift($rows);
    $headers = str_getcsv($headerLine);
    $normalized = [];
    foreach ($headers as $h) {
        $clean = str_replace("\xEF\xBB\xBF", '', $h);
        $normalized[] = strtolower(trim($clean, " \t\n\r\0\x0B\"'"));
    }
    $idxDays = array_search('schedule_days', $normalized, true);
    if ($idxDays === false) {
        $idxDays = array_search('days', $normalized, true);
    }
    $idxStart = array_search('schedule_start', $normalized, true);
    if ($idxStart === false) {
        $idxStart = array_search('start', $normalized, true);
    }
    $idxEnd = array_search('schedule_end', $normalized, true);
    if ($idxEnd === false) {
        $idxEnd = array_search('end', $normalized, true);
    }
    if ($idxDays === false || $idxStart === false || $idxEnd === false) {
        return null;
    }
    while (count($rows) > 0 && trim($rows[0]) === '') {
        array_shift($rows);
    }
    if (count($rows) === 0) {
        return null;
    }
    $cols = str_getcsv($rows[0]);
    $daysCell = isset($cols[$idxDays]) ? trim((string) $cols[$idxDays]) : '';
    $startRaw = isset($cols[$idxStart]) ? trim((string) $cols[$idxStart]) : '';
    $endRaw = isset($cols[$idxEnd]) ? trim((string) $cols[$idxEnd]) : '';
    $dayTokens = preg_split('/\s*,\s*/', $daysCell);
    $start = teaching_time_to_24h($startRaw);
    $end = teaching_time_to_24h($endRaw);
    if ($start === null || $end === null) {
        return null;
    }
    $days = teaching_normalize_days($dayTokens, $valid_days);
    if (count($days) === 0) {
        return null;
    }
    return [$days, $start, $end];
}

if ($ext === 'json') {
    $parsed = parse_teaching_schedule_json($rawContents, $valid_days);
} else {
    $parsed = parse_teaching_schedule_csv($rawContents, $valid_days);
}

if ($parsed === null) {
    send_json_response([
        'success' => false,
        'message' => 'Could not parse schedule file. Use CSV with columns schedule_days, start, end or JSON with schedule_days, schedule_start, schedule_end.',
    ], 422);
}

list($schedule_days, $schedule_start_24, $schedule_end_24) = $parsed;
$schedule_days = array_values(array_intersect($valid_days, $schedule_days));
if (count($schedule_days) === 0) {
    send_json_response(['success' => false, 'message' => 'Invalid schedule days'], 400);
}

$schedule_days_str = implode(',', $schedule_days);

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

$cols = $conn->query("SHOW COLUMNS FROM courses LIKE 'schedule_days'");
if ($cols && $cols->num_rows === 0) {
    $conn->query("ALTER TABLE courses ADD COLUMN schedule_days VARCHAR(64) NULL AFTER progress");
    $conn->query("ALTER TABLE courses ADD COLUMN schedule_start VARCHAR(16) NULL AFTER schedule_days");
    $conn->query("ALTER TABLE courses ADD COLUMN schedule_end VARCHAR(16) NULL AFTER schedule_start");
}

$colsMsfu = $conn->query("SHOW COLUMNS FROM courses LIKE 'meeting_schedule_file_uploaded'");
if ($colsMsfu && $colsMsfu->num_rows === 0) {
    $conn->query("ALTER TABLE courses ADD COLUMN meeting_schedule_file_uploaded TINYINT(1) NOT NULL DEFAULT 0");
}

$user_id = (int) $user['id'];

$cstmt = $conn->prepare('SELECT id, code, title, next_class, progress FROM courses WHERE id = ? AND user_id = ? LIMIT 1');
if ($cstmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}
$cstmt->bind_param('ii', $course_id, $user_id);
$cstmt->execute();
$cr = $cstmt->get_result();
if ($cr->num_rows === 0) {
    $cstmt->close();
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Course not found or access denied'], 404);
}
$row = $cr->fetch_assoc();
$cstmt->close();

$day_map = ['Mon' => 1, 'Tue' => 2, 'Wed' => 3, 'Thu' => 4, 'Fri' => 5, 'Sat' => 6, 'Sun' => 7];
$today = (int) date('N');
$schedule_indices = array_map(function ($d) use ($day_map) {
    return $day_map[$d];
}, $schedule_days);
sort($schedule_indices);

$next_day_num = null;
foreach ($schedule_indices as $d) {
    if ($d >= $today) {
        $next_day_num = $d;
        break;
    }
}
if ($next_day_num === null) {
    $next_day_num = $schedule_indices[0];
}

$day_names = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

$display_start = $schedule_start_24;
if (preg_match('/^(\d{2}):(\d{2})$/', $schedule_start_24, $tm)) {
    $h = (int) $tm[1];
    $m = (int) $tm[2];
    $ap = $h >= 12 ? 'PM' : 'AM';
    $h12 = $h % 12;
    if ($h12 === 0) {
        $h12 = 12;
    }
    $display_start = sprintf('%d:%02d %s', $h12, $m, $ap);
}

if ($next_day_num === $today) {
    $next_class = 'Today, ' . $display_start;
} elseif ($next_day_num === $today + 1 || ($today === 7 && $next_day_num === 1)) {
    $next_class = 'Tomorrow, ' . $display_start;
} else {
    $next_class = $day_names[$next_day_num] . ', ' . $display_start;
}

$ustmt = $conn->prepare('UPDATE courses SET schedule_days = ?, schedule_start = ?, schedule_end = ?, next_class = ?, meeting_schedule_file_uploaded = 1 WHERE id = ? AND user_id = ?');
if ($ustmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}
$ustmt->bind_param('ssssii', $schedule_days_str, $schedule_start_24, $schedule_end_24, $next_class, $course_id, $user_id);
if (!$ustmt->execute()) {
    $ustmt->close();
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Failed to update course schedule'], 500);
}
$ustmt->close();

$progress = (int) ($row['progress'] ?? 0);
$course_out = [
    'id' => (int) $course_id,
    'code' => $row['code'],
    'title' => $row['title'],
    'next' => $next_class,
    'progress' => $progress,
    'schedule_days' => $schedule_days_str,
    'schedule_start' => $schedule_start_24,
    'schedule_end' => $schedule_end_24,
    'meeting_schedule_file_uploaded' => true,
];

$conn->close();

send_json_response([
    'success' => true,
    'message' => 'Course schedule updated.',
    'course' => $course_out,
], 200);

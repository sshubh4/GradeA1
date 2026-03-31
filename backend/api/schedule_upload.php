<?php
/**
 * Schedule Upload API
 * Parses an uploaded schedule file (CSV/JSON/TXT/ICS) and stores rows
 * as deadlines for the authenticated user. These deadlines power
 * the "Upcoming Deadlines" sidebar on the homepage.
 */

require_once __DIR__ . '/auth_helper.php';

// Handle CORS preflight requests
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

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Unauthorized'], 401);
}

if (!isset($_FILES['file']) || !is_array($_FILES['file'])) {
    send_json_response(['success' => false, 'message' => 'No file uploaded'], 400);
}

$file = $_FILES['file'];
if (!isset($file['error']) || $file['error'] !== UPLOAD_ERR_OK) {
    send_json_response(['success' => false, 'message' => 'File upload failed'], 400);
}

$filename = isset($file['name']) ? (string) $file['name'] : '';
$tmpPath  = isset($file['tmp_name']) ? (string) $file['tmp_name'] : '';

if ($filename === '' || $tmpPath === '' || !is_uploaded_file($tmpPath)) {
    send_json_response(['success' => false, 'message' => 'Invalid uploaded file'], 400);
}

$ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
$allowedExts = ['csv', 'json', 'txt', 'ics'];
if (!in_array($ext, $allowedExts, true)) {
    send_json_response(['success' => false, 'message' => 'Unsupported file type'], 415);
}

$rawContents = file_get_contents($tmpPath);
if ($rawContents === false) {
    send_json_response(['success' => false, 'message' => 'Could not read uploaded file'], 400);
}

/**
 * Map numeric points to a color class used by the frontend.
 *
 * @param int $points
 * @return string 'green' | 'yellow' | 'red'
 */
function schedule_points_to_color($points) {
    $p = (int) $points;
    if ($p >= 150) {
        return 'red';
    }
    if ($p >= 75) {
        return 'yellow';
    }
    return 'green';
}

/**
 * Try to parse a CSV schedule file.
 * Supports:
 *   - Assignment,Date,Time,Points
 *   - Date,Time,Points
 *   - Datetime,Points  (e.g. 2026-03-10T23:59:00)
 *
 * @param string $contents
 * @return array<int, array{title:string,due:string,points:int}>
 */
function parse_schedule_csv($contents) {
    $rows = preg_split('/\r\n|\r|\n/', trim($contents));
    if (!$rows || count($rows) === 0) {
        return [];
    }

    $headerLine = array_shift($rows);
    $headers = str_getcsv($headerLine);
    $normalized = [];
    foreach ($headers as $h) {
        // Remove UTF-8 BOM if present and surrounding quotes/whitespace
        $clean = str_replace("\xEF\xBB\xBF", '', $h);
        $clean = trim($clean, " \t\n\r\0\x0B\"'");
        $normalized[] = strtolower($clean);
    }

    $idxAssignment = array_search('assignment', $normalized, true);
    if ($idxAssignment === false) {
        $idxAssignment = array_search('title', $normalized, true);
    }
    $idxDate = array_search('date', $normalized, true);
    $idxTime = array_search('time', $normalized, true);
    $idxDatetime = array_search('datetime', $normalized, true);
    $idxPoints = array_search('points', $normalized, true);

    // Must have Points and either Date+Time or Datetime
    $hasDateTimePair = ($idxDate !== false && $idxTime !== false);
    $hasDatetime = ($idxDatetime !== false);
    if ($idxPoints === false || (!$hasDateTimePair && !$hasDatetime)) {
        return [];
    }

    $items = [];
    $counter = 1;

    foreach ($rows as $line) {
        if (trim($line) === '') {
            continue;
        }
        $cols = str_getcsv($line);

        $assignmentTitle = null;
        if ($idxAssignment !== false && isset($cols[$idxAssignment])) {
            $assignmentTitle = trim((string) $cols[$idxAssignment]);
        }

        $pointsStr = isset($cols[$idxPoints]) ? trim((string) $cols[$idxPoints]) : '';
        if ($pointsStr === '') {
            continue;
        }
        $points = (int) $pointsStr;

        $dt = false;

        if ($hasDatetime && isset($cols[$idxDatetime])) {
            $dtStr = trim((string) $cols[$idxDatetime]);
            if ($dtStr === '') {
                continue;
            }
            // Try ISO-like formats first
            $dt = DateTime::createFromFormat('Y-m-d\TH:i:s', $dtStr);
            if ($dt === false) {
                $dt = DateTime::createFromFormat('Y-m-d\TH:i', $dtStr);
            }
            if ($dt === false) {
            }
        }

        if ($dt === false && $hasDateTimePair && isset($cols[$idxDate], $cols[$idxTime])) {
            $dateStr = trim((string) $cols[$idxDate]);
            $timeStr = trim((string) $cols[$idxTime]);
            if ($dateStr === '' || $timeStr === '') {
                continue;
            }

            $dt = DateTime::createFromFormat('Y-m-d g:i A', $dateStr . ' ' . $timeStr);
            if ($dt === false) {
                // Try a fallback 24h time format
                $dt = DateTime::createFromFormat('Y-m-d H:i', $dateStr . ' ' . $timeStr);
            }
        }

        if ($dt === false) {
            continue;
        }

        $title = $assignmentTitle !== null && $assignmentTitle !== ''
            ? $assignmentTitle
            : 'Upcoming deadline ' . $counter;

        $items[] = [
            'title' => $title,
            'due' => $dt->format('Y-m-d H:i:s'),
            'points' => $points,
        ];
        $counter++;
    }

    return $items;
}

/**
 * Try to parse JSON schedule files with an array of objects like:
 *   [{ "assignment": "...", "date": "2026-03-10", "time": "11:59 PM", "points": 50 }, ...]
 *
 * @param string $contents
 * @return array<int, array{title:string,due:string,points:int}>
 */
function parse_schedule_json($contents) {
    $data = json_decode($contents, true);
    if (!is_array($data)) {
        return [];
    }

    $items = [];
    $counter = 1;
    foreach ($data as $row) {
        if (!is_array($row)) {
            continue;
        }
        $assignmentTitle = isset($row['assignment']) ? trim((string) $row['assignment']) : '';
        if ($assignmentTitle === '' && isset($row['title'])) {
            $assignmentTitle = trim((string) $row['title']);
        }
        $dateStr = isset($row['date']) ? trim((string) $row['date']) : '';
        $timeStr = isset($row['time']) ? trim((string) $row['time']) : '';
        $pointsStr = isset($row['points']) ? trim((string) $row['points']) : '';

        if ($dateStr === '' || $timeStr === '' || $pointsStr === '') {
            continue;
        }

        $points = (int) $pointsStr;

        $dt = DateTime::createFromFormat('Y-m-d g:i A', $dateStr . ' ' . $timeStr);
        if ($dt === false) {
            $dt = DateTime::createFromFormat('Y-m-d H:i', $dateStr . ' ' . $timeStr);
        }
        if ($dt === false) {
            continue;
        }

        $title = $assignmentTitle !== '' ? $assignmentTitle : 'Upcoming deadline ' . $counter;

        $items[] = [
            'title' => $title,
            'due' => $dt->format('Y-m-d H:i:s'),
            'points' => $points,
        ];
        $counter++;
    }

    return $items;
}

/**
 * Fallback parser for TXT files that look like CSV.
 *
 * @param string $contents
 * @return array<int, array{title:string,due:string,points:int}>
 */
function parse_schedule_txt($contents) {
    // Treat TXT as CSV-formatted text
    return parse_schedule_csv($contents);
}

/**
 * Parse iCalendar (.ics) files.
 *
 * We convert each VEVENT into one deadline row:
 *  - DTSTART -> due_date (default)
 *  - SUMMARY -> title
 *  - points -> default constant (because .ics usually doesn't contain point values)
 *
 * @param string $contents
 * @return array<int, array{title:string,due:string,points:int}>
 */
function parse_schedule_ics($contents) {
    // iCalendar uses CRLF, and allows folded lines (a line beginning with space/tab
    // is a continuation of the previous line). Unfold first.
    $normalized = str_replace(["\r\n", "\r"], "\n", (string) $contents);
    $normalized = preg_replace("/\n[ \t]/", '', $normalized);

    $parse_dt = function ($dtValue, $tzid) {
        $v = trim((string) $dtValue);
        if ($v === '') return null;

        $tz = null;
        if (!empty($tzid)) {
            try {
                $tz = new DateTimeZone(trim($tzid));
            } catch (Exception $e) {
                $tz = null;
            }
        }

        // All-day events: DTSTART;VALUE=DATE:YYYYMMDD
        if (preg_match('/^\d{8}$/', $v)) {
            $dt = DateTime::createFromFormat('Ymd', $v, $tz);
            if ($dt === false) return null;
            // Interpret "due" as end of that day so it behaves like a deadline.
            $dt->setTime(23, 59, 0);
            return $dt->format('Y-m-d H:i:s');
        }

        // UTC timestamps: ...Z
        if (preg_match('/^(\d{8})T(\d{6})Z$/', $v, $m)) {
            $dt = DateTime::createFromFormat('Ymd\THis\Z', $v, new DateTimeZone('UTC'));
            if ($dt === false) return null;
            // Convert to server timezone for consistent interpretation.
            $dt->setTimezone(new DateTimeZone(date_default_timezone_get()));
            return $dt->format('Y-m-d H:i:s');
        }

        // Local timestamps with seconds: YYYYMMDDTHHMMSS
        if (preg_match('/^(\d{8})T(\d{6})$/', $v)) {
            $dt = DateTime::createFromFormat('Ymd\THis', $v, $tz);
            if ($dt === false) return null;
            return $dt->format('Y-m-d H:i:s');
        }

        // Local timestamps without seconds: YYYYMMDDTHHMM
        if (preg_match('/^\d{8}T\d{4}$/', $v)) {
            $dt = DateTime::createFromFormat('Ymd\THi', $v, $tz);
            if ($dt === false) return null;
            return $dt->format('Y-m-d H:i:s');
        }

        return null;
    };

    $ics_unescape_text = function ($text) {
        $t = trim((string) $text);
        if ($t === '') return '';
        // Basic unescaping for common iCalendar sequences.
        $t = str_replace(['\\n', '\\N'], ' ', $t);
        $t = str_replace(['\\,', '\\;'], [',', ';'], $t);
        $t = str_replace('\\\\', '\\', $t);
        $t = preg_replace('/\s+/', ' ', $t);
        return $t;
    };

    $items = [];
    $counter = 1;

    if (trim($normalized) === '') return [];

    if (!preg_match_all('/BEGIN:VEVENT(.*?)END:VEVENT/s', $normalized, $matches)) {
        return [];
    }

    foreach ($matches[1] as $eventBody) {
        $summary = '';
        if (preg_match('/^SUMMARY(?:;[^:]+)?:([^\n]*)$/mi', (string) $eventBody, $m)) {
            $summary = $ics_unescape_text($m[1]);
        }

        // DTSTART with TZID parameter.
        $tzid = null;
        $dtstartValue = null;
        if (preg_match('/^DTSTART;TZID=([^:]+):([^\n]*)$/mi', (string) $eventBody, $m)) {
            $tzid = trim((string) $m[1]);
            $dtstartValue = trim((string) $m[2]);
        } elseif (preg_match('/^DTSTART(?:;[^:]+)?:([^\n]*)$/mi', (string) $eventBody, $m)) {
            // DTSTART without timezone (or with parameters we don't recognize).
            $dtstartValue = trim((string) $m[1]);
        }

        if (empty($dtstartValue)) continue;
        $due = $parse_dt($dtstartValue, $tzid);
        if ($due === null) continue;

        $title = $summary !== '' ? $summary : 'Calendar event ' . $counter;
        $items[] = [
            'title' => $title,
            'due' => $due,
            // Default points; frontend uses this to assign stress color.
            'points' => 50,
        ];
        $counter++;
    }

    return $items;
}

// Parse the uploaded schedule based on extension
if ($ext === 'csv') {
    $parsed = parse_schedule_csv($rawContents);
} elseif ($ext === 'json') {
    $parsed = parse_schedule_json($rawContents);
} elseif ($ext === 'ics') {
    $parsed = parse_schedule_ics($rawContents);
} else { // txt
    $parsed = parse_schedule_txt($rawContents);
}

if (!is_array($parsed) || count($parsed) === 0) {
    send_json_response(['success' => false, 'message' => 'Could not parse schedule file. Check the format and try again.'], 422);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

$user_id = (int) $user['id'];

// Ensure deadlines table exists (mirrors seed_demo_data.php behavior)
$schemaPath = __DIR__ . '/../schema/deadlines.sql';
if (file_exists($schemaPath)) {
    $ddl = file_get_contents($schemaPath);
    if ($ddl !== false && $ddl !== '') {
        $conn->multi_query($ddl);
        // Drain any results to keep connection usable
        while ($conn->more_results() && $conn->next_result()) {
            if ($res = $conn->store_result()) {
                $res->free();
            }
        }
    }
}

// Replace existing deadlines for this user with the newly uploaded schedule
$deleteStmt = $conn->prepare('DELETE FROM deadlines WHERE user_id = ?');
if ($deleteStmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error (delete)'], 500);
}
$deleteStmt->bind_param('i', $user_id);
$deleteStmt->execute();
$deleteStmt->close();

// Insert new deadlines
$insertStmt = $conn->prepare('INSERT INTO deadlines (user_id, title, course_code, due_date, color) VALUES (?, ?, ?, ?, ?)');
if ($insertStmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error (insert)'], 500);
}

$courseCode = 'My Schedule';
foreach ($parsed as $row) {
    $title = $row['title'];
    $due = $row['due'];
    $points = (int) $row['points'];
    $color = schedule_points_to_color($points);

    $insertStmt->bind_param('issss', $user_id, $title, $courseCode, $due, $color);
    if (!$insertStmt->execute()) {
        $error = $conn->error;
        $insertStmt->close();
        $conn->close();
        send_json_response([
            'success' => false,
            'message' => 'Failed to save deadlines: ' . $error,
        ], 500);
    }
}

$insertStmt->close();
$conn->close();

send_json_response([
    'success' => true,
    'message' => 'Schedule uploaded successfully.',
    'count' => count($parsed),
], 200);


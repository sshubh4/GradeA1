<?php
/**
 * Save student schedule events from calendar edits.
 * POST JSON body: { "events": [ ... ], "tagPalette": { "userTags": [], "tagColors": {} } }
 * Legacy: bare JSON array of events only.
 */

require_once __DIR__ . '/auth_helper.php';

/**
 * @param mixed $raw
 * @return array{userTags: string[], tagColors: array<string, string>}
 */
function save_student_schedule_sanitize_tag_palette($raw)
{
    $out = ['userTags' => [], 'tagColors' => []];
    if (!is_array($raw)) {
        return $out;
    }
    $tags = $raw['userTags'] ?? null;
    if (is_array($tags)) {
        foreach ($tags as $t) {
            $s = trim((string) $t);
            if ($s !== '' && strlen($s) <= 48) {
                $out['userTags'][] = $s;
            }
        }
        $out['userTags'] = array_values(array_unique($out['userTags']));
        if (count($out['userTags']) > 50) {
            $out['userTags'] = array_slice($out['userTags'], 0, 50);
        }
    }
    $colors = $raw['tagColors'] ?? null;
    if (is_array($colors)) {
        foreach ($colors as $k => $v) {
            $key = trim((string) $k);
            $val = trim((string) $v);
            if ($key === '' || strlen($key) > 48) {
                continue;
            }
            if (!preg_match('/^#[0-9A-Fa-f]{3,8}$/', $val)) {
                continue;
            }
            $out['tagColors'][$key] = $val;
        }
    }

    return $out;
}

/** @param mixed $arr */
function save_student_schedule_is_list($arr)
{
    if (!is_array($arr)) {
        return false;
    }
    if (function_exists('array_is_list')) {
        return array_is_list($arr);
    }
    $i = 0;
    foreach ($arr as $k => $_) {
        if ($k !== $i++) {
            return false;
        }
    }

    return true;
}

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

$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Authentication required'], 401);
}

$role = strtolower($user['role'] ?? 'student');
if ($role !== 'student') {
    send_json_response(['success' => false, 'message' => 'Endpoint restricted to student accounts'], 403);
}

$body = file_get_contents('php://input');
$payload = json_decode($body, true);

if (!is_array($payload)) {
    send_json_response(['success' => false, 'message' => 'Invalid request body'], 400);
}

$events = null;
$tag_palette = ['userTags' => [], 'tagColors' => []];

if (isset($payload['events']) && is_array($payload['events'])) {
    $events = $payload['events'];
    $tag_palette = save_student_schedule_sanitize_tag_palette($payload['tagPalette'] ?? null);
} elseif (save_student_schedule_is_list($payload)) {
    $events = $payload;
} else {
    send_json_response(['success' => false, 'message' => 'Invalid request body'], 400);
}

$jsonContents = json_encode(
    ['events' => $events, 'tagPalette' => $tag_palette],
    JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE
);

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

$user_id = (int) $user['id'];

$schemaPath = __DIR__ . '/../schema/student_schedules.sql';
if (file_exists($schemaPath)) {
    $ddl = file_get_contents($schemaPath);
    if ($ddl !== false && $ddl !== '') {
        $conn->multi_query($ddl);
        while ($conn->more_results() && $conn->next_result()) {
            if ($res = $conn->store_result()) $res->free();
        }
    }
}

$del = $conn->prepare('DELETE FROM student_schedules WHERE user_id = ?');
if ($del) { $del->bind_param('i', $user_id); $del->execute(); $del->close(); }

if (count($events) === 0) {
    $conn->close();
    send_json_response(['success' => true, 'message' => 'Schedule deleted'], 200);
}

$filename = 'calendar-edits.json';
$ext = 'json';

$stmt = $conn->prepare(
    'INSERT INTO student_schedules (user_id, original_filename, file_type, file_contents) VALUES (?, ?, ?, ?)'
);
if ($stmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}

$stmt->bind_param('isss', $user_id, $filename, $ext, $jsonContents);
if (!$stmt->execute()) {
    $stmt->close();
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}
$stmt->close();
$conn->close();

send_json_response(['success' => true, 'message' => 'Schedule saved'], 200);

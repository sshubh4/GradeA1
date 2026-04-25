<?php
/**
 * Weekly stress forecast — deadlines grouped by weekday (Mon–Sun) for the authenticated user.
 * GET forecast/week.php?week_offset=0   (optional; 0 = current week, -1 = previous, etc.)
 */

require_once __DIR__ . '/../auth_helper.php';
require_once __DIR__ . '/../../includes/forecast_helpers.php';

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header('Access-Control-Allow-Origin: ' . get_cors_origin());
    header('Access-Control-Allow-Methods: GET, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Max-Age: 86400');
    http_response_code(200);
    exit;
}

header('Access-Control-Allow-Origin: ' . get_cors_origin());
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: ');

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Unauthorized'], 401);
}

$week_offset = isset($_GET['week_offset']) ? (int) $_GET['week_offset'] : 0;

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

$user_id = (int) $user['id'];

list($rows, $has_event_kind) = forecast_deadline_rows_for_user_week($conn, $user_id, $week_offset, $user);

$labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
$buckets = array_fill(0, 7, []);

foreach ($rows as $row) {
    $dt = new DateTime($row['due_date']);
    $idx = forecast_weekday_index_monday_first($dt);
    if ($idx < 0 || $idx > 6) {
        continue;
    }
    $buckets[$idx][] = forecast_item_payload($row, $has_event_kind);
}

$conn->close();

$days = [];
foreach ($labels as $i => $label) {
    $days[] = [
        'day' => $label,
        'items' => $buckets[$i],
    ];
}

send_json_response([
    'success' => true,
    'week_offset' => $week_offset,
    'days' => $days,
], 200);

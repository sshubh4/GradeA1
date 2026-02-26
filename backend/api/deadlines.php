<?php
/**
 * Deadlines API Endpoint
 * Returns upcoming deadlines for the authenticated user
 */

require_once __DIR__ . '/auth_helper.php';

// Handle CORS preflight requests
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
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Unauthorized'], 401);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

$user_id = (int) $user['id'];
$stmt = $conn->prepare("SELECT id, title, course_code, due_date, color FROM deadlines WHERE user_id = ? ORDER BY due_date ASC");
if ($stmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}

$stmt->bind_param("i", $user_id);
$stmt->execute();
$result = $stmt->get_result();

$deadlines = [];
while ($row = $result->fetch_assoc()) {
    $dt = new DateTime($row['due_date']);
    $date_formatted = $dt->format('M j') . ' · ' . $dt->format('g:i A');
    $deadlines[] = [
        'id' => (int) $row['id'],
        'title' => $row['title'],
        'course' => $row['course_code'],
        'date' => $date_formatted,
        'color' => $row['color']
    ];
}

$stmt->close();
$conn->close();

send_json_response(['success' => true, 'deadlines' => $deadlines], 200);

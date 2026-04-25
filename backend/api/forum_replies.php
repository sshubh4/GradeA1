<?php
/**
 * Forum replies — create a reply on an existing post.
 *
 * POST JSON { course_id, post_id, body }
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/forum_common.php';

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
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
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

forum_posts_ensure_table($conn);
forum_replies_ensure_table($conn);
if (!forum_posts_table_exists($conn) || !forum_replies_table_exists($conn)) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Forum replies unavailable'], 503);
}

$raw = file_get_contents('php://input');
$data = json_decode($raw, true);
if (!is_array($data)) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Invalid JSON'], 400);
}

$courseId = isset($data['course_id']) ? (int) $data['course_id'] : 0;
$postId = isset($data['post_id']) ? (int) $data['post_id'] : 0;
$body = isset($data['body']) ? trim((string) $data['body']) : '';
$char_len = function (string $value): int {
    return function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value);
};
$bodyLen = $char_len($body);

if ($courseId < 1) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Invalid course_id'], 400);
}
if ($postId < 1) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Invalid post_id'], 400);
}
if ($bodyLen < 2) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Reply must be at least 2 characters'], 422);
}
if ($bodyLen > 2000) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Reply must be 2000 characters or fewer'], 422);
}

$userId = (int) $user['id'];
$row = forum_fetch_user_course_row($conn, $userId, $courseId);
if ($row === null) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Course not found'], 404);
}

$canonicalId = forum_resolve_canonical_course_id($conn, $userId, $row, $user);
if ($canonicalId === null || $canonicalId < 1) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Course not found'], 404);
}

$postStmt = $conn->prepare('SELECT id FROM forum_posts WHERE id = ? AND course_id = ? LIMIT 1');
if ($postStmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}
$postStmt->bind_param('ii', $postId, $canonicalId);
$postStmt->execute();
$postExists = $postStmt->get_result()->fetch_assoc();
$postStmt->close();
if (!$postExists) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Post not found'], 404);
}

$stmt = $conn->prepare('INSERT INTO forum_replies (post_id, user_id, body) VALUES (?, ?, ?)');
if ($stmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error'], 500);
}
$stmt->bind_param('iis', $postId, $userId, $body);
if (!$stmt->execute()) {
    $stmt->close();
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Could not create reply'], 500);
}
$newId = (int) $conn->insert_id;
$stmt->close();
$conn->close();

send_json_response([
    'success' => true,
    'reply' => [
        'id' => $newId,
        'body' => $body,
        'author_name' => forum_user_display_name($user),
        'author_role' => forum_user_display_role($user),
        'created_at' => gmdate('c'),
    ],
], 201);

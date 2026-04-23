<?php
/**
 * Create forum post (task / curl test entry point).
 * Accepts JSON: course_id, title, content (alias: body).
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
    send_json_response(['success' => false, 'message' => 'Unauthorized', 'error' => 'Unauthorized'], 401);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

forum_posts_ensure_table($conn);
if (!forum_posts_table_exists($conn)) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Forum table unavailable'], 503);
}

$raw = file_get_contents('php://input');
$data = json_decode($raw, true);
if (!is_array($data)) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Invalid JSON', 'error' => 'Invalid JSON'], 400);
}

$courseId = isset($data['course_id']) ? (int) $data['course_id'] : 0;
if ($courseId < 1) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Invalid course_id', 'error' => 'Invalid course_id'], 400);
}

$title = isset($data['title']) ? trim((string) $data['title']) : '';
if ($title === '') {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Post title is required', 'error' => 'Post title is required'], 400);
}

$bodyRaw = '';
if (isset($data['content'])) {
    $bodyRaw = (string) $data['content'];
} elseif (isset($data['body'])) {
    $bodyRaw = (string) $data['body'];
}
$body = trim($bodyRaw);
if ($body === '') {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Post content cannot be blank', 'error' => 'Post content cannot be blank'], 400);
}

if (preg_match('/[<>]/', $title) || preg_match('/<\s*script/i', $title) || preg_match('/[<>]/', $body) || preg_match('/<\s*script/i', $body)) {
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => 'HTML tags and script content are not allowed in forum posts',
        'error' => 'HTML tags and script content are not allowed in forum posts',
    ], 400);
}

$userId = (int) $user['id'];
$anyCourse = forum_fetch_course_row_any_owner($conn, $courseId);
$row = forum_fetch_user_course_row($conn, $userId, $courseId);

if ($anyCourse === null) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Course not found', 'error' => 'Course not found'], 404);
}
if ($row === null) {
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => 'You do not have access to this course',
        'error' => 'You do not have access to this course',
    ], 403);
}

$canonicalId = forum_resolve_canonical_course_id($conn, $userId, $row, $user);
if ($canonicalId === null || $canonicalId < 1) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Course not found', 'error' => 'Course not found'], 404);
}

if (strlen($title) > 120) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Title must be 120 characters or fewer', 'error' => 'Title must be 120 characters or fewer'], 422);
}
if (strlen($body) > 5000) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Post content must be 5000 characters or fewer', 'error' => 'Post content must be 5000 characters or fewer'], 422);
}

$stmt = $conn->prepare('INSERT INTO forum_posts (course_id, user_id, title, body) VALUES (?, ?, ?, ?)');
if ($stmt === false) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Database error', 'error' => 'Database error'], 500);
}
$stmt->bind_param('iiss', $canonicalId, $userId, $title, $body);
if (!$stmt->execute()) {
    $stmt->close();
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Could not create post', 'error' => 'Could not create post'], 500);
}
$newId = (int) $conn->insert_id;
$stmt->close();
$conn->close();

$titleOut = htmlspecialchars($title, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
$contentOut = htmlspecialchars($body, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

send_json_response([
    'success' => true,
    'message' => 'Post created successfully',
    'post' => [
        'id' => $newId,
        'title' => $titleOut,
        'content' => $contentOut,
        'course_id' => $canonicalId,
    ],
], 201);

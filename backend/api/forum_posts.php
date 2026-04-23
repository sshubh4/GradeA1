<?php
/**
 * Course discussion forum — GET list, POST new post.
 * Frontend: frontend/src/pages/ForumPage.jsx
 *
 * Posts are stored on the canonical instructor course row so roster students
 * and the instructor share one thread.
 *
 * GET  ?course_id=<int>
 * POST JSON { course_id, title, body }
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/forum_common.php';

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
header('Access-Control-Allow-Headers: Content-Type');
header('Content-Type: application/json; charset=utf-8');

$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Unauthorized'], 401);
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
forum_replies_ensure_table($conn);

$userId = (int) $user['id'];
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $rawId = isset($_GET['course_id']) ? $_GET['course_id'] : '';
    if ($rawId === '' || !ctype_digit((string) $rawId)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid course_id'], 400);
    }
    $courseId = (int) $rawId;
    if ($courseId < 1) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid course_id'], 400);
    }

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

    $roleFrag = forum_author_role_sql_fragment($conn, 'u');
    $sql = 'SELECT fp.id, fp.title, fp.body, fp.created_at,
                   COALESCE(NULLIF(TRIM(u.username), \'\'), u.email, \'Unknown\') AS author_name,
                   (' . $roleFrag . ') AS author_role
            FROM forum_posts fp
            INNER JOIN users u ON u.id = fp.user_id
            WHERE fp.course_id = ?
            ORDER BY fp.created_at DESC, fp.id DESC';
    $stmt = $conn->prepare($sql);
    if ($stmt === false) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $stmt->bind_param('i', $canonicalId);
    $stmt->execute();
    $result = $stmt->get_result();
    $posts = [];
    $postIds = [];
    while ($r = $result->fetch_assoc()) {
        $postId = (int) $r['id'];
        $posts[] = [
            'id' => $postId,
            'title' => $r['title'],
            'body' => $r['body'],
            'author_name' => $r['author_name'],
            'author_role' => isset($r['author_role']) && $r['author_role'] === 'instructor' ? 'instructor' : 'student',
            'created_at' => forum_timestamp_to_iso($r['created_at'] ?? null),
            'replies' => [],
        ];
        $postIds[] = $postId;
    }
    $stmt->close();

    if (!empty($postIds) && forum_replies_table_exists($conn)) {
        $placeholders = implode(', ', array_fill(0, count($postIds), '?'));
        $replySql = 'SELECT fr.id, fr.post_id, fr.body, fr.created_at,
                            COALESCE(NULLIF(TRIM(u.username), \'\'), u.email, \'Unknown\') AS author_name,
                            (' . $roleFrag . ') AS author_role
                     FROM forum_replies fr
                     INNER JOIN users u ON u.id = fr.user_id
                     WHERE fr.post_id IN (' . $placeholders . ')
                     ORDER BY fr.created_at DESC, fr.id DESC';
        $replyStmt = $conn->prepare($replySql);
        if ($replyStmt !== false) {
            $types = str_repeat('i', count($postIds));
            $params = [$types];
            foreach ($postIds as $idx => $id) {
                $params[] = &$postIds[$idx];
            }
            call_user_func_array([$replyStmt, 'bind_param'], $params);
            $replyStmt->execute();
            $replyResult = $replyStmt->get_result();
            $repliesByPost = [];
            while ($reply = $replyResult->fetch_assoc()) {
                $replyPostId = (int) $reply['post_id'];
                if (!isset($repliesByPost[$replyPostId])) {
                    $repliesByPost[$replyPostId] = [];
                }
                $repliesByPost[$replyPostId][] = [
                    'id' => (int) $reply['id'],
                    'body' => $reply['body'],
                    'author_name' => $reply['author_name'],
                    'author_role' => isset($reply['author_role']) && $reply['author_role'] === 'instructor' ? 'instructor' : 'student',
                    'created_at' => forum_timestamp_to_iso($reply['created_at'] ?? null),
                ];
            }
            $replyStmt->close();

            foreach ($posts as $idx => $post) {
                $posts[$idx]['replies'] = $repliesByPost[$post['id']] ?? [];
            }
        }
    }

    $conn->close();
    send_json_response(['success' => true, 'posts' => $posts], 200);
}

if ($method === 'POST') {
    $raw = file_get_contents('php://input');
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid JSON'], 400);
    }

    $courseId = isset($data['course_id']) ? (int) $data['course_id'] : 0;
    if ($courseId < 1) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid course_id'], 400);
    }

    $title = isset($data['title']) ? trim((string) $data['title']) : '';
    $body = '';
    if (isset($data['body'])) {
        $body = trim((string) $data['body']);
    } elseif (isset($data['content'])) {
        $body = trim((string) $data['content']);
    }

$char_len = function (string $value): int {
    return function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value);
};
$titleLen = $char_len($title);
$bodyLen = $char_len($body);

if ($titleLen < 3) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Title must be at least 3 characters'], 422);
    }
if ($titleLen > 120) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Title must be 120 characters or fewer'], 422);
    }
if ($bodyLen < 10) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Post content must be at least 10 characters'], 422);
    }
if ($bodyLen > 5000) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Post content must be 5000 characters or fewer'], 422);
    }
    if (preg_match('/[<>]/', $title) || preg_match('/<\s*script/i', $title) || preg_match('/[<>]/', $body) || preg_match('/<\s*script/i', $body)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'HTML tags and script content are not allowed in forum posts'], 422);
    }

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

    $stmt = $conn->prepare('INSERT INTO forum_posts (course_id, user_id, title, body) VALUES (?, ?, ?, ?)');
    if ($stmt === false) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $stmt->bind_param('iiss', $canonicalId, $userId, $title, $body);
    if (!$stmt->execute()) {
        $stmt->close();
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Could not create post'], 500);
    }
    $newId = (int) $conn->insert_id;
    $stmt->close();

    $conn->close();
    send_json_response([
        'success' => true,
        'post' => [
            'id' => $newId,
            'title' => $title,
            'body' => $body,
            'author_name' => forum_user_display_name($user),
            'author_role' => forum_user_display_role($user),
            'created_at' => gmdate('c'),
            'replies' => [],
        ],
    ], 201);
}

$conn->close();
send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);

<?php
/**
 * Course discussion forum — GET list, POST new post.
 * Frontend: frontend/src/pages/ForumPage.jsx
 *
 * GET  ?course_id=<int>
 * POST JSON { course_id, title, body }
 */
require_once __DIR__ . '/auth_helper.php';
 * Forum posts — list and create for a course the user can access.
 * Posts are stored on the canonical instructor course row so roster students
 * and the instructor share one thread.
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

$userId = (int) $user['id'];

function forum_table_exists(mysqli $conn) {
    $r = $conn->query("SHOW TABLES LIKE 'course_forum_posts'");
    return $r && $r->num_rows > 0;
}

/** Same rule as course.php — row in courses for this user */
function forum_user_owns_course(mysqli $conn, $courseId, $uid) {
    $stmt = $conn->prepare('SELECT id FROM courses WHERE id = ? AND user_id = ? LIMIT 1');
    if ($stmt === false) {
        return false;
    }
    $stmt->bind_param('ii', $courseId, $uid);
    $stmt->execute();
    $ok = (bool) $stmt->get_result()->fetch_assoc();
    $stmt->close();
    return $ok;
}

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $courseId = isset($_GET['course_id']) ? (int) $_GET['course_id'] : 0;
    if ($courseId < 1) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Missing or invalid course_id'], 400);
    }
    if (!forum_user_owns_course($conn, $courseId, $userId)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Course not found'], 404);
    }
    if (!forum_table_exists($conn)) {
        $conn->close();
        send_json_response(['success' => true, 'posts' => [], 'message' => 'Forum table not installed — run backend/schema/migrate_forum_posts.sql'], 200);
    }
    $stmt = $conn->prepare(
        'SELECT p.id, p.title, p.body, p.created_at, COALESCE(NULLIF(TRIM(u.username), \'\'), u.email) AS author_name
         FROM course_forum_posts p
         INNER JOIN users u ON u.id = p.author_user_id
         WHERE p.course_id = ?
         ORDER BY p.created_at DESC'
    );
forum_posts_ensure_table($conn);
if (!forum_posts_table_exists($conn)) {
    $conn->close();
    send_json_response(['success' => false, 'message' => 'Forum table unavailable'], 503);
}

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

    $sql = 'SELECT fp.id, fp.title, fp.body, fp.created_at,
                   COALESCE(NULLIF(TRIM(u.username), \'\'), u.email, \'Unknown\') AS author_name
            FROM forum_posts fp
            INNER JOIN users u ON u.id = fp.user_id
            WHERE fp.course_id = ?
            ORDER BY fp.created_at DESC, fp.id DESC';
    $stmt = $conn->prepare($sql);
    if ($stmt === false) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $stmt->bind_param('i', $courseId);
    $stmt->execute();
    $res = $stmt->get_result();
    $posts = [];
    while ($row = $res->fetch_assoc()) {
        $posts[] = [
            'id' => (int) $row['id'],
            'title' => $row['title'],
            'body' => $row['body'],
            'created_at' => $row['created_at'],
            'author_name' => $row['author_name'] ?: 'Unknown',
    $stmt->bind_param('i', $canonicalId);
    $stmt->execute();
    $result = $stmt->get_result();
    $posts = [];
    while ($r = $result->fetch_assoc()) {
        $ts = $r['created_at'] ?? null;
        $iso = null;
        if ($ts !== null) {
            $t = strtotime((string) $ts);
            $iso = $t !== false ? gmdate('c', $t) : (string) $ts;
        }
        $posts[] = [
            'id' => (int) $r['id'],
            'title' => $r['title'],
            'body' => $r['body'],
            'author_name' => $r['author_name'],
            'created_at' => $iso,
        ];
    }
    $stmt->close();
    $conn->close();
    send_json_response(['success' => true, 'posts' => $posts], 200);
}

if ($method === 'POST') {
    if (!forum_table_exists($conn)) {
        $conn->close();
        send_json_response([
            'success' => false,
            'message' => 'Forum table not installed. Run: mysql ... < backend/schema/migrate_forum_posts.sql',
        ], 503);
    }
    echo json_encode(['posts' => $posts]);
    exit;
}

if ($method === 'POST') {
    $raw = file_get_contents('php://input');
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid JSON'], 400);
    }
    $courseId = isset($data['course_id']) ? (int) $data['course_id'] : 0;
    $title = isset($data['title']) ? trim((string) $data['title']) : '';
    $body = isset($data['body']) ? trim((string) $data['body']) : '';
    if ($courseId < 1) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid course_id'], 400);
    }
    if (strlen($title) < 3 || strlen($title) > 120) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Title must be 3–120 characters'], 400);
    }
    if (strlen($body) < 10 || strlen($body) > 5000) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Body must be 10–5000 characters'], 400);
    }
    if (!forum_user_owns_course($conn, $courseId, $userId)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Course not found'], 404);
    }
    $stmt = $conn->prepare(
        'INSERT INTO course_forum_posts (course_id, author_user_id, title, body) VALUES (?, ?, ?, ?)'
    );
    $title = isset($data['title']) ? trim((string) $data['title']) : '';
    $body = '';
    if (isset($data['body'])) {
        $body = trim((string) $data['body']);
    } elseif (isset($data['content'])) {
        $body = trim((string) $data['content']);
    }
    if (strlen($title) < 3) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Title must be at least 3 characters'], 422);
    }
    if (strlen($title) > 120) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Title must be 120 characters or fewer'], 422);
    }
    if (strlen($body) < 10) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Post content must be at least 10 characters'], 422);
    }
    if (strlen($body) > 5000) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Post content must be 5000 characters or fewer'], 422);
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
    $stmt->bind_param('iiss', $courseId, $userId, $title, $body);
    if (!$stmt->execute()) {
        $stmt->close();
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Could not save post'], 500);
    $stmt->bind_param('iiss', $canonicalId, $userId, $title, $body);
    if (!$stmt->execute()) {
        $stmt->close();
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Could not create post'], 500);
    }
    $newId = (int) $conn->insert_id;
    $stmt->close();

    $author = '';
    $au = $conn->prepare('SELECT COALESCE(NULLIF(TRIM(username), \'\'), email) AS nm FROM users WHERE id = ? LIMIT 1');
    if ($au) {
        $au->bind_param('i', $userId);
        $au->execute();
        $ar = $au->get_result()->fetch_assoc();
        $author = $ar['nm'] ?? '';
        $au->close();
    }
    $author = trim((string) ($user['username'] ?? ''));
    if ($author === '') {
        $author = (string) ($user['email'] ?? 'Unknown');
    }

    $conn->close();
    send_json_response([
        'success' => true,
        'post' => [
            'id' => $newId,
            'title' => $title,
            'body' => $body,
            'author_name' => $author ?: 'Unknown',
            'author_name' => $author,
            'created_at' => gmdate('c'),
        ],
    ], 201);
}

$conn->close();
send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);

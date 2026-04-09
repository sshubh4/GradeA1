<?php
/**
 * Register API - Create new user account (student or instructor)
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
header('Content-Type: application/json');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    echo json_encode(['ok' => false, 'error' => 'Method not allowed']);
    http_response_code(405);
    exit;
}

$raw = file_get_contents('php://input');
$data = json_decode($raw, true);
if (!is_array($data)) {
    $data = [];
}

$username = isset($data['username']) ? trim((string) $data['username']) : '';
$email = isset($data['email']) ? trim((string) $data['email']) : '';
$password = isset($data['password']) ? (string) $data['password'] : '';

$requested = isset($data['role']) ? strtolower(trim((string) $data['role'])) : 'student';
$role = ($requested === 'instructor') ? 'instructor' : 'student';

if ($username === '' || $email === '' || $password === '') {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Name, email, and password are required']);
    exit;
}

if (strlen($username) < 2 || strlen($username) > 50) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'Name must be 2–50 characters']);
    exit;
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'Invalid email format']);
    exit;
}

$email_lower = strtolower($email);

if (!preg_match('/\.edu$/', $email_lower)) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'Only .edu email addresses are allowed']);
    exit;
}

if (strlen($password) < 8) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'Password must be at least 8 characters']);
    exit;
}

if ($role === 'instructor') {
    // UI label is "Faculty ID"; accept facultyId (preferred) or legacy instructorId
    $faculty_id = '';
    if (isset($data['facultyId'])) {
        $faculty_id = trim((string) $data['facultyId']);
    }
    if ($faculty_id === '' && isset($data['instructorId'])) {
        $faculty_id = trim((string) $data['instructorId']);
    }
    if ($faculty_id === '') {
        http_response_code(422);
        echo json_encode(['ok' => false, 'error' => 'Faculty ID is required for instructor accounts']);
        exit;
    }
}

$conn = get_db_connection();
if ($conn === null) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Database connection failed']);
    exit;
}

$stmt = $conn->prepare('SELECT id FROM users WHERE email = ?');
$stmt->bind_param('s', $email_lower);
$stmt->execute();
if ($stmt->get_result()->num_rows > 0) {
    $stmt->close();
    $conn->close();
    http_response_code(409);
    echo json_encode(['ok' => false, 'error' => 'An account with this email already exists']);
    exit;
}
$stmt->close();

$password_hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);
if ($password_hash === false) {
    $conn->close();
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Server error']);
    exit;
}

$has_role = false;
$role_col = $conn->query("SHOW COLUMNS FROM users LIKE 'role'");
if ($role_col && $role_col->num_rows > 0) {
    $has_role = true;
}

$insert_sql = $has_role
    ? 'INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)'
    : 'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)';

$stmt = $conn->prepare($insert_sql);
if (!$stmt) {
    $conn->close();
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Server error']);
    exit;
}

if ($has_role) {
    $stmt->bind_param('ssss', $username, $email_lower, $password_hash, $role);
} else {
    $stmt->bind_param('sss', $username, $email_lower, $password_hash);
}

if (!$stmt->execute()) {
    if ($conn->errno === 1062) {
        $dup_err = strtolower((string) $conn->error);
        $stmt->close();
        $conn->close();
        http_response_code(409);
        if (strpos($dup_err, 'username') !== false) {
            echo json_encode([
                'ok' => false,
                'error' => 'Server schema still enforces unique names. Ask admin to run migrate_users_username_nonunique.sql',
            ]);
        } else {
            echo json_encode(['ok' => false, 'error' => 'An account with this email already exists']);
        }
        exit;
    }
    $stmt->close();
    $conn->close();
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Could not create account']);
    exit;
}

$userId = $conn->insert_id;
$stmt->close();
$conn->close();

http_response_code(201);
echo json_encode([
    'ok' => true,
    'userId' => (int) $userId,
    'message' => 'Account created successfully. You can now sign in.',
]);




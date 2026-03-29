<?php
// Create account endpoint (register)
// - Accepts JSON or form-encoded POST
// - Inserts into `users` table with a hashed password

error_reporting(0);
ini_set('display_errors', 0);
mysqli_report(MYSQLI_REPORT_OFF);

require_once __DIR__ . '/../includes/db_connect.php';

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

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
$raw_role = isset($data['role']) ? strtolower(trim((string) $data['role'])) : 'student';
$role = ($raw_role === 'instructor') ? 'instructor' : 'student';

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

if (strlen($password) < 8) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'Password must be at least 8 characters']);
    exit;
}

// Use shared connection helper
$conn = api_db_connect();

// Uniqueness for signup: email only. Same display name with a different email must be allowed.
$chk = $conn->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
if (!$chk) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Server error']);
    exit;
}
$chk->bind_param('s', $email);
$chk->execute();
if ($chk->get_result()->fetch_assoc()) {
    $chk->close();
    $conn->close();
    http_response_code(409);
    echo json_encode(['ok' => false, 'error' => 'Email already exists']);
    exit;
}
$chk->close();

$password_hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);
if ($password_hash === false) {
    $conn->close();
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Server error']);
    exit;
}

// If the DB still has UNIQUE(username), retry with a disambiguated username until insert succeeds.
$baseUsername = $username;
$tryUsername = $baseUsername;
$insertedId = null;
$maxAttempts = 12;

for ($attempt = 0; $attempt < $maxAttempts; $attempt++) {
    $stmt = $conn->prepare('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)');
    if (!$stmt) {
        http_response_code(500);
        echo json_encode(['ok' => false, 'error' => 'Server error']);
        exit;
    }

    $stmt->bind_param('sss', $tryUsername, $email, $password_hash);

    if ($stmt->execute()) {
        $insertedId = (int) $stmt->insert_id;
        $stmt->close();
        break;
    }

    $errno = $conn->errno;
    $stmt->close();

    if ($errno === 1062) {
        // Concurrent duplicate email
        $chk2 = $conn->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
        if ($chk2) {
            $chk2->bind_param('s', $email);
            $chk2->execute();
            if ($chk2->get_result()->fetch_assoc()) {
                $chk2->close();
                $conn->close();
                http_response_code(409);
                echo json_encode(['ok' => false, 'error' => 'Email already exists']);
                exit;
            }
            $chk2->close();
        }
        // Duplicate username: use a unique suffix (until migrate_users_allow_duplicate_username.sql is applied)
        $tryUsername = $baseUsername . '_' . bin2hex(random_bytes(3));
        continue;
    }

    $conn->close();
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Could not create account']);
    exit;
}

if ($insertedId === null) {
    $conn->close();
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Could not create account']);
    exit;
}

$conn->close();

http_response_code(201);
$out = [
    'ok' => true,
    'userId' => $insertedId,
];
if ($tryUsername !== $baseUsername) {
    $out['username'] = $tryUsername;
}
echo json_encode($out);


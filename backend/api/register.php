<?php
// Create account endpoint (register)
// - Accepts JSON or form-encoded POST
// - Inserts into `users` table with a hashed password

error_reporting(0);
ini_set('display_errors', 0);
mysqli_report(MYSQLI_REPORT_OFF);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Method not allowed']);
    exit;
}

$raw = file_get_contents('php://input');
$data = json_decode($raw, true);
if (!is_array($data)) {
    $data = $_POST;
}

$username = isset($data['username']) ? trim((string)$data['username']) : '';
$email = isset($data['email']) ? trim((string)$data['email']) : '';
$password = isset($data['password']) ? (string)$data['password'] : '';

if ($username === '' || $email === '' || $password === '') {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Missing username, email, or password']);
    exit;
}

if (strlen($username) < 3 || strlen($username) > 50) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'Username must be 3-50 characters']);
    exit;
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'Invalid email']);
    exit;
}

if (strlen($password) < 8) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'Password must be at least 8 characters']);
    exit;
}

// Match DB connection style used elsewhere in this project (hostname-based config)
$hostname = gethostname();

if (strpos($hostname, 'aptitude') !== false || strpos($hostname, 'cattle') !== false) {
    $host = 'localhost';
    $user = 'murray87';
    $pass = '50468158';
    $db_name = 'cse442_2026_spring_team_b_db';
} else {
    $host = 'localhost';
    $user = 'root';
    $pass = 'root';
    $db_name = 'cse442_2026_spring_team_b_db';
}

$conn = @new mysqli($host, $user, $pass, $db_name);
if ($conn->connect_error) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Connection failed']);
    exit;
}

$password_hash = password_hash($password, PASSWORD_DEFAULT);
if ($password_hash === false) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Server error']);
    exit;
}

// Insert; rely on UNIQUE(email) and UNIQUE(username) in schema.
$stmt = $conn->prepare('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)');
if (!$stmt) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Server error']);
    exit;
}

$stmt->bind_param('sss', $username, $email, $password_hash);

if (!$stmt->execute()) {
    // 1062 = duplicate key (email or username already exists)
    if ($conn->errno === 1062) {
        http_response_code(409);
        echo json_encode(['ok' => false, 'error' => 'Username or email already exists']);
        exit;
    }

    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Could not create account']);
    exit;
}

http_response_code(201);
echo json_encode([
    'ok' => true,
    'userId' => $stmt->insert_id,
]);




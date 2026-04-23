<?php
/**
 * Login API Endpoint
 * Handles user authentication and sets HttpOnly cookie with auth_token
 */

require_once __DIR__ . '/auth_helper.php';

// Handle CORS preflight requests
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header('Access-Control-Allow-Origin: ' . get_cors_origin());
    header('Access-Control-Allow-Methods: POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Max-Age: 86400'); // 24 hours
    http_response_code(200);
    exit;
}

// Set CORS headers for actual requests
header('Access-Control-Allow-Origin: ' . get_cors_origin());
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

// Only allow POST requests
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    send_json_response([
        'success' => false,
        'message' => 'Method not allowed'
    ], 405);
}

// Get JSON input
$input = json_decode(file_get_contents('php://input'), true);

// Validate input
if (!isset($input['email']) || !isset($input['password'])) {
    send_json_response([
        'success' => false,
        'message' => 'Email and password are required'
    ], 400);
}

$email = strtolower(trim($input['email']));
$password = $input['password'];

// Validate email format
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    send_json_response([
        'success' => false,
        'message' => 'Invalid email format'
    ], 400);
}

// Validate email length (max 255 characters)
if (strlen($email) > 255) {
    send_json_response([
        'success' => false,
        'message' => 'Email is too long'
    ], 400);
}

// Get database connection
$conn = get_db_connection();
if ($conn === null) {
    send_json_response([
        'success' => false,
        'message' => 'Database connection failed'
    ], 500);
}

// Find user by email (include role when column exists)
$cols_role = $conn->query("SHOW COLUMNS FROM users LIKE 'role'");
$has_role_col = $cols_role && $cols_role->num_rows > 0;
$select_user = $has_role_col
    ? "SELECT id, username, email, password_hash, COALESCE(role, 'student') AS role FROM users WHERE email = ?"
    : "SELECT id, username, email, password_hash FROM users WHERE email = ?";
$stmt = $conn->prepare($select_user);
if ($stmt === false) {
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => 'Database error'
    ], 500);
}

$stmt->bind_param("s", $email);
$stmt->execute();
$result = $stmt->get_result();

// Generic error message to prevent user enumeration
$error_message = 'Invalid email or password';

if ($result->num_rows === 0) {
    $stmt->close();
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => $error_message
    ], 401);
}

$user = $result->fetch_assoc();
$stmt->close();

// Verify password
if (!password_verify($password, $user['password_hash'])) {
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => $error_message
    ], 401);
}

// Generate authentication token
$auth_token = generate_auth_token();

// Store token in database with NO expiry (session ends only on explicit logout).
if (!set_auth_token($user['id'], $auth_token)) {
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => 'Failed to create session'
    ], 500);
}

$conn->close();

// Determine if we're on HTTPS (for Secure cookie flag)
$is_secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || 
              $_SERVER['SERVER_PORT'] == 443 ||
              (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https');

// Set HttpOnly cookie with auth token.
// Long-lived (10 years) so the browser keeps the session until the user clicks
// Logout, which clears both the DB token and the cookie.
$expires = time() + (10 * 365 * 24 * 60 * 60);
$cookie_path = (strpos(gethostname(), 'aptitude') !== false || strpos(gethostname(), 'cattle') !== false)
    ? '/CSE442/2026-Spring/cse-442b/'
    : '/'; // Localhost: use root path
// PHP 7.3+ array format for SameSite (ensures cookie sent with same-site API requests)
setcookie('auth_token', $auth_token, [
    'expires' => $expires,
    'path' => $cookie_path,
    'domain' => '',
    'secure' => $is_secure,
    'httponly' => true,
    'samesite' => 'Lax'
]);

// Return success response
$user_out = [
    'id' => $user['id'],
    'username' => $user['username'],
    'email' => $user['email'],
];
if ($has_role_col) {
    $user_out['role'] = $user['role'] ?? 'student';
}
send_json_response([
    'success' => true,
    'message' => 'Login successful',
    'user' => $user_out
], 200);
?>

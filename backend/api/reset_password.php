<?php
/**
 * Reset Password API Endpoint
 * Accepts token and new_password, validates token, updates password and clears token.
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
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    send_json_response([
        'success' => false,
        'message' => 'Method not allowed'
    ], 405);
}

$input = json_decode(file_get_contents('php://input'), true);
$token = isset($input['token']) ? trim($input['token']) : '';
$new_password = isset($input['new_password']) ? $input['new_password'] : '';

if ($token === '') {
    send_json_response([
        'success' => false,
        'message' => 'Reset token is required.'
    ], 400);
}

if ($new_password === '' || strlen($new_password) < 8) {
    send_json_response([
        'success' => false,
        'message' => 'Password must be at least 8 characters.'
    ], 400);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response([
        'success' => false,
        'message' => 'Database connection failed.'
    ], 500);
}

$stmt = $conn->prepare("SELECT id FROM users WHERE password_reset_token = ? AND password_reset_expires > NOW()");
if ($stmt === false) {
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => 'Database error.'
    ], 500);
}

$stmt->bind_param("s", $token);
$stmt->execute();
$result = $stmt->get_result();

if ($result->num_rows === 0) {
    $stmt->close();
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => 'Invalid or expired reset link. Please request a new password reset.'
    ], 401);
}

$user = $result->fetch_assoc();
$stmt->close();

$hash = password_hash($new_password, PASSWORD_BCRYPT);
$clear = $conn->prepare("UPDATE users SET password_hash = ?, password_reset_token = NULL, password_reset_expires = NULL WHERE id = ?");
if ($clear === false || !$clear->bind_param("si", $hash, $user['id']) || !$clear->execute()) {
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => 'Failed to update password.'
    ], 500);
}

$clear->close();
$conn->close();

send_json_response([
    'success' => true,
    'message' => 'Password has been reset. You can now log in with your new password.'
], 200);

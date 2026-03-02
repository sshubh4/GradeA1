<?php
/**
 * Forgot Password API Endpoint
 * Accepts email, generates a reset token if user exists. Returns whether the account exists so the UI can show the appropriate message.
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
$email = isset($input['email']) ? trim($input['email']) : '';

if ($email === '') {
    send_json_response([
        'success' => false,
        'message' => 'Email is required.'
    ], 400);
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    send_json_response([
        'success' => false,
        'message' => 'Invalid email format.'
    ], 400);
}

if (strlen($email) > 255) {
    send_json_response([
        'success' => false,
        'message' => 'Email is too long.'
    ], 400);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response([
        'success' => false,
        'message' => 'Database connection failed.'
    ], 500);
}

$stmt = $conn->prepare("SELECT id FROM users WHERE email = ?");
if ($stmt === false) {
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => 'Database error.'
    ], 500);
}

$stmt->bind_param("s", $email);
$stmt->execute();
$result = $stmt->get_result();

if ($result->num_rows === 0) {
    $stmt->close();
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => 'Email does not exist'
    ], 200);
}

$user = $result->fetch_assoc();
$token = generate_reset_token();
$expires = date('Y-m-d H:i:s', strtotime('+1 hour'));

$update = $conn->prepare("UPDATE users SET password_reset_token = ?, password_reset_expires = ? WHERE id = ?");
if ($update && $update->bind_param("ssi", $token, $expires, $user['id']) && $update->execute()) {
    $resetUrl = get_reset_base_url() . '/reset-password?token=' . urlencode($token);
    $subject = 'Reset your Wellness Hub password';
    $body = "You requested a password reset. Click the link below to set a new password (valid for 1 hour):\n\n" . $resetUrl . "\n\nIf you did not request this, you can ignore this email.";
    $headers = "From: noreply@aptitude.cse.buffalo.edu\r\nReply-To: noreply@aptitude.cse.buffalo.edu\r\nContent-Type: text/plain; charset=UTF-8";
    @mail($email, $subject, $body, $headers);
}
if ($update) {
    $update->close();
}

$stmt->close();
$conn->close();

send_json_response([
    'success' => true,
    'message' => 'Email sent!'
], 200);

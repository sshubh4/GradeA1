<?php
/**
 * Logout API Endpoint
 * Clears authentication token and removes HttpOnly cookie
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

// Get auth token from cookie
$auth_token = isset($_COOKIE['auth_token']) ? $_COOKIE['auth_token'] : null;

// Clear token from database if it exists
if ($auth_token !== null) {
    clear_auth_token($auth_token);
}

// Determine if we're on HTTPS (for Secure cookie flag)
$is_secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || 
              $_SERVER['SERVER_PORT'] == 443 ||
              (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https');

// Clear the cookie - must use same path as login for browser to remove it
$cookie_path = (strpos(gethostname(), 'aptitude') !== false || strpos(gethostname(), 'cattle') !== false)
    ? '/CSE442/2026-Spring/cse-442b/'
    : '/';
$expired = time() - 3600;
setcookie('auth_token', '', [
    'expires' => $expired,
    'path' => $cookie_path,
    'domain' => '',
    'secure' => $is_secure,
    'httponly' => true,
    'samesite' => 'Lax'
]);
// Also clear for broader path in case cookie was set differently
if ($cookie_path !== '/') {
    setcookie('auth_token', '', [
        'expires' => $expired,
        'path' => '/',
        'domain' => '',
        'secure' => $is_secure,
        'httponly' => true,
        'samesite' => 'Lax'
    ]);
}

// Return success response
send_json_response([
    'success' => true,
    'message' => 'Logout successful'
], 200);
?>

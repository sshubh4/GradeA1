<?php
/**
 * Logout redirect - clears auth cookie and redirects to login
 * Use GET request (e.g. window.location) for full page logout flow
 */
require_once __DIR__ . '/api/auth_helper.php';

$auth_token = isset($_COOKIE['auth_token']) ? $_COOKIE['auth_token'] : null;
if ($auth_token !== null) {
    clear_auth_token($auth_token);
}

$is_secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || 
              $_SERVER['SERVER_PORT'] == 443 ||
              (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https');

$cookie_path = (strpos(gethostname(), 'aptitude') !== false || strpos(gethostname(), 'cattle') !== false)
    ? '/CSE442/2026-Spring/cse-442b/'
    : '/';

setcookie('auth_token', '', ['expires' => time() - 3600, 'path' => $cookie_path, 'domain' => '', 'secure' => $is_secure, 'httponly' => true, 'samesite' => 'Lax']);
if ($cookie_path !== '/') {
    setcookie('auth_token', '', ['expires' => time() - 3600, 'path' => '/', 'domain' => '', 'secure' => $is_secure, 'httponly' => true, 'samesite' => 'Lax']);
}

$host = $_SERVER['HTTP_HOST'] ?? '';
$is_dev = ($host === 'localhost' || $host === 'localhost:8000' || strpos($host, '127.0.0.1') !== false);
if ($is_dev) {
    header('Location: http://localhost:5173/#/login');
} else {
    header('Location: /CSE442/2026-Spring/cse-442b/#/login');
}
exit;

<?php
/**
 * Authentication Helper Functions
 * Provides utilities for token management and user authentication
 */

require_once __DIR__ . '/../db_connection.php';

/**
 * Get allowed CORS origin based on request
 * Local dev: http://localhost:5173 | UB: same host as the API (aptitude, cattle, etc.)
 */
function get_cors_origin() {
    $host = $_SERVER['HTTP_HOST'] ?? '';
    if ($host === 'localhost' || $host === 'localhost:8000' || strpos($host, '127.0.0.1') !== false) {
        return 'http://localhost:5173';
    }
    if (strpos($host, 'cse.buffalo.edu') !== false) {
        return 'https://' . $host;
    }
    return 'https://aptitude.cse.buffalo.edu';
}

/**
 * Get base URL for password reset links (frontend app URL)
 */
function get_reset_base_url() {
    $host = $_SERVER['HTTP_HOST'] ?? '';
    if ($host === 'localhost' || $host === 'localhost:8000' || strpos($host, '127.0.0.1') !== false) {
        return 'http://localhost:5173';
    }
    if (strpos($host, 'cse.buffalo.edu') !== false) {
        return 'https://' . $host . '/CSE442/2026-Spring/cse-442b';
    }
    return 'https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b';
}

/**
 * Generate a secure random authentication token
 * 
 * @return string 64-character hexadecimal token
 */
function generate_auth_token() {
    return bin2hex(random_bytes(32)); // 64-character hex string
}

/**
 * Generate a secure random password reset token
 * @return string 64-character hexadecimal token
 */
function generate_reset_token() {
    return bin2hex(random_bytes(32));
}

/**
 * Validate an authentication token
 * Checks if token exists in database and hasn't expired
 * 
 * @param string $token Authentication token to validate
 * @return array|null User data if token is valid, null otherwise
 */
function validate_auth_token($token) {
    if (empty($token)) {
        return null;
    }
    
    $conn = get_db_connection();
    if ($conn === null) {
        return null;
    }
    
    // Check if role column exists (backward compatible with branch 71 / older schema)
    $cols = $conn->query("SHOW COLUMNS FROM users LIKE 'role'");
    $has_role = $cols && $cols->num_rows > 0;
    $select = $has_role ? "id, username, email, COALESCE(role, 'student') AS role" : "id, username, email";
    
    // Check if token exists and hasn't expired
    $stmt = $conn->prepare("SELECT $select FROM users WHERE auth_token = ? AND (token_expires IS NULL OR token_expires > NOW())");
    if ($stmt === false) {
        $conn->close();
        return null;
    }
    
    $stmt->bind_param("s", $token);
    $stmt->execute();
    $result = $stmt->get_result();
    
    if ($result->num_rows === 0) {
        $stmt->close();
        $conn->close();
        return null;
    }
    
    $user = $result->fetch_assoc();
    $stmt->close();
    $conn->close();
    
    return [
        'id' => $user['id'],
        'username' => $user['username'],
        'email' => $user['email'],
        'role' => $user['role'] ?? 'student'
    ];
}

/**
 * Get current authenticated user from auth_token cookie
 * 
 * @return array|null User data if authenticated, null otherwise
 */
function get_authenticated_user() {
    if (!isset($_COOKIE['auth_token'])) {
        return null;
    }
    
    $token = $_COOKIE['auth_token'];
    return validate_auth_token($token);
}

/**
 * Clear authentication token from database
 * Used for logout functionality
 * 
 * @param string $token Authentication token to clear
 * @return bool True if token was cleared, false otherwise
 */
function clear_auth_token($token) {
    if (empty($token)) {
        return false;
    }
    
    $conn = get_db_connection();
    if ($conn === null) {
        return false;
    }
    
    $stmt = $conn->prepare("UPDATE users SET auth_token = NULL, token_expires = NULL WHERE auth_token = ?");
    if ($stmt === false) {
        $conn->close();
        return false;
    }
    
    $stmt->bind_param("s", $token);
    $success = $stmt->execute();
    $stmt->close();
    $conn->close();
    
    return $success;
}

/**
 * Set authentication token for a user.
 *
 * Sessions are kept alive until the user clicks Logout, so by default we
 * store NULL for token_expires (validate_auth_token already treats NULL as
 * "never expires"). If a caller passes a positive $expires_in_days we still
 * honour it for backward compatibility.
 *
 * @param int $user_id User ID
 * @param string $token Authentication token
 * @param int|null $expires_in_days Optional lifetime in days (null = no expiry)
 * @return bool True if token was set successfully, false otherwise
 */
function set_auth_token($user_id, $token, $expires_in_days = null) {
    $conn = get_db_connection();
    if ($conn === null) {
        return false;
    }

    $expires = null;
    if ($expires_in_days !== null && (int) $expires_in_days > 0) {
        $expires = date('Y-m-d H:i:s', strtotime("+{$expires_in_days} days"));
    }

    $stmt = $conn->prepare("UPDATE users SET auth_token = ?, token_expires = ? WHERE id = ?");
    if ($stmt === false) {
        $conn->close();
        return false;
    }

    $stmt->bind_param("ssi", $token, $expires, $user_id);
    $success = $stmt->execute();
    $stmt->close();
    $conn->close();

    return $success;
}

/**
 * Send JSON response
 * 
 * @param array $data Response data
 * @param int $status_code HTTP status code
 */
function send_json_response($data, $status_code = 200) {
    http_response_code($status_code);
    header('Content-Type: application/json');
    echo json_encode($data);
    exit;
}
?>

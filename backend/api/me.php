<?php
/**
 * Current User API
 * Returns the authenticated user's info (for displaying username)
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../db_connection.php';

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header('Access-Control-Allow-Origin: ' . get_cors_origin());
    header('Access-Control-Allow-Methods: GET, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Max-Age: 86400');
    http_response_code(200);
    exit;
}

header('Access-Control-Allow-Origin: ' . get_cors_origin());
header('Access-Control-Allow-Credentials: true');
header('Content-Type: application/json');

$user = get_authenticated_user();
if ($user === null) {
    http_response_code(401);
    echo json_encode(['success' => false, 'message' => 'Not authenticated']);
    exit;
}

$onboarding_complete = false;
$conn = get_db_connection();
if ($conn !== null) {
    $cols = $conn->query("SHOW COLUMNS FROM users LIKE 'onboarding_complete'");
    if ($cols && $cols->num_rows > 0) {
        $stmt = $conn->prepare("SELECT onboarding_complete FROM users WHERE id = ?");
        if ($stmt) {
            $stmt->bind_param("i", $user['id']);
            $stmt->execute();
            $res = $stmt->get_result();
            if ($row = $res->fetch_assoc()) {
                $onboarding_complete = (bool) $row['onboarding_complete'];
            }
            $stmt->close();
        }
    }
    $conn->close();
}

echo json_encode([
    'success' => true,
    'onboarding_complete' => $onboarding_complete,
    'user' => [
        'id' => (int) $user['id'],
        'username' => $user['username'],
        'email' => $user['email'],
        'role' => $user['role'] ?? 'student',
        'onboarding_complete' => $onboarding_complete
    ]
]);

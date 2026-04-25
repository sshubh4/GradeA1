<?php
/**
 * Save onboarding profile (commute, schedule, etc.) for students
 * Sets onboarding_complete = 1 and returns calculated workload
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../db_connection.php';
require_once __DIR__ . '/../includes/forecast_helpers.php';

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
    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
    http_response_code(405);
    exit;
}

$user = get_authenticated_user();
if ($user === null) {
    http_response_code(401);
    echo json_encode(['success' => false, 'error' => 'Not authenticated']);
    exit;
}

$raw = file_get_contents('php://input');
$data = json_decode($raw, true);
if (!is_array($data)) {
    $data = [];
}

$conn = get_db_connection();
if ($conn === null) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Database connection failed']);
    exit;
}

$user_id = (int) $user['id'];
$role = $user['role'] ?? 'student';
if ($role === 'instructor') {
    $conn->close();
    http_response_code(403);
    echo json_encode(['success' => false, 'error' => 'Student onboarding is not required for instructor accounts']);
    exit;
}

// Skip flow: just mark onboarding complete
if (!empty($data['skip'])) {
    $cols = $conn->query("SHOW COLUMNS FROM users LIKE 'onboarding_complete'");
    if ($cols && $cols->num_rows > 0) {
        $stmt = $conn->prepare("UPDATE users SET onboarding_complete = 1 WHERE id = ?");
        if ($stmt) {
            $stmt->bind_param("i", $user_id);
            $stmt->execute();
            $stmt->close();
        }
    }
    $conn->close();
    echo json_encode(['success' => true, 'workload' => 'Moderate']);
    exit;
}

// Profile score from questionnaire (3-bucket spec; Q10/Q11 omitted — deadlines cover academic load)
$score = forecast_onboarding_profile_score($data);
$field_mult = forecast_academic_field_deadline_multiplier($data['academic_field'] ?? null);

// Blend with this week’s deadline-based load (Q8 field multiplier on calendar side only)
$agg = forecast_user_week_load($conn, $user_id, 0, $user);
$deadline_load_adj = (int) min(100, max(0, round($agg['load'] * $field_mult)));
$blended = (int) min(100, max(0, round($score * FORECAST_BLEND_PROFILE_WEIGHT + $deadline_load_adj * FORECAST_BLEND_DEADLINE_WEIGHT)));
$workload = forecast_load_label_from_percent($blended);

$commitments_json = null;
if (!empty($data['commitments']) && is_array($data['commitments'])) {
    $commitments_json = json_encode($data['commitments']);
} elseif (!empty($data['commitments_json']) && is_string($data['commitments_json'])) {
    $commitments_json = $data['commitments_json'];
}

// Save to user_onboarding if table exists
$tables = $conn->query("SHOW TABLES LIKE 'user_onboarding'");
if ($tables && $tables->num_rows > 0) {
    $stmt = $conn->prepare("
        INSERT INTO user_onboarding (user_id, commute, travel_exhaustion, wake_up_time, credits, lecture_hours, classwork_hours, academic_field, recovery_time, productivity_drop, exam_sensitivity, overwhelm_threshold, work_hours, career_prep_hours, clarity_frequency, clarity_delay, commitments_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
        commute = VALUES(commute), travel_exhaustion = VALUES(travel_exhaustion), wake_up_time = VALUES(wake_up_time),
        credits = VALUES(credits), lecture_hours = VALUES(lecture_hours), classwork_hours = VALUES(classwork_hours),
        academic_field = VALUES(academic_field), recovery_time = VALUES(recovery_time), productivity_drop = VALUES(productivity_drop),
        exam_sensitivity = VALUES(exam_sensitivity), overwhelm_threshold = VALUES(overwhelm_threshold),
        work_hours = VALUES(work_hours), career_prep_hours = VALUES(career_prep_hours),
        clarity_frequency = VALUES(clarity_frequency), clarity_delay = VALUES(clarity_delay), commitments_json = VALUES(commitments_json),
        updated_at = NOW()
    ");
    if ($stmt) {
        $commute_val = $data['commute'] ?? null;
        $travel_val = isset($data['travel_exhaustion']) ? (int) $data['travel_exhaustion'] : null;
        $wake_val = $data['wake_up_time'] ?? null;
        $credits_val = $data['credits'] ?? null;
        $lecture_val = $data['lecture_hours'] ?? null;
        $classwork_val = $data['classwork_hours'] ?? null;
        $field_val = $data['academic_field'] ?? null;
        $recovery_val = $data['recovery_time'] ?? null;
        $prod_val = $data['productivity_drop'] ?? null;
        $exam_val = $data['exam_sensitivity'] ?? null;
        $overwhelm_val = $data['overwhelm_threshold'] ?? null;
        $work_val = $data['work_hours'] ?? null;
        $career_val = $data['career_prep_hours'] ?? null;
        $clarity_freq_val = $data['clarity_frequency'] ?? null;
        $clarity_delay_val = $data['clarity_delay'] ?? null;
        $stmt->bind_param(
            "isissssssssssssss",
            $user_id,
            $commute_val,
            $travel_val,
            $wake_val,
            $credits_val,
            $lecture_val,
            $classwork_val,
            $field_val,
            $recovery_val,
            $prod_val,
            $exam_val,
            $overwhelm_val,
            $work_val,
            $career_val,
            $clarity_freq_val,
            $clarity_delay_val,
            $commitments_json
        );
        $stmt->execute();
        $stmt->close();
    }
}

// Set onboarding_complete on users
$cols = $conn->query("SHOW COLUMNS FROM users LIKE 'onboarding_complete'");
if ($cols && $cols->num_rows > 0) {
    $stmt = $conn->prepare("UPDATE users SET onboarding_complete = 1 WHERE id = ?");
    if ($stmt) {
        $stmt->bind_param("i", $user_id);
        $stmt->execute();
        $stmt->close();
    }
}

$conn->close();

echo json_encode([
    'success' => true,
    'workload' => $workload
]);

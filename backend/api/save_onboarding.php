<?php
/**
 * Save onboarding profile (commute, schedule, etc.) for students
 * Sets onboarding_complete = 1 and returns calculated workload
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../db_connection.php';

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

// Compute workload from form data (simplified stress algorithm)
$commute_pts = [
    'campus' => 0, 'under_15' => 2, '15_30' => 4, '30_60' => 7, '60_plus' => 10
];
$travel = isset($data['travel_exhaustion']) ? min(10, max(1, (int) $data['travel_exhaustion'])) : 5;
$travel_pts = ($travel / 10) * 8;

$credits_mult = [
    '1_11' => 1.1, '12_14' => 1.0, '15_18' => 1.15, '19_plus' => 1.3
];
$lecture_pts = [
    '0_5' => 1, '6_10' => 3, '11_15' => 4, '16_plus' => 6
];
$classwork_pts = [
    '0_5' => 1, '6_10' => 2, '11_20' => 4, '20_plus' => 6
];
$recovery_pts = [
    'none' => 3, 'short' => 2, 'moderate' => 1, 'long' => 0
];
$exam_pts = [
    '1' => 5, '2' => 3, '3' => 2, '4_plus' => 0.5
];
$work_pts = [
    'none' => 0, '1_5' => 3, '6_10' => 8, '11_15' => 13, '16_plus' => 18
];
$career_pts = [
    'none' => 0, '1_5' => 3, '6_10' => 5, '11_plus' => 8
];
$overwhelm_pts = [
    '5' => 6, '10' => 5, '15' => 4, '20' => 3, '25' => 2, '30_plus' => 0.5
];

$commute = $data['commute'] ?? 'campus';
$commute_score = $commute_pts[$commute] ?? 4;

$credits = $data['credits'] ?? '12_14';
$credits_mult_val = $credits_mult[$credits] ?? 1.0;

$lecture = $data['lecture_hours'] ?? '6_10';
$lecture_score = $lecture_pts[$lecture] ?? 3;

$classwork = $data['classwork_hours'] ?? '6_10';
$classwork_score = $classwork_pts[$classwork] ?? 2;

$recovery = $data['recovery_time'] ?? 'moderate';
$recovery_score = $recovery_pts[$recovery] ?? 1;
if (($data['productivity_drop'] ?? '') === 'yes') {
    $recovery_score *= 1.5;
}

$exam = $data['exam_sensitivity'] ?? '2';
$exam_score = $exam_pts[$exam] ?? 3;

$work = $data['work_hours'] ?? 'none';
$work_score = ($work_pts[$work] ?? 0) * 0.15;

$career = $data['career_prep_hours'] ?? 'none';
$career_score = $career_pts[$career] ?? 0;

$overwhelm = $data['overwhelm_threshold'] ?? '20';
$overwhelm_score = $overwhelm_pts[$overwhelm] ?? 3;

$raw_score = ($commute_score + $travel_pts + $lecture_score + $classwork_score + $recovery_score + $exam_score + $work_score + $career_score + $overwhelm_score) * $credits_mult_val;
$score = min(100, max(0, $raw_score * 2));

if ($score <= 30) {
    $workload = 'Low';
} elseif ($score <= 55) {
    $workload = 'Moderate';
} elseif ($score <= 75) {
    $workload = 'High';
} else {
    $workload = 'Critical';
}

// Save to user_onboarding if table exists
$tables = $conn->query("SHOW TABLES LIKE 'user_onboarding'");
if ($tables && $tables->num_rows > 0) {
    $stmt = $conn->prepare("
        INSERT INTO user_onboarding (user_id, commute, travel_exhaustion, wake_up_time, credits, lecture_hours, classwork_hours, academic_field, recovery_time, productivity_drop, exam_sensitivity, overwhelm_threshold, work_hours, career_prep_hours)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
        commute = VALUES(commute), travel_exhaustion = VALUES(travel_exhaustion), wake_up_time = VALUES(wake_up_time),
        credits = VALUES(credits), lecture_hours = VALUES(lecture_hours), classwork_hours = VALUES(classwork_hours),
        academic_field = VALUES(academic_field), recovery_time = VALUES(recovery_time), productivity_drop = VALUES(productivity_drop),
        exam_sensitivity = VALUES(exam_sensitivity), overwhelm_threshold = VALUES(overwhelm_threshold),
        work_hours = VALUES(work_hours), career_prep_hours = VALUES(career_prep_hours), updated_at = NOW()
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
        $stmt->bind_param("isisssssssssss",
            $user_id, $commute_val, $travel_val, $wake_val, $credits_val, $lecture_val, $classwork_val,
            $field_val, $recovery_val, $prod_val, $exam_val, $overwhelm_val, $work_val, $career_val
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

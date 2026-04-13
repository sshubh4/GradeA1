<?php
/**
 * Student daily stress check-in (1–5 + optional mood).
 * GET: today's or ?date=YYYY-MM-DD check-in
 * POST: upsert for a date (body: score_1_5, mood optional, date optional default today)
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/student_tracking_helper.php';

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header('Access-Control-Allow-Origin: ' . get_cors_origin());
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Max-Age: 86400');
    http_response_code(200);
    exit;
}

header('Access-Control-Allow-Origin: ' . get_cors_origin());
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Unauthorized'], 401);
}

if (tracking_user_is_instructor_like($user)) {
    send_json_response(['success' => false, 'message' => 'Not available for instructor accounts'], 403);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

if (!tracking_table_exists($conn, 'daily_stress_checkin')) {
    $conn->close();
    send_json_response([
        'success' => false,
        'message' => 'Tracking tables not installed. Run backend/schema/migrate_student_performance_tracking.sql',
    ], 503);
}

$user_id = (int) $user['id'];

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $date_raw = isset($_GET['date']) ? trim((string) $_GET['date']) : '';
    if ($date_raw === '') {
        $checkin_date = (new DateTime('now'))->format('Y-m-d');
    } else {
        $dt = DateTime::createFromFormat('Y-m-d', $date_raw);
        if ($dt === false || $dt->format('Y-m-d') !== $date_raw) {
            $conn->close();
            send_json_response(['success' => false, 'message' => 'Invalid date'], 400);
        }
        $checkin_date = $date_raw;
    }

    $stmt = $conn->prepare(
        'SELECT checkin_date, score_1_5, mood FROM daily_stress_checkin WHERE user_id = ? AND checkin_date = ? LIMIT 1'
    );
    if ($stmt === false) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $stmt->bind_param('is', $user_id, $checkin_date);
    $stmt->execute();
    $row = $stmt->get_result()->fetch_assoc();
    $stmt->close();
    $conn->close();

    $mood_out = $row['mood'] ?? null;
    if ($mood_out === '') {
        $mood_out = null;
    }
    send_json_response([
        'success' => true,
        'checkin' => $row
            ? [
                'checkin_date' => $row['checkin_date'],
                'score_1_5' => (int) $row['score_1_5'],
                'mood' => $mood_out,
            ]
            : null,
    ], 200);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $raw = file_get_contents('php://input');
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Invalid JSON'], 400);
    }

    $score = isset($data['score_1_5']) ? (int) $data['score_1_5'] : 0;
    if ($score < 1 || $score > 5) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'score_1_5 must be 1–5'], 400);
    }

    $mood = isset($data['mood']) ? trim((string) $data['mood']) : '';
    if (strlen($mood) > 32) {
        $mood = substr($mood, 0, 32);
    }
    $mood = $mood === '' ? null : $mood;

    $date_raw = isset($data['date']) ? trim((string) $data['date']) : '';
    if ($date_raw === '') {
        $checkin_date = (new DateTime('now'))->format('Y-m-d');
    } else {
        $dt = DateTime::createFromFormat('Y-m-d', $date_raw);
        if ($dt === false || $dt->format('Y-m-d') !== $date_raw) {
            $conn->close();
            send_json_response(['success' => false, 'message' => 'Invalid date'], 400);
        }
        $checkin_date = $date_raw;
    }

    $stmt = $conn->prepare(
        'INSERT INTO daily_stress_checkin (user_id, checkin_date, score_1_5, mood)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE score_1_5 = VALUES(score_1_5), mood = VALUES(mood), updated_at = CURRENT_TIMESTAMP'
    );
    if ($stmt === false) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $mood_bind = $mood === null ? '' : $mood;
    $stmt->bind_param('isis', $user_id, $checkin_date, $score, $mood_bind);
    $stmt->execute();
    $stmt->close();
    $conn->close();

    send_json_response([
        'success' => true,
        'checkin' => [
            'checkin_date' => $checkin_date,
            'score_1_5' => $score,
            'mood' => $mood,
        ],
    ], 200);
}

send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);

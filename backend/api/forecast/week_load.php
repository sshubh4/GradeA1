<?php
/**
 * Weekly workload from deadlines: 0–100 score, per-day points, label.
 * GET forecast/week_load.php?week_offset=0
 */

require_once __DIR__ . '/../auth_helper.php';
require_once __DIR__ . '/../../includes/forecast_helpers.php';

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
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: ');

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Unauthorized'], 401);
}

$week_offset = isset($_GET['week_offset']) ? (int) $_GET['week_offset'] : 0;

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

$user_id = (int) $user['id'];

$agg = forecast_user_week_load($conn, $user_id, $week_offset, $user);
$deadline_signal = ($agg['load'] > 0) || (array_sum($agg['daily']) > 1e-9);
$onboarding_row = forecast_user_onboarding_row($conn, $user_id);
// Blend profile only when this week has real deadline-driven load; otherwise keep 0
// so the home "Load (today)" bar stays at 0 with nothing due.
if ($onboarding_row !== null && $deadline_signal) {
    $profile = forecast_onboarding_profile_score($onboarding_row);
    $field_mult = forecast_academic_field_deadline_multiplier($onboarding_row['academic_field'] ?? null);
    $deadline_adj = (int) min(100, max(0, round($agg['load'] * $field_mult)));
    $agg = forecast_blend_deadline_agg_with_profile($agg, $profile, $deadline_adj);
}
$conn->close();

$load = $agg['load'];
$label = forecast_load_label_from_percent($load);
$band = forecast_load_band_from_percent($load);

send_json_response([
    'success' => true,
    'load' => $load,
    'label' => $label,
    'band' => $band,
    'daily_load' => array_map('floatval', $agg['daily']),
    'week_offset' => $week_offset,
], 200);

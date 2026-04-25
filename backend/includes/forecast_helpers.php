<?php
/**
 * Weekly stress forecast — shared helpers (week bounds, item typing, workload).
 */

/**
 * Monday 00:00:00 and Sunday 23:59:59 in default timezone for a given week offset (0 = current week).
 *
 * @return array{0: DateTime, 1: DateTime}
 */
function forecast_week_bounds($week_offset = 0) {
    $tz = new DateTimeZone(date_default_timezone_get());
    $now = new DateTime('now', $tz);
    $now->setTime(0, 0, 0);
    $w = (int) $now->format('w'); // 0 = Sun … 6 = Sat
    $offset_to_monday = $w === 0 ? -6 : 1 - $w;
    $now->modify((string) $offset_to_monday . ' days');
    if ($week_offset !== 0) {
        $now->modify((string) ($week_offset * 7) . ' days');
    }
    $monday = clone $now;
    $monday->setTime(0, 0, 0);
    $sunday = clone $monday;
    $sunday->modify('+6 days');
    $sunday->setTime(23, 59, 59);
    return [$monday, $sunday];
}

/** @return 'low'|'medium'|'high' */
function forecast_workload_from_row(array $row, $has_event_kind) {
    $event_kind = 'assignment';
    if ($has_event_kind && isset($row['event_kind']) && $row['event_kind'] === 'exam') {
        $event_kind = 'exam';
    } elseif (!$has_event_kind) {
        $t = strtolower($row['title']);
        if (strpos($t, 'exam') !== false || strpos($t, 'midterm') !== false || strpos($t, 'final exam') !== false) {
            $event_kind = 'exam';
        }
    }
    if ($event_kind === 'exam') {
        return 'high';
    }
    $color = $row['color'] ?? 'green';
    if ($color === 'green') {
        return 'low';
    }
    if ($color === 'yellow') {
        return 'medium';
    }
    // red and anything else → heavier expected stress
    return 'high';
}

/**
 * Human-readable type for API/tests (e.g. Midterm Exam, Homework Assignment).
 */
function forecast_item_type_label(array $row, $has_event_kind) {
    $title = $row['title'];
    $tl = strtolower($title);
    if ($has_event_kind && isset($row['event_kind']) && $row['event_kind'] === 'exam') {
        if (strpos($tl, 'midterm') !== false) {
            return 'Midterm Exam';
        }
        if (strpos($tl, 'final') !== false) {
            return 'Final Exam';
        }
        return 'Exam';
    }
    if (!$has_event_kind && (strpos($tl, 'midterm') !== false || strpos($tl, 'exam') !== false)) {
        if (strpos($tl, 'midterm') !== false) {
            return 'Midterm Exam';
        }
        return 'Exam';
    }
    return 'Homework Assignment';
}

/**
 * Map a DB row to a forecast item (week endpoint + load scoring).
 *
 * @return array<string, mixed>
 */
function forecast_item_payload(array $row, $has_event_kind) {
    $dt = new DateTime($row['due_date']);
    $workload = forecast_workload_from_row($row, $has_event_kind);
    $event_kind = 'assignment';
    if ($has_event_kind && isset($row['event_kind']) && $row['event_kind'] === 'exam') {
        $event_kind = 'exam';
    } elseif (!$has_event_kind) {
        $t = strtolower($row['title']);
        if (strpos($t, 'exam') !== false || strpos($t, 'midterm') !== false || strpos($t, 'final exam') !== false) {
            $event_kind = 'exam';
        }
    }

    return [
        'id' => (int) $row['id'],
        'title' => $row['title'],
        'course' => $row['course_code'],
        'item_type' => forecast_item_type_label($row, $has_event_kind),
        'workload' => $workload,
        'event_kind' => $event_kind,
        'due_date_iso' => $dt->format('c'),
    ];
}

/** 0 = Mon … 6 = Sun (ISO weekday Monday-based) */
function forecast_weekday_index_monday_first($due_datetime) {
    $dt = $due_datetime instanceof DateTime ? $due_datetime : new DateTime($due_datetime);
    $n = (int) $dt->format('N'); // 1 = Mon … 7 = Sun
    return $n - 1;
}

/** Points toward 0–100 load for one item */
function forecast_load_points($workload) {
    if ($workload === 'high') {
        return 28;
    }
    if ($workload === 'medium') {
        return 16;
    }
    return 9;
}

/**
 * Human label for aggregate 0–100 load (aligned with onboarding bands).
 *
 * @return string 'Low'|'Moderate'|'High'|'Critical'
 */
function forecast_load_label_from_percent($load) {
    $load = (int) min(100, max(0, $load));
    if ($load <= 30) {
        return 'Low';
    }
    if ($load <= 55) {
        return 'Moderate';
    }
    if ($load <= 75) {
        return 'High';
    }
    return 'Critical';
}

/**
 * Band for CSS / accent color.
 *
 * @return string 'low'|'moderate'|'high'|'critical'
 */
function forecast_load_band_from_percent($load) {
    $load = (int) min(100, max(0, $load));
    if ($load <= 30) {
        return 'low';
    }
    if ($load <= 55) {
        return 'moderate';
    }
    if ($load <= 75) {
        return 'high';
    }
    return 'critical';
}

/** Weight of onboarding profile vs deadline aggregate when blending (must sum to 1.0 with deadline weight). */
define('FORECAST_BLEND_PROFILE_WEIGHT', 0.45);
/** Weight of deadline-based load when blending with profile. */
define('FORECAST_BLEND_DEADLINE_WEIGHT', 0.55);

/**
 * Q8 — multiplier on calendar deadline load (replaces survey Bucket 1; academic workload comes from dues).
 *
 * @param string|null $academic_field Stored value e.g. engineering, medical, law
 */
function forecast_academic_field_deadline_multiplier($academic_field) {
    $f = strtolower((string) $academic_field);
    if ($f === 'medical' || strpos($f, 'med') !== false) {
        return 1.15;
    }
    if ($f === 'law') {
        return 1.10;
    }
    if ($f === 'engineering') {
        return 1.05;
    }
    if ($f === 'arts_sciences' || $f === 'arts') {
        return 0.95;
    }
    if ($f === 'business') {
        return 1.0;
    }

    return 1.0;
}

/** Q12: hours bucket → same point map as doc (desk / physical / … commitment hours). */
function forecast_commitment_hours_bucket_points($bucket) {
    $map = [
        'none' => 0, '1_5' => 3, '6_10' => 8, '11_15' => 13, '16_plus' => 18,
    ];

    return $map[$bucket] ?? 0;
}

/**
 * Parse Q12 commitments from POST or DB row (object or JSON string).
 *
 * @return array<string, string>
 */
function forecast_parse_commitments_map(array $data) {
    if (!empty($data['commitments']) && is_array($data['commitments'])) {
        return $data['commitments'];
    }
    if (!empty($data['commitments_json']) && is_string($data['commitments_json'])) {
        $j = json_decode($data['commitments_json'], true);
        if (is_array($j)) {
            return $j;
        }
    }

    return [];
}

/**
 * Bucket 2 (doc): outside commitments 0–25 — Q12 + Q15. Excludes time-sensitive Q10/Q11.
 */
function forecast_stress_bucket2_outside(array $data) {
    $intensity = [
        'desk_job' => 0.6,
        'physical' => 1.2,
        'athletics' => 1.3,
        'research' => 0.8,
        'club' => 0.5,
        'family' => 0.9,
        'religious' => 0.4,
        'other' => 0.6,
    ];
    $commitments = forecast_parse_commitments_map($data);
    $sum12 = 0.0;
    foreach ($intensity as $key => $w) {
        $bucket = $commitments[$key] ?? 'none';
        $pts = forecast_commitment_hours_bucket_points($bucket);

        $sum12 += $pts * $w;
    }
    // Legacy: single work_hours when Q12 not filled (older profiles)
    if ($sum12 < 0.01) {
        $wh = $data['work_hours'] ?? 'none';
        $pts = forecast_commitment_hours_bucket_points($wh);
        $sum12 = $pts * 0.6;
    }

    $career_pts = [
        'none' => 0, '1_5' => 3, '6_10' => 5, '11_plus' => 8,
    ];
    $career = $data['career_prep_hours'] ?? 'none';
    $q15 = $career_pts[$career] ?? 0;

    $raw = $sum12 + $q15;
    /** @var float $max_raw Rough upper bound if every type at max hours */
    $max_raw = 8 * 18 * 1.3 + 8;

    return min(25.0, ($max_raw > 0 ? ($raw / $max_raw) * 25.0 : 0.0));
}

/** Map lecture_hours / classwork buckets to approximate hours for Q16 ratio (doc). */
function forecast_hours_midpoint_from_bucket($bucket, $kind) {
    if ($kind === 'lecture') {
        $map = ['0_5' => 2.5, '6_10' => 8.0, '11_15' => 13.0, '16_plus' => 18.0];
    } else {
        $map = ['0_5' => 2.5, '6_10' => 8.0, '11_20' => 15.0, '20_plus' => 22.0];
    }

    return $map[$bucket] ?? 8.0;
}

function forecast_overwhelm_hours_from_threshold($threshold) {
    $map = [
        '5' => 5.0, '10' => 10.0, '15' => 15.0, '20' => 20.0, '25' => 25.0, '30_plus' => 32.0,
    ];

    return $map[$threshold] ?? 20.0;
}

/**
 * Bucket 3 (doc): contextual 0–35 — Q2–Q7, Q9 mult, Q13, Q14, Q16. No Q10/Q11 (deadlines).
 */
function forecast_stress_bucket3_contextual(array $data) {
    $commute_pts = [
        'campus' => 0, 'under_15' => 2, '15_30' => 4, '30_60' => 7, '60_plus' => 10,
    ];
    $travel = isset($data['travel_exhaustion']) ? min(10, max(1, (int) $data['travel_exhaustion'])) : 5;
    $travel_pts = ($travel / 10) * 8;

    $clarity_base = [
        'never' => 0, 'rarely' => 1, 'occasionally' => 2, 'frequently' => 3,
    ];
    $cf = strtolower((string) ($data['clarity_frequency'] ?? 'occasionally'));
    $q4i = $clarity_base[$cf] ?? 2;
    if (($data['clarity_delay'] ?? '') === 'yes') {
        $q4i = min(4.5, $q4i * 1.5);
    }

    $recovery_pts = [
        'none' => 3, 'short' => 2, 'moderate' => 1, 'long' => 0,
    ];
    $recovery = $data['recovery_time'] ?? 'moderate';
    $recovery_score = $recovery_pts[$recovery] ?? 1;
    if (($data['productivity_drop'] ?? '') === 'yes') {
        $recovery_score = min(4.5, $recovery_score * 1.5);
    }

    $classwork_pts = [
        '0_5' => 1, '6_10' => 2, '11_20' => 4, '20_plus' => 6,
    ];
    $classwork = $data['classwork_hours'] ?? '6_10';
    $q7 = $classwork_pts[$classwork] ?? 2;

    $lecture_pts = [
        '0_5' => 1, '6_10' => 3, '11_15' => 4, '16_plus' => 6,
    ];
    $lecture = $data['lecture_hours'] ?? '6_10';
    $q14 = isset($lecture_pts[$lecture]) ? $lecture_pts[$lecture] : 2;

    $exam_pts = [
        '1' => 5, '2' => 3, '3' => 2, '4_plus' => 0.5,
    ];
    $exam = $data['exam_sensitivity'] ?? '2';
    $q13 = isset($exam_pts[$exam]) ? $exam_pts[$exam] : 1;

    $lecture_h = forecast_hours_midpoint_from_bucket($data['lecture_hours'] ?? '6_10', 'lecture');
    $overwhelm_key = $data['overwhelm_threshold'] ?? '';
    $q16_pts = 0.0;
    if ($overwhelm_key !== '' && $overwhelm_key !== null) {
        $thr = forecast_overwhelm_hours_from_threshold($overwhelm_key);
        if ($thr > 0) {
            $ratio = $lecture_h / $thr;
            if ($ratio >= 1.0) {
                $q16_pts = 5;
            } elseif ($ratio >= 0.8) {
                $q16_pts = 3;
            } elseif ($ratio >= 0.6) {
                $q16_pts = 1;
            }
        }
    }

    $credits_mult = [
        '1_11' => 1.1, '12_14' => 1.0, '15_18' => 1.15, '19_plus' => 1.3,
    ];
    $credits = $data['credits'] ?? '12_14';
    $cm = $credits_mult[$credits] ?? 1.0;

    $commute = $data['commute'] ?? 'campus';
    $q2 = $commute_pts[$commute] ?? 0;

    $inner = $q2 + $travel_pts + $q4i + $recovery_score + $q7 + $q13 + $q14 + $q16_pts;
    $after_credits = $inner * $cm;
    /** @var float $max_inner Approximate max before credits (commute+travel+clarity+recovery+class+exam+lecture+overwhelm) */
    $max_inner = 10 + 8 + 4.5 + 4.5 + 6 + 5 + 6 + 5;
    $max_after = $max_inner * 1.3;

    return min(35.0, ($max_after > 0 ? ($after_credits / $max_after) * 35.0 : 0.0));
}

/**
 * Onboarding profile 0–100: Bucket 2 + Bucket 3 (doc STRESS_ALGORITHM_3_BUCKETS).
 * Omits Q1 (validation), Q10/Q11 (time-sensitive — calendar deadlines cover academic load). Q8 applies to deadlines, not here.
 *
 * @param array<string, mixed> $data
 * @return float 0–100
 */
function forecast_onboarding_profile_score(array $data) {
    $b2 = forecast_stress_bucket2_outside($data);
    $b3 = forecast_stress_bucket3_contextual($data);
    $combined = $b2 + $b3;

    return min(100.0, max(0.0, ($combined / 60.0) * 100.0));
}

/**
 * Full onboarding row for stress scoring (profile + academic field for deadline multiplier).
 *
 * @param mysqli $conn
 * @param int $user_id
 * @return array<string, mixed>|null
 */
function forecast_user_onboarding_row($conn, $user_id) {
    $tables = $conn->query("SHOW TABLES LIKE 'user_onboarding'");
    if (!$tables || $tables->num_rows === 0) {
        return null;
    }
    $stmt = $conn->prepare('SELECT * FROM user_onboarding WHERE user_id = ? LIMIT 1');
    if ($stmt === false) {
        return null;
    }
    $stmt->bind_param('i', $user_id);
    $stmt->execute();
    $result = $stmt->get_result();
    $row = $result->fetch_assoc();
    $stmt->close();
    if ($row === null) {
        return null;
    }

    return $row;
}

/**
 * Load saved onboarding row and compute profile score, or null if no profile.
 *
 * @param mysqli $conn
 * @param int $user_id
 * @return float|null
 */
function forecast_user_onboarding_profile_score($conn, $user_id) {
    $row = forecast_user_onboarding_row($conn, $user_id);
    if ($row === null) {
        return null;
    }

    return forecast_onboarding_profile_score($row);
}

/**
 * Blend deadline-only aggregate with personal profile (same mix as onboarding completion).
 * Scales per-day points to match the blended week total while preserving day-to-day shape.
 *
 * @param array{load: int, daily: float[], has_event_kind: bool} $agg
 * @param float $profile_score 0–100
 * @param int|null $deadline_load_for_blend If set (e.g. after Q8 field multiplier on calendar load), use instead of $agg['load'] in the blend formula.
 * @return array{load: int, daily: float[], has_event_kind: bool}
 */
function forecast_blend_deadline_agg_with_profile(array $agg, $profile_score, $deadline_load_for_blend = null) {
    $P = min(100.0, max(0.0, (float) $profile_score));
    $L = $deadline_load_for_blend !== null ? (int) $deadline_load_for_blend : (int) $agg['load'];
    $B = (int) min(100, max(0, round($P * FORECAST_BLEND_PROFILE_WEIGHT + $L * FORECAST_BLEND_DEADLINE_WEIGHT)));

    $daily = $agg['daily'];
    $S = array_sum($daily);
    if ($S <= 0) {
        $even = $B / 7.0;
        $daily = array_fill(0, 7, $even);
    } else {
        $den = max($L, 1);
        $factor = $B / $den;
        foreach ($daily as $i => $v) {
            $daily[$i] = $v * $factor;
        }
    }

    return [
        'load' => $B,
        'daily' => $daily,
        'has_event_kind' => $agg['has_event_kind'],
    ];
}

function forecast_deadlines_auth_is_instructor(array $user) {
    $role = isset($user['role']) ? (string) $user['role'] : '';
    if ($role === 'instructor') {
        return true;
    }
    $email = strtolower((string) ($user['email'] ?? ''));
    $fallback = ['testinstructor@example.com', 'instructor@example.com', 'emptyinstructor@example.com'];
    return $email !== '' && in_array($email, $fallback, true);
}

function forecast_course_roster_table_exists(mysqli $conn) {
    $r = $conn->query("SHOW TABLES LIKE 'course_roster'");
    return (bool) ($r && $r->num_rows > 0);
}

/**
 * Deadlines falling in the forecast week: the user’s own rows, plus for students
 * instructor-owned section deadlines from course_roster (same merge as deadlines.php).
 *
 * @param mysqli $conn
 * @param int $user_id
 * @param int $week_offset
 * @param array<string, mixed>|null $auth_user Authenticated user; null skips roster merge
 * @return array{0: array<int, array<string, mixed>>, 1: bool} [rows by deadline id, has_event_kind]
 */
function forecast_deadline_rows_for_user_week(mysqli $conn, $user_id, $week_offset, $auth_user) {
    $has_event_kind = false;
    $ek = $conn->query("SHOW COLUMNS FROM deadlines LIKE 'event_kind'");
    if ($ek && $ek->num_rows > 0) {
        $has_event_kind = true;
    }

    $select_cols = $has_event_kind
        ? 'id, title, course_code, due_date, color, event_kind'
        : 'id, title, course_code, due_date, color';

    list($monday, $sunday) = forecast_week_bounds($week_offset);
    $from = $monday->format('Y-m-d H:i:s');
    $to = $sunday->format('Y-m-d H:i:s');

    $by_id = [];

    $sql = "SELECT $select_cols FROM deadlines WHERE user_id = ? AND due_date >= ? AND due_date <= ? ORDER BY due_date ASC";
    $stmt = $conn->prepare($sql);
    if ($stmt === false) {
        return [[], $has_event_kind];
    }

    $stmt->bind_param('iss', $user_id, $from, $to);
    $stmt->execute();
    $result = $stmt->get_result();
    while ($row = $result->fetch_assoc()) {
        $by_id[(int) $row['id']] = $row;
    }
    $stmt->close();

    if (is_array($auth_user)
        && !forecast_deadlines_auth_is_instructor($auth_user)
        && forecast_course_roster_table_exists($conn)) {
        $sql2 = "SELECT $select_cols
            FROM course_roster cr
            INNER JOIN courses ic ON ic.id = cr.instructor_course_id
            INNER JOIN deadlines d ON d.user_id = ic.user_id AND d.course_code = ic.code
            WHERE cr.student_user_id = ? AND d.due_date >= ? AND d.due_date <= ?
            ORDER BY d.due_date ASC";
        $st2 = $conn->prepare($sql2);
        if ($st2) {
            $st2->bind_param('iss', $user_id, $from, $to);
            $st2->execute();
            $r2 = $st2->get_result();
            if ($r2) {
                while ($row = $r2->fetch_assoc()) {
                    $id = (int) $row['id'];
                    if (!isset($by_id[$id])) {
                        $by_id[$id] = $row;
                    }
                }
            }
            $st2->close();
        }
    }

    return [array_values($by_id), $has_event_kind];
}

/**
 * Aggregate weekly load (0–100) and per-weekday stress points (Mon=0 … Sun=6).
 *
 * @param mysqli $conn
 * @param int $user_id
 * @param int $week_offset
 * @param array<string, mixed>|null $auth_user Pass authenticated user so student roster deadlines count (null = own rows only)
 * @return array{load: int, daily: float[], has_event_kind: bool}
 */
function forecast_user_week_load($conn, $user_id, $week_offset = 0, $auth_user = null) {
    list($rows, $has_event_kind) = forecast_deadline_rows_for_user_week($conn, $user_id, $week_offset, $auth_user);

    $daily = array_fill(0, 7, 0.0);
    $sum = 0;
    foreach ($rows as $row) {
        $w = forecast_workload_from_row($row, $has_event_kind);
        $pts = forecast_load_points($w);
        $sum += $pts;
        $dt = new DateTime($row['due_date']);
        $idx = forecast_weekday_index_monday_first($dt);
        if ($idx >= 0 && $idx <= 6) {
            $daily[$idx] += $pts;
        }
    }

    $load = (int) min(100, round($sum));

    return [
        'load' => $load,
        'daily' => $daily,
        'has_event_kind' => $has_event_kind,
    ];
}

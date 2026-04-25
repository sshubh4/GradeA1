<?php
/**
 * Created for test cards #89.
 * May be modified if API design is modified.
 */

require_once __DIR__ . '/auth_helper.php';

// Handle CORS preflight requests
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
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    send_json_response(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = get_authenticated_user();
if ($user === null) {
    send_json_response(['success' => false, 'message' => 'Unauthorized'], 401);
}

$conn = get_db_connection();
if ($conn === null) {
    send_json_response(['success' => false, 'message' => 'Database connection failed'], 500);
}

/** Baseline week chart (Mon–Sun) — zeros until computed from real deadline counts. */
function weekly_load_empty_week() {
    $days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    $week = [];
    foreach ($days as $d) {
        $week[] = ['day' => $d, 'load' => 0.0, 'stress_level' => 'Low'];
    }
    return $week;
}

function stress_level_from_count($count) {
    if ($count >= 5) return 'High';
    if ($count >= 2) return 'Medium';
    return 'Low';
}

function load_from_count($count, $max_count) {
    if ($max_count <= 0) {
        return 0.0;
    }
    return min(1.0, max(0.0, (float) $count / max(1, $max_count)));
}

function workload_level_from_deadlines($count_upcoming) {
    if ($count_upcoming >= 8) {
        return 'High';
    }
    if ($count_upcoming >= 4) {
        return 'Moderate';
    }
    return 'Low';
}

function stress_trend_from_soon_deadlines($count_soon) {
    if ($count_soon >= 3) {
        return 'Rising';
    }
    if ($count_soon === 0) {
        return 'Stable';
    }
    return 'Stable';
}

function safe_float($v) {
    return is_numeric($v) ? (float) $v : 0.0;
}

function has_table($conn, $table_name) {
    $stmt = $conn->prepare("SHOW TABLES LIKE ?");
    if ($stmt === false) {
        return false;
    }
    $stmt->bind_param("s", $table_name);
    $stmt->execute();
    $res = $stmt->get_result();
    $ok = $res && $res->num_rows > 0;
    $stmt->close();
    return $ok;
}

$role = $user['role'] ?? 'student';

$has_courses = has_table($conn, 'courses');
$has_deadlines = has_table($conn, 'deadlines');

if ($role === 'instructor') {
    $num_students = 0;
    $num_courses_total = 0;
    $upcoming_deadlines_total = 0;
    $soon_deadlines_total = 0;
    $avg_progress = 0.0;
    $course_rows = [];
    $deadlines_by_course = [];

    // Count students (best-effort; role column exists in current schema, but keep it resilient).
    $has_role_col = false;
    $cols = $conn->query("SHOW COLUMNS FROM users LIKE 'role'");
    if ($cols && $cols->num_rows > 0) {
        $has_role_col = true;
    }
    if ($has_role_col) {
        $r = $conn->query("SELECT COUNT(*) AS cnt FROM users WHERE COALESCE(role, 'student') = 'student'");
        if ($r) {
            $row = $r->fetch_assoc();
            $num_students = (int) ($row['cnt'] ?? 0);
        }
    } else {
        $r = $conn->query("SELECT COUNT(*) AS cnt FROM users");
        if ($r) {
            $row = $r->fetch_assoc();
            $num_students = (int) ($row['cnt'] ?? 0);
        }
    }

    if ($has_courses) {
        $r = $conn->query("SELECT COUNT(*) AS cnt, AVG(progress) AS avg_progress FROM courses");
        if ($r) {
            $row = $r->fetch_assoc();
            $num_courses_total = (int) ($row['cnt'] ?? 0);
            $avg_progress = safe_float($row['avg_progress'] ?? 0.0);
        }

        // Aggregate by course code/title across all users.
        $r = $conn->query("
            SELECT code, title, AVG(progress) AS avg_progress, COUNT(*) AS num_students
            FROM courses
            GROUP BY code, title
            ORDER BY num_students DESC, code ASC
            LIMIT 10
        ");
        if ($r) {
            while ($row = $r->fetch_assoc()) {
                $course_rows[] = [
                    'code' => $row['code'],
                    'title' => $row['title'],
                    'avg_progress' => (int) round(safe_float($row['avg_progress'] ?? 0.0)),
                    'num_students' => (int) ($row['num_students'] ?? 0),
                ];
            }
        }
    }

    if ($has_deadlines) {
        $r = $conn->query("SELECT COUNT(*) AS cnt FROM deadlines WHERE due_date >= NOW()");
        if ($r) {
            $row = $r->fetch_assoc();
            $upcoming_deadlines_total = (int) ($row['cnt'] ?? 0);
        }
        $r = $conn->query("SELECT COUNT(*) AS cnt FROM deadlines WHERE due_date >= NOW() AND due_date < DATE_ADD(NOW(), INTERVAL 72 HOUR)");
        if ($r) {
            $row = $r->fetch_assoc();
            $soon_deadlines_total = (int) ($row['cnt'] ?? 0);
        }

        $r = $conn->query("
            SELECT course_code, COUNT(*) AS cnt
            FROM deadlines
            WHERE due_date >= NOW()
            GROUP BY course_code
        ");
        if ($r) {
            while ($row = $r->fetch_assoc()) {
                $deadlines_by_course[$row['course_code']] = (int) ($row['cnt'] ?? 0);
            }
        }
    }

    $completion_rate = $avg_progress > 0 ? min(1.0, max(0.0, $avg_progress / 100.0)) : 0.0;
    $workload_bar_percent = $upcoming_deadlines_total <= 0
        ? 0
        : (int) min(100, max(0, (int) round(($upcoming_deadlines_total / 8) * 100)));
    $stress_bar_percent = $soon_deadlines_total <= 0
        ? 0
        : (int) min(100, max(0, (int) round(($soon_deadlines_total / 3) * 100)));
    $summary = [
        'workload_level' => workload_level_from_deadlines($upcoming_deadlines_total),
        'stress_trend' => stress_trend_from_soon_deadlines($soon_deadlines_total),
        'completion_rate' => $completion_rate,
        'workload_bar_percent' => $workload_bar_percent,
        'stress_bar_percent' => $stress_bar_percent,
        'num_students' => $num_students,
        'num_courses' => $num_courses_total,
        'upcoming_deadlines' => $upcoming_deadlines_total
    ];

    $courses_payload = [];
    foreach ($course_rows as $c) {
        $code = $c['code'];
        $courses_payload[] = [
            'code' => $code,
            'title' => $c['title'],
            'avg_progress' => (int) $c['avg_progress'],
            'num_students' => (int) $c['num_students'],
            'upcoming_deadlines' => (int) ($deadlines_by_course[$code] ?? 0),
        ];
    }

    // Per-day load from upcoming deadlines by day-of-week (instructor course codes)
    $instructor_weekly_load = weekly_load_empty_week();
    $instructor_course_codes = array_column($course_rows, 'code');
    if ($has_deadlines && count($instructor_course_codes) > 0) {
        $placeholders = implode(',', array_fill(0, count($instructor_course_codes), '?'));
        $day_order = ['Mon' => 2, 'Tue' => 3, 'Wed' => 4, 'Thu' => 5, 'Fri' => 6, 'Sat' => 7, 'Sun' => 1];
        $counts_by_day = [];
        $max_count = 0;
        foreach ($day_order as $day => $dow) {
            $stmt = $conn->prepare("
                SELECT COUNT(*) AS cnt FROM deadlines
                WHERE course_code IN ($placeholders) AND due_date >= NOW() AND DAYOFWEEK(due_date) = ?
            ");
            if ($stmt) {
                $types = str_repeat('s', count($instructor_course_codes)) . 'i';
                $params = array_merge(array_values($instructor_course_codes), [$dow]);
                $refs = [];
                foreach ($params as $k => $v) {
                    $refs[$k] = &$params[$k];
                }
                array_unshift($refs, $types);
                call_user_func_array([$stmt, 'bind_param'], $refs);
                $stmt->execute();
                $row = $stmt->get_result()->fetch_assoc();
                $cnt = (int) ($row['cnt'] ?? 0);
                $counts_by_day[$day] = $cnt;
                if ($cnt > $max_count) $max_count = $cnt;
                $stmt->close();
            }
        }
        foreach ($instructor_weekly_load as $i => $day_data) {
            $cnt = $counts_by_day[$day_data['day']] ?? 0;
            $instructor_weekly_load[$i]['load'] = load_from_count($cnt, $max_count);
            $instructor_weekly_load[$i]['stress_level'] = stress_level_from_count($cnt);
        }
    }

    $conn->close();
    send_json_response([
        'success' => true,
        'role' => 'instructor',
        'summary' => $summary,
        'weekly_load' => $instructor_weekly_load,
        'courses' => $courses_payload
    ], 200);
}

// Student view (default)
$user_id = (int) ($user['id'] ?? 0);
$courses_payload = [];
$avg_progress = 0.0;
$course_count = 0;
$deadlines_by_course = [];
$upcoming_deadlines_total = 0;
$soon_deadlines_total = 0;

if ($has_deadlines && $user_id > 0) {
    $stmt = $conn->prepare("
        SELECT course_code, COUNT(*) AS cnt
        FROM deadlines
        WHERE user_id = ? AND due_date >= NOW()
        GROUP BY course_code
    ");
    if ($stmt) {
        $stmt->bind_param("i", $user_id);
        $stmt->execute();
        $res = $stmt->get_result();
        while ($row = $res->fetch_assoc()) {
            $deadlines_by_course[$row['course_code']] = (int) ($row['cnt'] ?? 0);
            $upcoming_deadlines_total += (int) ($row['cnt'] ?? 0);
        }
        $stmt->close();
    }

    $stmt = $conn->prepare("SELECT COUNT(*) AS cnt FROM deadlines WHERE user_id = ? AND due_date >= NOW() AND due_date < DATE_ADD(NOW(), INTERVAL 72 HOUR)");
    if ($stmt) {
        $stmt->bind_param("i", $user_id);
        $stmt->execute();
        $row = $stmt->get_result()->fetch_assoc();
        $soon_deadlines_total = (int) ($row['cnt'] ?? 0);
        $stmt->close();
    }
}

if ($has_courses && $user_id > 0) {
    $stmt = $conn->prepare("SELECT code, title, progress FROM courses WHERE user_id = ? ORDER BY id ASC");
    if ($stmt === false) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $stmt->bind_param("i", $user_id);
    $stmt->execute();
    $res = $stmt->get_result();
    while ($row = $res->fetch_assoc()) {
        $progress = (int) ($row['progress'] ?? 0);
        $avg_progress += $progress;
        $course_count += 1;
        $code = $row['code'];
        $courses_payload[] = [
            'code' => $code,
            'title' => $row['title'],
            'progress' => $progress,
            'upcoming_deadlines' => (int) ($deadlines_by_course[$code] ?? 0),
        ];
    }
    $stmt->close();
}

if ($course_count > 0) {
    $avg_progress = $avg_progress / $course_count;
}

$completion_rate = $course_count > 0 ? min(1.0, max(0.0, $avg_progress / 100.0)) : 0.0;

$workload_bar_percent = $upcoming_deadlines_total <= 0
    ? 0
    : (int) min(100, max(0, (int) round(($upcoming_deadlines_total / 8) * 100)));
$stress_bar_percent = $soon_deadlines_total <= 0
    ? 0
    : (int) min(100, max(0, (int) round(($soon_deadlines_total / 3) * 100)));
$summary = [
    'workload_level' => workload_level_from_deadlines($upcoming_deadlines_total),
    'stress_trend' => stress_trend_from_soon_deadlines($soon_deadlines_total),
    'completion_rate' => $completion_rate,
    'workload_bar_percent' => $workload_bar_percent,
    'stress_bar_percent' => $stress_bar_percent,
];

// Per-day load from upcoming deadlines by day-of-week (student course codes)
$weekly_load = weekly_load_empty_week();
$student_course_codes = array_unique(array_column($courses_payload, 'code'));
if (empty($student_course_codes) && $has_deadlines && $user_id > 0) {
    $stmt = $conn->prepare("SELECT DISTINCT course_code FROM deadlines WHERE user_id = ?");
    if ($stmt) {
        $stmt->bind_param("i", $user_id);
        $stmt->execute();
        $res = $stmt->get_result();
        while ($row = $res->fetch_assoc()) {
            $student_course_codes[] = $row['course_code'];
        }
        $stmt->close();
    }
}

// Course codes from instructor rosters (aligns weekly chart with Home / merged deadlines by code)
if (has_table($conn, 'course_roster')) {
    $stmt = $conn->prepare(
        'SELECT DISTINCT ic.code AS code FROM course_roster cr
         INNER JOIN courses ic ON ic.id = cr.instructor_course_id
         WHERE cr.student_user_id = ? AND ic.code IS NOT NULL AND ic.code <> \'\''
    );
    if ($stmt) {
        $stmt->bind_param('i', $user_id);
        $stmt->execute();
        $res = $stmt->get_result();
        while ($row = $res->fetch_assoc()) {
            $student_course_codes[] = $row['code'];
        }
        $stmt->close();
    }
    $student_course_codes = array_values(array_unique(array_filter($student_course_codes)));
}

if ($has_deadlines && count($student_course_codes) > 0) {
    $placeholders = implode(',', array_fill(0, count($student_course_codes), '?'));
    $day_order = ['Mon' => 2, 'Tue' => 3, 'Wed' => 4, 'Thu' => 5, 'Fri' => 6, 'Sat' => 7, 'Sun' => 1];
    $counts_by_day = array_fill_keys(array_keys($day_order), 0);
    $max_count = 0;
    foreach ($day_order as $day => $dow) {
        $stmt = $conn->prepare("
            SELECT COUNT(*) AS cnt FROM deadlines
            WHERE course_code IN ($placeholders) AND due_date >= NOW() AND DAYOFWEEK(due_date) = ?
        ");
        if ($stmt) {
            $types = str_repeat('s', count($student_course_codes)) . 'i';
            $params = array_merge(array_values($student_course_codes), [$dow]);
            $refs = [];
            foreach ($params as $k => $v) {
                $refs[$k] = &$params[$k];
            }
            array_unshift($refs, $types);
            call_user_func_array([$stmt, 'bind_param'], $refs);
            $stmt->execute();
            $row = $stmt->get_result()->fetch_assoc();
            $cnt = (int) ($row['cnt'] ?? 0);
            $counts_by_day[$day] = $cnt;
            if ($cnt > $max_count) $max_count = $cnt;
            $stmt->close();
        }
    }
    foreach ($weekly_load as $i => $day_data) {
        $day = $day_data['day'];
        $cnt = $counts_by_day[$day] ?? 0;
        $weekly_load[$i]['load'] = load_from_count($cnt, $max_count);
        $weekly_load[$i]['stress_level'] = stress_level_from_count($cnt);
    }
}

$conn->close();
send_json_response([
    'success' => true,
    'role' => 'student',
    'summary' => $summary,
    'weekly_load' => $weekly_load,
    'courses' => $courses_payload
], 200);


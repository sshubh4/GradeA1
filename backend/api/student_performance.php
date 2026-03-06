<?php
/**
 * Created for test cards #89.
 * May be modified if API design is modified.
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../lib/performance_algorithm.php';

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

// If schema isn't available yet, still return a valid dummy payload.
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

    // Compose instructor-facing dummy-but-consistent summary.
    $completion_rate = $avg_progress > 0 ? min(1.0, max(0.0, $avg_progress / 100.0)) : 0.76;
    $summary = [
        'workload_level' => workload_level_from_deadlines($upcoming_deadlines_total),
        'stress_trend' => stress_trend_from_soon_deadlines($soon_deadlines_total),
        'completion_rate' => $completion_rate,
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

    // Weekly load + per-day stress: from algorithm layer (dummy until algorithm is designed)
    $instructor_course_codes = array_column($course_rows, 'code');
    $instructor_weekly_load = get_instructor_weekly_load($conn, $instructor_course_codes);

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

$completion_rate = $course_count > 0 ? min(1.0, max(0.0, $avg_progress / 100.0)) : 0.82;

$summary = [
    'workload_level' => workload_level_from_deadlines($upcoming_deadlines_total),
    'stress_trend' => stress_trend_from_soon_deadlines($soon_deadlines_total),
    'completion_rate' => $completion_rate
];

// Weekly load + per-day stress: from algorithm layer (dummy until algorithm is designed)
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
$weekly_load = get_student_weekly_load($user_id, $conn, array_values($student_course_codes));

$conn->close();
send_json_response([
    'success' => true,
    'role' => 'student',
    'summary' => $summary,
    'weekly_load' => $weekly_load,
    'courses' => $courses_payload
], 200);


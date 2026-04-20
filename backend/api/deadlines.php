<?php
/**
 * Deadlines API Endpoint
 * Returns deadlines for the authenticated user.
 * Optional: ?course_id=N — only deadlines for that course (must belong to user).
 *
 * Instructors: deadlines for all courses they own (includes student-uploaded rows for those
 * courses, deduped by course + title + due time). Students: only their own rows (user_id).
 *
 * Students + ?course_id= also receive course_assignments (same JSON shape), when they appear
 * on course_roster for an instructor section with matching course code — instructor deadlines
 * for that section. Personal deadlines stay in deadlines (e.g. course home “Reminders”).
 *
 * Students without course_id: deadlines include personal rows plus instructor section rows
 * from every course_roster enrollment (same source as course_assignments), deduped by
 * course_code + title + due_date so the homepage “Upcoming Deadlines” matches course home.
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/course_roster_lib.php';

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

$user_id = (int) $user['id'];

/**
 * @param array $user
 * @return bool
 */
function deadlines_user_is_instructor($user) {
    $role = isset($user['role']) ? (string) $user['role'] : '';
    if ($role === 'instructor') {
        return true;
    }
    $email = strtolower((string) ($user['email'] ?? ''));
    $fallback = ['testinstructor@example.com', 'instructor@example.com', 'emptyinstructor@example.com'];
    return in_array($email, $fallback, true);
}

$is_instructor = deadlines_user_is_instructor($user);

/**
 * @param mysqli $conn
 * @param string $name
 * @return bool
 */
function deadlines_table_exists($conn, $name) {
    $name = preg_replace('/[^a-zA-Z0-9_]/', '', $name);
    if ($name === '') {
        return false;
    }
    $r = $conn->query("SHOW TABLES LIKE '" . $conn->real_escape_string($name) . "'");
    return $r && $r->num_rows > 0;
}

$course_code_filter = null;
$course_id_param = isset($_GET['course_id']) ? (int) $_GET['course_id'] : 0;
if ($course_id_param > 0) {
    $cstmt = $conn->prepare('SELECT code FROM courses WHERE id = ? AND user_id = ? LIMIT 1');
    if ($cstmt === false) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Database error'], 500);
    }
    $cstmt->bind_param('ii', $course_id_param, $user_id);
    $cstmt->execute();
    $crow = $cstmt->get_result()->fetch_assoc();
    $cstmt->close();
    if ($crow === null) {
        $conn->close();
        send_json_response(['success' => false, 'message' => 'Course not found'], 404);
    }
    $course_code_filter = $crow['code'];
}

$has_event_kind = false;
$ek = $conn->query("SHOW COLUMNS FROM deadlines LIKE 'event_kind'");
if ($ek && $ek->num_rows > 0) {
    $has_event_kind = true;
}

$select_d = $has_event_kind
    ? 'd.id, d.title, d.course_code, d.due_date, d.color, d.event_kind'
    : 'd.id, d.title, d.course_code, d.due_date, d.color';

if ($course_code_filter !== null) {
    if ($is_instructor) {
        $sql = "SELECT $select_d FROM deadlines d
                INNER JOIN courses c ON c.code = d.course_code AND c.user_id = ?
                WHERE c.id = ?
                ORDER BY d.due_date ASC";
        $stmt = $conn->prepare($sql);
        if ($stmt === false) {
            $conn->close();
            send_json_response(['success' => false, 'message' => 'Database error'], 500);
        }
        $stmt->bind_param('ii', $user_id, $course_id_param);
    } else {
        $select_cols = $has_event_kind
            ? 'id, title, course_code, due_date, color, event_kind'
            : 'id, title, course_code, due_date, color';
        $sql = "SELECT $select_cols FROM deadlines WHERE user_id = ? AND course_code = ? ORDER BY due_date ASC";
        $stmt = $conn->prepare($sql);
        if ($stmt === false) {
            $conn->close();
            send_json_response(['success' => false, 'message' => 'Database error'], 500);
        }
        $stmt->bind_param('is', $user_id, $course_code_filter);
    }
} else {
    if ($is_instructor) {
        $sql = "SELECT $select_d FROM deadlines d
                INNER JOIN courses c ON c.code = d.course_code AND c.user_id = ?
                ORDER BY d.due_date ASC";
        $stmt = $conn->prepare($sql);
        if ($stmt === false) {
            $conn->close();
            send_json_response(['success' => false, 'message' => 'Database error'], 500);
        }
        $stmt->bind_param('i', $user_id);
    } else {
        $select_cols = $has_event_kind
            ? 'id, title, course_code, due_date, color, event_kind'
            : 'id, title, course_code, due_date, color';
        $sql = "SELECT $select_cols FROM deadlines WHERE user_id = ? ORDER BY due_date ASC";
        $stmt = $conn->prepare($sql);
        if ($stmt === false) {
            $conn->close();
            send_json_response(['success' => false, 'message' => 'Database error'], 500);
        }
        $stmt->bind_param('i', $user_id);
    }
}

$stmt->execute();
$result = $stmt->get_result();

/**
 * @param array $row
 * @param bool $has_event_kind
 * @return array
 */
function deadline_payload_from_row($row, $has_event_kind) {
    $dt = new DateTime($row['due_date']);
    $date_formatted = $dt->format('M j') . ' · ' . $dt->format('g:i A');
    $date_short = $dt->format('M j');
    $due_ts = strtotime($row['due_date']);
    $now = time();
    if ($due_ts >= $now) {
        $status = 'upcoming';
    } else {
        $days_past = (int) floor(($now - $due_ts) / 86400);
        $status = ($days_past <= 14) ? 'overdue' : 'completed';
    }

    $color = $row['color'];
    $stress = 'moderate';
    if ($color === 'red') {
        $stress = 'heavy';
    } elseif ($color === 'green') {
        $stress = 'light';
    } elseif ($color === 'yellow') {
        $stress = 'moderate';
    }

    $event_kind = 'assignment';
    if ($has_event_kind && isset($row['event_kind']) && $row['event_kind'] === 'exam') {
        $event_kind = 'exam';
    } elseif (!$has_event_kind) {
        $t = strtolower($row['title']);
        if (strpos($t, 'exam') !== false || strpos($t, 'midterm') !== false || strpos($t, 'final exam') !== false) {
            $event_kind = 'exam';
        }
    }

    $payload = [
        'id' => (int) $row['id'],
        'title' => $row['title'],
        'course' => $row['course_code'],
        'date' => $date_formatted,
        'date_short' => $date_short,
        'due_date_iso' => $dt->format('c'),
        'color' => $color,
        'status' => $status,
        'stress_weight' => $stress,
        'event_kind' => $event_kind,
    ];

    if (array_key_exists('grade', $row)) {
        $payload['grade'] = $row['grade'] !== null ? (int) $row['grade'] : null;
    }
    if (array_key_exists('max_grade', $row)) {
        $payload['max_grade'] = $row['max_grade'] !== null ? (int) $row['max_grade'] : 100;
    }

    return $payload;
}

$rows = [];
while ($row = $result->fetch_assoc()) {
    $rows[] = $row;
}

$stmt->close();

/** Student dashboard: merge instructor assignments from all roster enrollments into $rows */
if (!$is_instructor && $course_id_param === 0 && deadlines_table_exists($conn, 'course_roster')) {
    $has_dg = deadlines_table_exists($conn, 'deadline_grades');
    if ($has_dg) {
        $sql_all = "SELECT $select_d, dg.grade, dg.max_grade
            FROM course_roster cr
            INNER JOIN courses ic ON ic.id = cr.instructor_course_id
            INNER JOIN deadlines d ON d.user_id = ic.user_id AND d.course_code = ic.code
            LEFT JOIN deadline_grades dg ON dg.deadline_id = d.id AND dg.student_user_id = cr.student_user_id
            WHERE cr.student_user_id = ?
            ORDER BY d.due_date ASC";
    } else {
        $sql_all = "SELECT $select_d
            FROM course_roster cr
            INNER JOIN courses ic ON ic.id = cr.instructor_course_id
            INNER JOIN deadlines d ON d.user_id = ic.user_id AND d.course_code = ic.code
            WHERE cr.student_user_id = ?
            ORDER BY d.due_date ASC";
    }
    $st_all = $conn->prepare($sql_all);
    if ($st_all) {
        $st_all->bind_param('i', $user_id);
        $st_all->execute();
        $res_all = $st_all->get_result();
        $seen_key = [];
        foreach ($rows as $r0) {
            $seen_key[roster_normalize_course_code_key($r0['course_code']) . "\0" . $r0['title'] . "\0" . $r0['due_date']] = true;
        }
        if ($res_all) {
            while ($r = $res_all->fetch_assoc()) {
                $key = roster_normalize_course_code_key($r['course_code']) . "\0" . $r['title'] . "\0" . $r['due_date'];
                if (isset($seen_key[$key])) {
                    continue;
                }
                $seen_key[$key] = true;
                $rows[] = $r;
            }
        }
        $st_all->close();
        if (count($rows) > 0) {
            usort($rows, function ($a, $b) {
                return strcmp((string) $a['due_date'], (string) $b['due_date']);
            });
        }
    }
}

/** Deduplicate: many students can share the same assignment row pattern */
if ($is_instructor && count($rows) > 0) {
    $seen = [];
    $deduped = [];
    foreach ($rows as $row) {
        $key = $row['course_code'] . "\0" . $row['title'] . "\0" . $row['due_date'];
        if (isset($seen[$key])) {
            continue;
        }
        $seen[$key] = true;
        $deduped[] = $row;
    }
    $rows = $deduped;
}

$course_assignments_payload = [];

/** Roster-enrolled student: instructor’s section deadlines for assignments panel */
if (!$is_instructor && $course_id_param > 0 && $course_code_filter !== null && deadlines_table_exists($conn, 'course_roster')) {
    $roster_sql = 'SELECT ic.id AS instructor_course_id, ic.user_id AS instructor_user_id, ic.code AS ic_code
        FROM course_roster cr
        INNER JOIN courses ic ON ic.id = cr.instructor_course_id
        WHERE cr.student_user_id = ?';
    $rst = $conn->prepare($roster_sql);
    $ro = null;
    if ($rst) {
        $rst->bind_param('i', $user_id);
        $rst->execute();
        $rres = $rst->get_result();
        $wantKey = roster_normalize_course_code_key($course_code_filter);
        if ($rres) {
            while ($cand = $rres->fetch_assoc()) {
                if (roster_normalize_course_code_key($cand['ic_code'] ?? '') === $wantKey) {
                    unset($cand['ic_code']);
                    $ro = $cand;
                    break;
                }
            }
        }
        $rst->close();
        if ($ro && !empty($ro['instructor_course_id']) && !empty($ro['instructor_user_id'])) {
            $icu = (int) $ro['instructor_user_id'];
            $ici = (int) $ro['instructor_course_id'];
            $has_dg = deadlines_table_exists($conn, 'deadline_grades');
            if ($has_dg) {
                $sql_ic = "SELECT $select_d, dg.grade, dg.max_grade FROM deadlines d
                    INNER JOIN courses c ON c.code = d.course_code AND c.user_id = ?
                    LEFT JOIN deadline_grades dg ON dg.deadline_id = d.id AND dg.student_user_id = ?
                    WHERE c.id = ?
                    ORDER BY d.due_date ASC";
            } else {
                $sql_ic = "SELECT $select_d FROM deadlines d
                    INNER JOIN courses c ON c.code = d.course_code AND c.user_id = ?
                    WHERE c.id = ?
                    ORDER BY d.due_date ASC";
            }
            $st_ic = $conn->prepare($sql_ic);
            if ($st_ic) {
                if ($has_dg) {
                    $st_ic->bind_param('iii', $icu, $user_id, $ici);
                } else {
                    $st_ic->bind_param('ii', $icu, $ici);
                }
                $st_ic->execute();
                $res_ic = $st_ic->get_result();
                $iro = [];
                if ($res_ic) {
                    while ($r = $res_ic->fetch_assoc()) {
                        $iro[] = $r;
                    }
                }
                $st_ic->close();
                if (count($iro) > 0) {
                    $seen_ic = [];
                    $ded_ic = [];
                    foreach ($iro as $row) {
                        $key = $row['course_code'] . "\0" . $row['title'] . "\0" . $row['due_date'];
                        if (isset($seen_ic[$key])) {
                            continue;
                        }
                        $seen_ic[$key] = true;
                        $ded_ic[] = $row;
                    }
                    foreach ($ded_ic as $row) {
                        $pl = deadline_payload_from_row($row, $has_event_kind);
                        $pl['assignment_source'] = 'instructor';
                        $course_assignments_payload[] = $pl;
                    }
                }
            }
        }
    }
}

$conn->close();

$deadlines = [];
foreach ($rows as $row) {
    $deadlines[] = deadline_payload_from_row($row, $has_event_kind);
}

$out = ['success' => true, 'deadlines' => $deadlines];
if (!$is_instructor && $course_id_param > 0) {
    $out['course_assignments'] = $course_assignments_payload;
}

send_json_response($out, 200);

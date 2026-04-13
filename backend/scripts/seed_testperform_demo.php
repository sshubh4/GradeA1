<?php
/**
 * Demo data for My Performance testing (student account + instructor sections + tracking).
 *
 * Creates / updates:
 *   - testperform@buffalo.edu (student) — courses, deadlines, activity logs, daily check-in
 *   - performdemo-instructor@buffalo.edu (instructor) — canonical course rows; student is on roster
 *
 * Login (after seed):
 *   Student:    testperform@buffalo.edu / TestPerform123!
 *   Instructor: performdemo-instructor@buffalo.edu / PerformDemo123!
 *
 * Usage (from repo root):
 *   php backend/scripts/seed_testperform_demo.php
 *   php backend/scripts/seed_testperform_demo.php --force   # replace existing demo rows for these users
 */

require_once __DIR__ . '/../db_connection.php';

const STUDENT_EMAIL = 'testperform@buffalo.edu';
const STUDENT_PASSWORD = 'TestPerform123!';
const INSTRUCTOR_EMAIL = 'performdemo-instructor@buffalo.edu';
const INSTRUCTOR_PASSWORD = 'PerformDemo123!';

$force = in_array('--force', $argv, true);

$conn = get_db_connection();
if ($conn === null) {
    die("Error: Database connection failed\n");
}

function run_sql_file(mysqli $conn, $path) {
    $sql = file_get_contents($path);
    if ($sql === false || !$conn->multi_query($sql)) {
        return false;
    }
    do {
        if ($result = $conn->store_result()) {
            $result->free();
        }
    } while ($conn->next_result());
    return true;
}

function ensure_column_exists(mysqli $conn, $table, $column, $alter_sql) {
    $esc = $conn->real_escape_string($column);
    $r = $conn->query("SHOW COLUMNS FROM `$table` LIKE '$esc'");
    if ($r && $r->num_rows === 0) {
        $conn->query($alter_sql);
    }
}

/** @return DateTime Week Monday 00:00:00 */
function demo_monday_this_week() {
    $tz = new DateTimeZone(date_default_timezone_get());
    $d = new DateTime('now', $tz);
    $d->setTime(0, 0, 0);
    $w = (int) $d->format('w');
    $off = $w === 0 ? -6 : 1 - $w;
    $d->modify((string) $off . ' days');
    return $d;
}

/** @param DateTime $monday */
function demo_due_at(DateTime $monday, $addDays, $hms) {
    $d = clone $monday;
    $d->modify('+' . (int) $addDays . ' days');
    $parts = explode(':', $hms);
    $h = isset($parts[0]) ? (int) $parts[0] : 0;
    $m = isset($parts[1]) ? (int) $parts[1] : 0;
    $s = isset($parts[2]) ? (int) $parts[2] : 0;
    $d->setTime($h, $m, $s);
    return $d->format('Y-m-d H:i:s');
}

function ymd_add(DateTime $monday, $addDays) {
    $d = clone $monday;
    $d->modify('+' . (int) $addDays . ' days');
    return $d->format('Y-m-d');
}

// --- Schema (idempotent) ---
$schemaDir = __DIR__ . '/../schema';
foreach (['users.sql', 'courses.sql', 'deadlines.sql'] as $f) {
    $p = $schemaDir . '/' . $f;
    if (file_exists($p) && !run_sql_file($conn, $p)) {
        die("Error applying $f: " . $conn->error . "\n");
    }
}
if (file_exists($schemaDir . '/migrate_course_roster.sql')) {
    run_sql_file($conn, $schemaDir . '/migrate_course_roster.sql');
}
if (file_exists($schemaDir . '/migrate_student_performance_tracking.sql')) {
    run_sql_file($conn, $schemaDir . '/migrate_student_performance_tracking.sql');
}

ensure_column_exists($conn, 'courses', 'instructor_name', 'ALTER TABLE courses ADD COLUMN instructor_name VARCHAR(255) NULL');
ensure_column_exists($conn, 'deadlines', 'event_kind', "ALTER TABLE deadlines ADD COLUMN event_kind VARCHAR(16) NOT NULL DEFAULT 'assignment'");
ensure_column_exists($conn, 'courses', 'grading_criteria', 'ALTER TABLE courses ADD COLUMN grading_criteria TEXT NULL');
ensure_column_exists($conn, 'courses', 'course_start_date', 'ALTER TABLE courses ADD COLUMN course_start_date DATE NULL');
ensure_column_exists($conn, 'courses', 'course_end_date', 'ALTER TABLE courses ADD COLUMN course_end_date DATE NULL');
ensure_column_exists($conn, 'courses', 'schedule_days', 'ALTER TABLE courses ADD COLUMN schedule_days VARCHAR(64) NULL');
ensure_column_exists($conn, 'courses', 'schedule_start', 'ALTER TABLE courses ADD COLUMN schedule_start VARCHAR(16) NULL');
ensure_column_exists($conn, 'courses', 'schedule_end', 'ALTER TABLE courses ADD COLUMN schedule_end VARCHAR(16) NULL');

$roleCol = $conn->query("SHOW COLUMNS FROM users LIKE 'role'");
$hasRole = $roleCol && $roleCol->num_rows > 0;
if (!$hasRole) {
    $m = __DIR__ . '/migrate_add_role.sql';
    if (file_exists($m) && !run_sql_file($conn, $m)) {
        echo "Warning: could not apply migrate_add_role.sql: " . $conn->error . "\n";
    }
    $roleCol2 = $conn->query("SHOW COLUMNS FROM users LIKE 'role'");
    $hasRole = $roleCol2 && $roleCol2->num_rows > 0;
}

function upsert_user(mysqli $conn, $email, $password, $username, $role, $hasRole) {
    $email = strtolower(trim($email));
    $stmt = $conn->prepare('SELECT id FROM users WHERE email = ?');
    $stmt->bind_param('s', $email);
    $stmt->execute();
    $res = $stmt->get_result();
    $hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);
    if ($res->num_rows > 0) {
        $id = (int) $res->fetch_assoc()['id'];
        $stmt->close();
        if ($hasRole) {
            $up = $conn->prepare('UPDATE users SET password_hash = ?, role = ? WHERE id = ?');
            $up->bind_param('ssi', $hash, $role, $id);
            $up->execute();
            $up->close();
        } else {
            $up = $conn->prepare('UPDATE users SET password_hash = ? WHERE id = ?');
            $up->bind_param('si', $hash, $id);
            $up->execute();
            $up->close();
        }
        echo "Updated user: $email (ID $id), role=" . ($hasRole ? $role : 'n/a') . "\n";
        return $id;
    }
    $stmt->close();
    if ($hasRole) {
        $ins = $conn->prepare('INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)');
        $ins->bind_param('ssss', $username, $email, $hash, $role);
    } else {
        $ins = $conn->prepare('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)');
        $ins->bind_param('sss', $username, $email, $hash);
    }
    $ins->execute();
    $id = (int) $conn->insert_id;
    $ins->close();
    echo "Created user: $email (ID $id)\n";
    return $id;
}

$instructorId = upsert_user(
    $conn,
    INSTRUCTOR_EMAIL,
    INSTRUCTOR_PASSWORD,
    'performdemo-instructor',
    'instructor',
    $hasRole
);
$studentId = upsert_user(
    $conn,
    STUDENT_EMAIL,
    STUDENT_PASSWORD,
    'testperform',
    'student',
    $hasRole
);

if ($studentId === $instructorId) {
    die("Error: student and instructor IDs must differ.\n");
}

if ($hasRole) {
    $ri = $conn->prepare('UPDATE users SET role = ? WHERE id = ?');
    $rInstr = 'instructor';
    $rStud = 'student';
    $ri->bind_param('si', $rInstr, $instructorId);
    $ri->execute();
    $ri->bind_param('si', $rStud, $studentId);
    $ri->execute();
    $ri->close();
}

function table_exists(mysqli $conn, $name) {
    $n = $conn->real_escape_string($name);
    $r = $conn->query("SHOW TABLES LIKE '$n'");
    return $r && $r->num_rows > 0;
}

$rosterExists = table_exists($conn, 'course_roster');
$trackingLogs = table_exists($conn, 'student_activity_logs');
$trackingStress = table_exists($conn, 'daily_stress_checkin');

$chk = $conn->prepare('SELECT COUNT(*) AS c FROM courses WHERE user_id = ?');
$chk->bind_param('i', $studentId);
$chk->execute();
$already = (int) $chk->get_result()->fetch_assoc()['c'];
$chk->close();

if ($already > 0 && !$force) {
    echo "Student already has courses (count=$already). Skipping seed.\n";
    echo "Run with --force to delete demo rows for " . STUDENT_EMAIL . " / " . INSTRUCTOR_EMAIL . " and re-seed.\n";
    $conn->close();
    exit(0);
}

if ($force) {
    echo "Force: clearing demo rows...\n";
    if ($trackingLogs) {
        $conn->query('DELETE FROM student_activity_logs WHERE user_id = ' . (int) $studentId);
    }
    if ($trackingStress) {
        $conn->query('DELETE FROM daily_stress_checkin WHERE user_id = ' . (int) $studentId);
    }
    if ($rosterExists) {
        $conn->query('DELETE FROM course_roster WHERE student_user_id = ' . (int) $studentId);
    }
    $conn->query('DELETE FROM deadlines WHERE user_id = ' . (int) $studentId);
    $conn->query('DELETE FROM deadlines WHERE user_id = ' . (int) $instructorId);
    $conn->query('DELETE FROM courses WHERE user_id = ' . (int) $studentId);
    $conn->query('DELETE FROM courses WHERE user_id = ' . (int) $instructorId);
}

$weekMon = demo_monday_this_week();
$defaultGrading = '40% Homework, 30% Midterm, 30% Final';
$termStart = date('Y-m-d', strtotime('-14 days'));
$termEnd = date('Y-m-d', strtotime('+90 days'));

$instructorCourses = [
    ['CSE 442', 'Software Engineering', 'Mon,Wed', '14:00', '15:20', 72],
    ['MTH 309', 'Introduction to Linear Algebra', 'Tue,Thu', '11:00', '12:20', 68],
];

$insCourse = $conn->prepare(
    'INSERT INTO courses (user_id, code, title, instructor_name, next_class, progress, schedule_days, schedule_start, schedule_end, grading_criteria, course_start_date, course_end_date) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)'
);
$instName = 'Prof. Demo Instructor';
foreach ($instructorCourses as $c) {
    $next = 'See syllabus';
    $insCourse->bind_param(
        'issssissssss',
        $instructorId,
        $c[0],
        $c[1],
        $instName,
        $next,
        $c[5],
        $c[2],
        $c[3],
        $c[4],
        $defaultGrading,
        $termStart,
        $termEnd
    );
    $insCourse->execute();
}
$insCourse->close();

$instCourseIds = [];
$res = $conn->query('SELECT id, code FROM courses WHERE user_id = ' . (int) $instructorId . ' ORDER BY id ASC');
while ($row = $res->fetch_assoc()) {
    $instCourseIds[$row['code']] = (int) $row['id'];
}

$stuCourse = $conn->prepare(
    'INSERT INTO courses (user_id, code, title, instructor_name, next_class, progress, schedule_days, schedule_start, schedule_end, grading_criteria, course_start_date, course_end_date) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)'
);
foreach ($instructorCourses as $c) {
    $next = 'Tomorrow, ' . $c[3];
    $stuCourse->bind_param(
        'issssissssss',
        $studentId,
        $c[0],
        $c[1],
        $instName,
        $next,
        $c[5],
        $c[2],
        $c[3],
        $c[4],
        $defaultGrading,
        $termStart,
        $termEnd
    );
    $stuCourse->execute();
}
$stuCourse->close();

if ($rosterExists) {
    $cr = $conn->prepare('INSERT IGNORE INTO course_roster (instructor_course_id, student_user_id) VALUES (?, ?)');
    foreach ($instCourseIds as $cid) {
        $cr->bind_param('ii', $cid, $studentId);
        $cr->execute();
    }
    $cr->close();
    echo "Linked student to " . count($instCourseIds) . " instructor course(s) via course_roster.\n";
}

$deadlinesStudent = [
    ['Sprint planning writeup', 'CSE 442', demo_due_at($weekMon, 0, '23:59:00'), 'red', 'assignment'],
    ['Linear systems problem set', 'MTH 309', demo_due_at($weekMon, 1, '10:00:00'), 'yellow', 'assignment'],
    ['API milestone demo', 'CSE 442', demo_due_at($weekMon, 2, '17:00:00'), 'red', 'assignment'],
    ['Quiz 2 — eigenvalues', 'MTH 309', demo_due_at($weekMon, 3, '23:59:00'), 'green', 'assignment'],
    ['Team contract revision', 'CSE 442', demo_due_at($weekMon, 4, '23:59:00'), 'yellow', 'assignment'],
    ['Midterm review sheet', 'MTH 309', demo_due_at($weekMon, 5, '14:00:00'), 'red', 'exam'],
    ['Reading reflection', 'CSE 442', demo_due_at($weekMon, 6, '23:59:00'), 'green', 'assignment'],
];

$dins = $conn->prepare('INSERT INTO deadlines (user_id, title, course_code, due_date, color, event_kind) VALUES (?,?,?,?,?,?)');
foreach ($deadlinesStudent as $d) {
    $dins->bind_param('isssss', $studentId, $d[0], $d[1], $d[2], $d[3], $d[4]);
    $dins->execute();
}
$dins->close();

// Mirror deadlines on instructor account (same keys) for roster / instructor views
$dini = $conn->prepare('INSERT INTO deadlines (user_id, title, course_code, due_date, color, event_kind) VALUES (?,?,?,?,?,?)');
foreach ($deadlinesStudent as $d) {
    $dini->bind_param('isssss', $instructorId, $d[0], $d[1], $d[2], $d[3], $d[4]);
    $dini->execute();
}
$dini->close();

$deadlineIdByTitle = [];
$q = $conn->query('SELECT id, title FROM deadlines WHERE user_id = ' . (int) $studentId);
while ($row = $q->fetch_assoc()) {
    $deadlineIdByTitle[$row['title']] = (int) $row['id'];
}

if ($trackingLogs) {
    $logs = [
        [0, 45, 'CSE 442', 'Study', 'Read sprint backlog'],
        [1, 60, 'CSE 442', 'Lab', 'Pair programming session'],
        [2, 35, 'MTH 309', 'Study', 'Problem set warmup'],
        [3, 90, 'CSE 442', 'Class', 'Lecture notes review'],
        [4, 50, 'MTH 309', 'Study', 'Quiz prep'],
        [5, 25, 'CSE 442', 'Reading', 'Syllabus scan'],
    ];
    $logNoDl = $conn->prepare(
        'INSERT INTO student_activity_logs (user_id, occurred_date, duration_minutes, course_code, deadline_id, label, notes) VALUES (?,?,?,?,NULL,?,?)'
    );
    $logWithDl = $conn->prepare(
        'INSERT INTO student_activity_logs (user_id, occurred_date, duration_minutes, course_code, deadline_id, label, notes) VALUES (?,?,?,?,?,?,?)'
    );
    foreach ($logs as $L) {
        $ymd = ymd_add($weekMon, $L[0]);
        $dur = $L[1];
        $cc = $L[2];
        $label = $L[3];
        $notes = $L[4];
        $did = null;
        if ($L[0] === 0 && isset($deadlineIdByTitle['Sprint planning writeup'])) {
            $did = $deadlineIdByTitle['Sprint planning writeup'];
        }
        if ($did === null) {
            $logNoDl->bind_param('isisss', $studentId, $ymd, $dur, $cc, $label, $notes);
            $logNoDl->execute();
        } else {
            $logWithDl->bind_param('isisiss', $studentId, $ymd, $dur, $cc, $did, $label, $notes);
            $logWithDl->execute();
        }
    }
    $logNoDl->close();
    $logWithDl->close();
    echo "Inserted activity log entries for current week.\n";
} else {
    echo "student_activity_logs table missing — run backend/schema/migrate_student_performance_tracking.sql\n";
}

if ($trackingStress) {
    $today = (new DateTime('now', new DateTimeZone(date_default_timezone_get())))->format('Y-m-d');
    $conn->query('DELETE FROM daily_stress_checkin WHERE user_id = ' . (int) $studentId . " AND checkin_date = '" . $conn->real_escape_string($today) . "'");
    $st = $conn->prepare('INSERT INTO daily_stress_checkin (user_id, checkin_date, score_1_5, mood) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE score_1_5 = VALUES(score_1_5), mood = VALUES(mood)');
    $score = 3;
    $mood = 'Focused';
    $st->bind_param('isis', $studentId, $today, $score, $mood);
    $st->execute();
    $st->close();
    echo "Daily stress check-in set for $today.\n";
}

echo "\nDone.\n";
echo 'Log in as ' . STUDENT_EMAIL . ' / ' . STUDENT_PASSWORD . " to view My Performance.\n";
echo 'Instructor account (owns roster sections): ' . INSTRUCTOR_EMAIL . ' / ' . INSTRUCTOR_PASSWORD . "\n";

$conn->close();

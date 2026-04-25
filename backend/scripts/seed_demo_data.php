<?php
/**
 * Seed Demo Data Script
 * Seeds courses and deadlines for a user (demo data for development)
 *
 * Usage: php seed_demo_data.php [email]
 * Example: php seed_demo_data.php test@example.com
 * If no email provided, seeds for the first user in the database
 */

require_once __DIR__ . '/../db_connection.php';

$email = isset($argv[1]) ? trim($argv[1]) : null;

$conn = get_db_connection();
if ($conn === null) {
    die("Error: Database connection failed\n");
}

// Create courses table if not exists
$courses_schema = file_get_contents(__DIR__ . '/../schema/courses.sql');
if ($courses_schema === false || !$conn->multi_query($courses_schema)) {
    die("Error creating courses table: " . $conn->error . "\n");
}
do {
    if ($result = $conn->store_result()) {
        $result->free();
    }
} while ($conn->next_result());

// Create deadlines table if not exists
$deadlines_schema = file_get_contents(__DIR__ . '/../schema/deadlines.sql');
if ($deadlines_schema === false || !$conn->multi_query($deadlines_schema)) {
    die("Error creating deadlines table: " . $conn->error . "\n");
}
do {
    if ($result = $conn->store_result()) {
        $result->free();
    }
} while ($conn->next_result());

// Optional columns for course home (idempotent)
function ensure_column_exists($conn, $table, $column, $alter_sql) {
    $esc = $conn->real_escape_string($column);
    $r = $conn->query("SHOW COLUMNS FROM `$table` LIKE '$esc'");
    if ($r && $r->num_rows === 0) {
        $conn->query($alter_sql);
    }
}
ensure_column_exists($conn, 'courses', 'instructor_name', 'ALTER TABLE courses ADD COLUMN instructor_name VARCHAR(255) NULL');
ensure_column_exists($conn, 'deadlines', 'event_kind', "ALTER TABLE deadlines ADD COLUMN event_kind VARCHAR(16) NOT NULL DEFAULT 'assignment'");
ensure_column_exists($conn, 'courses', 'grading_criteria', 'ALTER TABLE courses ADD COLUMN grading_criteria TEXT NULL');
ensure_column_exists($conn, 'courses', 'course_start_date', 'ALTER TABLE courses ADD COLUMN course_start_date DATE NULL');
ensure_column_exists($conn, 'courses', 'course_end_date', 'ALTER TABLE courses ADD COLUMN course_end_date DATE NULL');

// Find user
if ($email !== null && $email !== '') {
    $stmt = $conn->prepare("SELECT id FROM users WHERE email = ?");
    $stmt->bind_param("s", $email);
    $stmt->execute();
    $result = $stmt->get_result();
} else {
    $result = $conn->query("SELECT id FROM users ORDER BY id ASC LIMIT 1");
}

if ($result === false || $result->num_rows === 0) {
    $conn->close();
    die("Error: No user found. Create a user first with create_test_user.php\n");
}

$user = $result->fetch_assoc();
$user_id = (int) $user['id'];
if (isset($stmt)) {
    $stmt->close();
}

// Check if user already has courses (idempotent - skip if already seeded)
$check = $conn->prepare("SELECT COUNT(*) AS cnt FROM courses WHERE user_id = ?");
$check->bind_param("i", $user_id);
$check->execute();
$count = $check->get_result()->fetch_assoc()['cnt'];
$check->close();

if ($count > 0) {
    echo "User (ID: $user_id) already has demo data. Skipping.\n";
    echo "To re-seed, delete existing courses and deadlines first.\n";
    $conn->close();
    exit(0);
}

/** Monday 00:00:00 in server default timezone (week starts Monday). */
function seed_demo_monday_this_week() {
    $tz = new DateTimeZone(date_default_timezone_get());
    $d = new DateTime('now', $tz);
    $d->setTime(0, 0, 0);
    $w = (int) $d->format('w');
    $off = $w === 0 ? -6 : 1 - $w;
    $d->modify((string) $off . ' days');
    return $d;
}

/** @param DateTime $monday Start of week (Monday)
 * @param int $addDays 0 = Monday … 6 = Sunday
 * @param string $hms 'HH:MM:SS' or 'HH:MM'
 */
function seed_demo_due_at(DateTime $monday, $addDays, $hms) {
    $d = clone $monday;
    $d->modify('+' . (int) $addDays . ' days');
    $parts = explode(':', $hms);
    $h = isset($parts[0]) ? (int) $parts[0] : 0;
    $m = isset($parts[1]) ? (int) $parts[1] : 0;
    $s = isset($parts[2]) ? (int) $parts[2] : 0;
    $d->setTime($h, $m, $s);
    return $d->format('Y-m-d H:i:s');
}

// Deadlines are anchored to the current calendar week so Weekly Stress Forecast / sidebar stay in sync any time of year.
$week_monday = seed_demo_monday_this_week();

// Instructor-specific seed (courses they teach, grading/management deadlines)
$is_instructor = (strtolower($email ?? '') === 'testinstructor@example.com' || strtolower($email ?? '') === 'instructor@example.com');

if ($is_instructor) {
    $courses = [
        ['CSE 442', 'Database Systems', 'Dr. Smith', 'Mon & Wed, 10:00 AM', 45],
        ['CSE 101', 'Introduction to Programming', 'Dr. Jones', 'Tue & Thu, 2:00 PM', 60],
    ];
    $deadlines = [
        ['Grade Homework 3', 'CSE 442', seed_demo_due_at($week_monday, 0, '17:00:00'), 'red', 'assignment'],
        ['Office Hours - CSE 101', 'CSE 101', seed_demo_due_at($week_monday, 1, '14:00:00'), 'yellow', 'assignment'],
        ['Submit Midterm Grades', 'CSE 442', seed_demo_due_at($week_monday, 2, '23:59:00'), 'red', 'assignment'],
        ['Review Project Proposals', 'CSE 442', seed_demo_due_at($week_monday, 3, '17:00:00'), 'green', 'assignment'],
        ['Department Meeting', 'CSE 101', seed_demo_due_at($week_monday, 4, '10:00:00'), 'yellow', 'assignment'],
        ['Final Exam Prep', 'CSE 442', seed_demo_due_at($week_monday, 5, '23:59:00'), 'red', 'exam'],
    ];
} else {
    // Student seed (CSE 442 and MTH 309)
    $courses = [
        ['CSE 442', 'Database Systems', 'Dr. Anderson', 'Tomorrow, 10:00 AM', 68],
        ['MTH 309', 'Linear Algebra', 'Prof. Lee', 'Friday, 2:00 PM', 75],
    ];
    $deadlines = [
        ['Database Design Project', 'CSE 442', seed_demo_due_at($week_monday, 0, '23:59:00'), 'red', 'assignment'],
        ['Linear Algebra Quiz', 'MTH 309', seed_demo_due_at($week_monday, 1, '10:00:00'), 'yellow', 'assignment'],
        ['Lab Report Submission', 'CSE 442', seed_demo_due_at($week_monday, 2, '23:59:00'), 'green', 'assignment'],
        ['Problem Set 4', 'MTH 309', seed_demo_due_at($week_monday, 3, '23:59:00'), 'green', 'assignment'],
        ['Final Project Proposal', 'CSE 442', seed_demo_due_at($week_monday, 4, '23:59:00'), 'red', 'assignment'],
        ['Midterm Exam', 'MTH 309', seed_demo_due_at($week_monday, 5, '14:00:00'), 'red', 'exam'],
    ];
}

$default_grading = "40% Homework, 30% Midterm, 30% Final";
$stmt = $conn->prepare("INSERT INTO courses (user_id, code, title, instructor_name, next_class, progress, grading_criteria, course_start_date, course_end_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
foreach ($courses as $c) {
    $start = date('Y-m-d', strtotime('-14 days'));
    $end = date('Y-m-d', strtotime('+90 days'));
    $stmt->bind_param("issssisss", $user_id, $c[0], $c[1], $c[2], $c[3], $c[4], $default_grading, $start, $end);
    $stmt->execute();
}
$stmt->close();

$stmt = $conn->prepare("INSERT INTO deadlines (user_id, title, course_code, due_date, color, event_kind) VALUES (?, ?, ?, ?, ?, ?)");
foreach ($deadlines as $d) {
    $stmt->bind_param("isssss", $user_id, $d[0], $d[1], $d[2], $d[3], $d[4]);
    $stmt->execute();
}
$stmt->close();

echo "Demo data seeded successfully for user ID: $user_id" . ($is_instructor ? " (instructor)" : "") . "\n";
echo "Courses: " . count($courses) . "\n";
echo "Deadlines: " . count($deadlines) . "\n";

$conn->close();

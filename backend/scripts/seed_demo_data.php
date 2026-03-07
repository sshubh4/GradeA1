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

// Instructor-specific seed (courses they teach, grading/management deadlines)
$is_instructor = (strtolower($email ?? '') === 'testinstructor@example.com' || strtolower($email ?? '') === 'instructor@example.com');

if ($is_instructor) {
    $courses = [
        ['CSE 442', 'Database Systems', 'Mon & Wed, 10:00 AM', 45],
        ['CSE 101', 'Introduction to Programming', 'Tue & Thu, 2:00 PM', 60],
    ];
    $deadlines = [
        ['Grade Homework 3', 'CSE 442', '2026-02-09 17:00:00', 'red'],
        ['Office Hours - CSE 101', 'CSE 101', '2026-02-10 14:00:00', 'yellow'],
        ['Submit Midterm Grades', 'CSE 442', '2026-02-14 23:59:00', 'red'],
        ['Review Project Proposals', 'CSE 442', '2026-02-16 17:00:00', 'green'],
        ['Department Meeting', 'CSE 101', '2026-02-18 10:00:00', 'yellow'],
        ['Final Exam Prep', 'CSE 442', '2026-02-22 23:59:00', 'red'],
    ];
} else {
    // Student seed (CSE 442 and MTH 309)
    $courses = [
        ['CSE 442', 'Database Systems', 'Tomorrow, 10:00 AM', 68],
        ['MTH 309', 'Linear Algebra', 'Friday, 2:00 PM', 75],
    ];
    $deadlines = [
        ['Database Design Project', 'CSE 442', '2026-02-08 23:59:00', 'red'],
        ['Linear Algebra Quiz', 'MTH 309', '2026-02-10 10:00:00', 'yellow'],
        ['Lab Report Submission', 'CSE 442', '2026-02-12 23:59:00', 'green'],
        ['Problem Set 4', 'MTH 309', '2026-02-15 23:59:00', 'green'],
        ['Final Project Proposal', 'CSE 442', '2026-02-18 23:59:00', 'red'],
        ['Midterm Exam', 'MTH 309', '2026-02-20 14:00:00', 'red'],
    ];
}

$stmt = $conn->prepare("INSERT INTO courses (user_id, code, title, next_class, progress) VALUES (?, ?, ?, ?, ?)");
foreach ($courses as $c) {
    $stmt->bind_param("isssi", $user_id, $c[0], $c[1], $c[2], $c[3]);
    $stmt->execute();
}
$stmt->close();

$stmt = $conn->prepare("INSERT INTO deadlines (user_id, title, course_code, due_date, color) VALUES (?, ?, ?, ?, ?)");
foreach ($deadlines as $d) {
    $stmt->bind_param("issss", $user_id, $d[0], $d[1], $d[2], $d[3]);
    $stmt->execute();
}
$stmt->close();

echo "Demo data seeded successfully for user ID: $user_id" . ($is_instructor ? " (instructor)" : "") . "\n";
echo "Courses: " . count($courses) . "\n";
echo "Deadlines: " . count($deadlines) . "\n";

$conn->close();

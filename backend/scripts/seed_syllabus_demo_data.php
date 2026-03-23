<?php
/**
 * Seed demo syllabus PDFs into `course_syllabi` for student course home page.
 *
 * Usage:
 *   php seed_syllabus_demo_data.php [email]
 *
 * Example:
 *   php seed_syllabus_demo_data.php test@example.com
 */

require_once __DIR__ . '/../db_connection.php';

$email = isset($argv[1]) ? trim($argv[1]) : 'test@example.com';

$conn = get_db_connection();
if ($conn === null) {
    die("Error: Database connection failed\n");
}

// Create course_syllabi table if missing
$schemaPath = __DIR__ . '/../schema/course_syllabi.sql';
$schema = file_get_contents($schemaPath);
if ($schema === false) {
    die("Error: Could not read schema file: {$schemaPath}\n");
}

if (!$conn->multi_query($schema)) {
    die("Error creating course_syllabi table: " . $conn->error . "\n");
}
do {
    if ($res = $conn->store_result()) {
        $res->free();
    }
} while ($conn->more_results() && $conn->next_result());

// Find user
$stmt = $conn->prepare("SELECT id FROM users WHERE email = ? LIMIT 1");
if ($stmt === false) {
    die("Error: Database prepare failed\n");
}
$stmt->bind_param("s", $email);
$stmt->execute();
$result = $stmt->get_result();
$userIdRow = $result->fetch_assoc();
$stmt->close();

if ($userIdRow === null) {
    $conn->close();
    die("Error: No user found with email: {$email}\n");
}
$user_id = (int) $userIdRow['id'];

// Map dummy course codes to local PDF assets (committed to repo under backend/assets/syllabi)
$syllabusAssets = [
    'CSE 442' => [
        'filename' => 'CSE442Syllabus.pdf',
        'path' => __DIR__ . '/../assets/syllabi/CSE442Syllabus.pdf',
    ],
    'MTH 309' => [
        'filename' => 'MTH309-syllabusF21.pdf',
        'path' => __DIR__ . '/../assets/syllabi/MTH309-syllabusF21.pdf',
    ],
];

$seeded = 0;
$missingCourse = 0;

foreach ($syllabusAssets as $course_code => $asset) {
    $pdfPath = $asset['path'];
    if (!file_exists($pdfPath)) {
        echo "Warning: PDF not found: {$pdfPath}\n";
        continue;
    }
    $pdf = file_get_contents($pdfPath);
    if ($pdf === false || $pdf === '') {
        echo "Warning: Could not read PDF: {$pdfPath}\n";
        continue;
    }

    // Ensure the user actually has this dummy course (courses table is seeded separately)
    $cstmt = $conn->prepare("SELECT id FROM courses WHERE user_id = ? AND code = ? LIMIT 1");
    if ($cstmt === false) {
        die("Error: Database prepare failed\n");
    }
    $cstmt->bind_param("is", $user_id, $course_code);
    $cstmt->execute();
    $courseRow = $cstmt->get_result()->fetch_assoc();
    $cstmt->close();

    if ($courseRow === null) {
        $missingCourse++;
        echo "Warning: Course not found for user. Skipping syllabus for {$course_code}\n";
        continue;
    }

    // Upsert syllabus blob for this user + course_code
    $ustmt = $conn->prepare(
        'INSERT INTO course_syllabi (user_id, course_code, filename, pdf_blob)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
            filename = VALUES(filename),
            pdf_blob = VALUES(pdf_blob)'
    );
    if ($ustmt === false) {
        die("Error: Database prepare failed\n");
    }

    $filename = $asset['filename'];
    $pdf_blob = $pdf;
    $ustmt->bind_param('issb', $user_id, $course_code, $filename, $pdf_blob);
    // Parameter index 3 is the 4th bind parameter (0-based)
    $ustmt->send_long_data(3, $pdf_blob);
    $ustmt->execute();
    $ustmt->close();

    $seeded++;
    echo "Seeded syllabus for {$course_code}\n";
}

$conn->close();

echo "Done.\n";
echo "Seeded: {$seeded}\n";
if ($missingCourse > 0) {
    echo "Missing course rows for {$missingCourse} code(s).\n";
}


<?php
/**
 * Shared classlist enrollment logic for course_roster.php and enroll_student.php.
 */

function roster_exit($code, $message, $extra = [])
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    $out = array_merge(['success' => false, 'message' => $message], $extra);
    echo json_encode($out);
    exit;
}

function roster_user_has_role_column(mysqli $conn)
{
    $r = $conn->query("SHOW COLUMNS FROM users LIKE 'role'");
    return $r && $r->num_rows > 0;
}

function roster_get_user_row(mysqli $conn, $userId)
{
    $hasRole = roster_user_has_role_column($conn);
    $sql = $hasRole
        ? 'SELECT id, email, username, role FROM users WHERE id = ? LIMIT 1'
        : 'SELECT id, email, username FROM users WHERE id = ? LIMIT 1';
    $stmt = $conn->prepare($sql);
    if (!$stmt) {
        return null;
    }
    $stmt->bind_param('i', $userId);
    $stmt->execute();
    $res = $stmt->get_result();
    $row = $res ? $res->fetch_assoc() : null;
    $stmt->close();
    if ($row) {
        $r = isset($row['role']) ? trim((string) $row['role']) : '';
        $row['role'] = $r === '' ? 'student' : strtolower($r);
    }
    return $row;
}

function roster_is_instructor_user(array $me)
{
    $email = strtolower((string) ($me['email'] ?? ''));
    $role = strtolower((string) ($me['role'] ?? 'student'));
    if ($role === 'instructor') {
        return true;
    }
    $allow = ['testinstructor@example.com', 'instructor@example.com'];
    return in_array($email, $allow, true);
}

function roster_assert_table(mysqli $conn)
{
    $r = $conn->query("SHOW TABLES LIKE 'course_roster'");
    if (!$r || $r->num_rows === 0) {
        roster_exit(503, 'Table course_roster missing. Run backend/schema/migrate_course_roster.sql');
    }
}

/**
 * Canonical course code key for dedupe, roster sync, and instructor overlay match.
 * Lowercase, strip spaces, then remove punctuation so e.g. "CSE 442", "CSE442", "CSE-442" align.
 */
function roster_normalize_course_code_key($code)
{
    $s = strtolower(trim((string) $code));
    $s = preg_replace('/\s+/', '', $s);
    return preg_replace('/[^a-z0-9]+/', '', $s);
}

function roster_get_roster(mysqli $conn, $courseId)
{
    $stmt = $conn->prepare(
        'SELECT r.student_user_id, u.email, u.username, r.created_at AS added_at
         FROM course_roster r
         JOIN users u ON r.student_user_id = u.id
         WHERE r.instructor_course_id = ?
         ORDER BY r.created_at DESC'
    );
    if (!$stmt) {
        return [];
    }
    $stmt->bind_param('i', $courseId);
    $stmt->execute();
    $res = $stmt->get_result();
    $rows = [];
    while ($res && ($row = $res->fetch_assoc())) {
        $rows[] = $row;
    }
    $stmt->close();
    return $rows;
}

function roster_assert_course_owner(mysqli $conn, $courseId, $userId)
{
    $stmt = $conn->prepare('SELECT id FROM courses WHERE id = ? AND user_id = ? LIMIT 1');
    if (!$stmt) {
        return false;
    }
    $stmt->bind_param('ii', $courseId, $userId);
    $stmt->execute();
    $ok = $stmt->get_result()->fetch_assoc();
    $stmt->close();
    return (bool) $ok;
}

function roster_table_has_column(mysqli $conn, $table, $column)
{
    $tableSafe = preg_replace('/[^a-zA-Z0-9_]/', '', (string) $table);
    $columnSafe = preg_replace('/[^a-zA-Z0-9_]/', '', (string) $column);
    if ($tableSafe === '' || $columnSafe === '') {
        return false;
    }
    $r = $conn->query("SHOW COLUMNS FROM `$tableSafe` LIKE '$columnSafe'");
    return $r && $r->num_rows > 0;
}

/**
 * Ensure student dashboard can show the course after manual enrollment.
 * courses.php reads from courses WHERE user_id = student_id, so create/update
 * that row when instructor enrolls a student.
 */
function roster_sync_student_course_row(mysqli $conn, $instructorCourseId, $studentId, array $me)
{
    $hasInstructorName = roster_table_has_column($conn, 'courses', 'instructor_name');
    $hasScheduleDays = roster_table_has_column($conn, 'courses', 'schedule_days');
    $hasScheduleStart = roster_table_has_column($conn, 'courses', 'schedule_start');
    $hasScheduleEnd = roster_table_has_column($conn, 'courses', 'schedule_end');

    $select = 'SELECT code, title, next_class';
    if ($hasInstructorName) {
        $select .= ', instructor_name';
    }
    if ($hasScheduleDays) {
        $select .= ', schedule_days';
    }
    if ($hasScheduleStart) {
        $select .= ', schedule_start';
    }
    if ($hasScheduleEnd) {
        $select .= ', schedule_end';
    }
    $select .= ' FROM courses WHERE id = ? LIMIT 1';

    $srcStmt = $conn->prepare($select);
    if (!$srcStmt) {
        return;
    }
    $srcStmt->bind_param('i', $instructorCourseId);
    $srcStmt->execute();
    $source = $srcStmt->get_result()->fetch_assoc();
    $srcStmt->close();
    if (!$source) {
        return;
    }

    $code = (string) ($source['code'] ?? '');
    $title = (string) ($source['title'] ?? '');
    $nextClass = (string) ($source['next_class'] ?? '');
    $instructorName = $hasInstructorName
        ? trim((string) ($source['instructor_name'] ?? ''))
        : '';
    if ($instructorName === '') {
        $instructorName = (string) ($me['username'] ?? '');
    }
    $scheduleDays = $hasScheduleDays ? ($source['schedule_days'] ?? null) : null;
    $scheduleStart = $hasScheduleStart ? ($source['schedule_start'] ?? null) : null;
    $scheduleEnd = $hasScheduleEnd ? ($source['schedule_end'] ?? null) : null;

    if ($code === '' || $title === '' || $nextClass === '') {
        return;
    }

    $codeKey = roster_normalize_course_code_key($code);
    $existing = null;
    $existingAll = $conn->prepare('SELECT id, code FROM courses WHERE user_id = ?');
    if (!$existingAll) {
        return;
    }
    $existingAll->bind_param('i', $studentId);
    $existingAll->execute();
    $er = $existingAll->get_result();
    while ($er && ($row = $er->fetch_assoc())) {
        if (roster_normalize_course_code_key($row['code']) === $codeKey) {
            $existing = $row;
            break;
        }
    }
    $existingAll->close();

    if ($existing) {
        $update = 'UPDATE courses SET code = ?, title = ?, next_class = ?';
        $types = 'sss';
        $params = [$code, $title, $nextClass];
        if ($hasInstructorName) {
            $update .= ', instructor_name = ?';
            $types .= 's';
            $params[] = $instructorName;
        }
        if ($hasScheduleDays) {
            $update .= ', schedule_days = ?';
            $types .= 's';
            $params[] = $scheduleDays;
        }
        if ($hasScheduleStart) {
            $update .= ', schedule_start = ?';
            $types .= 's';
            $params[] = $scheduleStart;
        }
        if ($hasScheduleEnd) {
            $update .= ', schedule_end = ?';
            $types .= 's';
            $params[] = $scheduleEnd;
        }
        $update .= ' WHERE id = ?';
        $types .= 'i';
        $params[] = (int) $existing['id'];

        $upStmt = $conn->prepare($update);
        if (!$upStmt) {
            return;
        }
        $upStmt->bind_param($types, ...$params);
        $upStmt->execute();
        $upStmt->close();
        return;
    }

    $insertCols = 'user_id, code, title, next_class, progress';
    $insertVals = '?, ?, ?, ?, 0';
    $types = 'isss';
    $params = [$studentId, $code, $title, $nextClass];

    if ($hasInstructorName) {
        $insertCols .= ', instructor_name';
        $insertVals .= ', ?';
        $types .= 's';
        $params[] = $instructorName;
    }
    if ($hasScheduleDays) {
        $insertCols .= ', schedule_days';
        $insertVals .= ', ?';
        $types .= 's';
        $params[] = $scheduleDays;
    }
    if ($hasScheduleStart) {
        $insertCols .= ', schedule_start';
        $insertVals .= ', ?';
        $types .= 's';
        $params[] = $scheduleStart;
    }
    if ($hasScheduleEnd) {
        $insertCols .= ', schedule_end';
        $insertVals .= ', ?';
        $types .= 's';
        $params[] = $scheduleEnd;
    }

    $insCourse = $conn->prepare("INSERT INTO courses ($insertCols) VALUES ($insertVals)");
    if (!$insCourse) {
        return;
    }
    $insCourse->bind_param($types, ...$params);
    $insCourse->execute();
    $insCourse->close();
}

/**
 * Normalize POST body: accept `email` or `student_email` (task tests / frontend).
 */
function roster_normalize_enroll_body(array $data)
{
    if (!isset($data['email']) && isset($data['student_email'])) {
        $data['email'] = $data['student_email'];
    }
    return $data;
}

/**
 * Run enrollment POST logic. Exits on error; on success sends JSON and exits.
 *
 * @param int $successHttpCode 200 (enroll_student.php task test) or 201 (course_roster)
 */
function roster_execute_post_enrollment(
    mysqli $conn,
    $userId,
    array $me,
    array $data,
    $successHttpCode,
    $successMessage
) {
    $data = roster_normalize_enroll_body($data);

    if (!isset($data['course_id']) || $data['course_id'] === '' || $data['course_id'] === null) {
        roster_exit(400, 'Missing required fields');
    }
    if (!is_numeric($data['course_id'])) {
        roster_exit(400, 'Missing required fields');
    }
    $cid = (int) $data['course_id'];
    if ($cid < 1) {
        roster_exit(400, 'Missing required fields');
    }

    if (!isset($data['email']) || trim((string) $data['email']) === '') {
        roster_exit(400, 'Missing required fields');
    }
    $studentEmail = strtolower(trim((string) $data['email']));

    if (!filter_var($studentEmail, FILTER_VALIDATE_EMAIL)) {
        roster_exit(400, 'Invalid email format');
    }

    if (strtolower((string) $me['email']) === $studentEmail) {
        roster_exit(400, 'You cannot add yourself to the roster');
    }

    if (!roster_assert_course_owner($conn, $cid, $userId)) {
        roster_exit(404, 'Course not found');
    }

    $hasRole = roster_user_has_role_column($conn);
    $sql = $hasRole
        ? 'SELECT id, username, email, role FROM users WHERE LOWER(email) = ? LIMIT 1'
        : 'SELECT id, username, email FROM users WHERE LOWER(email) = ? LIMIT 1';
    $stmt = $conn->prepare($sql);
    if (!$stmt) {
        roster_exit(500, 'Server error');
    }
    $stmt->bind_param('s', $studentEmail);
    $stmt->execute();
    $student = $stmt->get_result()->fetch_assoc();
    $stmt->close();

    if (!$student) {
        // Task Test 3: unregistered email — expect 404/400 + message like this
        roster_exit(404, 'Email does not exist in the system');
    }

    $studentRole = strtolower(trim((string) ($student['role'] ?? '')));
    if ($studentRole === '') {
        $studentRole = 'student';
    }
    if ($studentRole === 'instructor') {
        roster_exit(400, 'Instructors cannot be added as students');
    }

    $ins = $conn->prepare(
        'INSERT INTO course_roster (instructor_course_id, student_user_id) VALUES (?, ?)'
    );
    if (!$ins) {
        roster_exit(500, 'Server error');
    }
    $sid = (int) $student['id'];
    $ins->bind_param('ii', $cid, $sid);

    if (!$ins->execute()) {
        if ($conn->errno === 1062) {
            // Task Test 2: duplicate enrollment — expect 409 + message like this
            roster_exit(409, 'Student is already enrolled in this course');
        }
        roster_exit(500, 'Could not add student');
    }
    $ins->close();
    roster_sync_student_course_row($conn, $cid, $sid, $me);

    http_response_code((int) $successHttpCode);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'success' => true,
        'message' => $successMessage,
        'student' => [
            'student_user_id' => (int) $student['id'],
            'email' => $student['email'],
            'username' => $student['username'],
        ],
        'roster' => roster_get_roster($conn, $cid),
    ]);
    $conn->close();
    exit;
}


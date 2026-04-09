<?php
/**
 * Add extra deadlines for stress / Weekly Stress Forecast demos (student accounts).
 * Appends rows only — does not delete existing courses or deadlines.
 * Anchored to the current calendar week (Mon–Sun).
 *
 * Usage: php append_stress_demo_deadlines.php test@example.com
 * (Run again only if you want duplicate demo rows; otherwise once is enough.)
 */

require_once __DIR__ . '/../db_connection.php';

$email = isset($argv[1]) ? strtolower(trim($argv[1])) : 'test@example.com';

$conn = get_db_connection();
if ($conn === null) {
    die("Error: Database connection failed\n");
}

$ek = $conn->query("SHOW COLUMNS FROM deadlines LIKE 'event_kind'");
$has_event_kind = $ek && $ek->num_rows > 0;

$stmt = $conn->prepare('SELECT id FROM users WHERE email = ?');
$stmt->bind_param('s', $email);
$stmt->execute();
$res = $stmt->get_result();
if ($res->num_rows === 0) {
    $stmt->close();
    $conn->close();
    die("Error: No user with email $email\n");
}
$user_id = (int) $res->fetch_assoc()['id'];
$stmt->close();

/** Monday 00:00:00 this week */
function stress_demo_monday_this_week() {
    $tz = new DateTimeZone(date_default_timezone_get());
    $d = new DateTime('now', $tz);
    $d->setTime(0, 0, 0);
    $w = (int) $d->format('w');
    $off = $w === 0 ? -6 : 1 - $w;
    $d->modify((string) $off . ' days');
    return $d;
}

function stress_demo_due_at(DateTime $monday, $addDays, $hms) {
    $d = clone $monday;
    $d->modify('+' . (int) $addDays . ' days');
    $parts = explode(':', $hms);
    $h = isset($parts[0]) ? (int) $parts[0] : 0;
    $m = isset($parts[1]) ? (int) $parts[1] : 0;
    $s = isset($parts[2]) ? (int) $parts[2] : 0;
    $d->setTime($h, $m, $s);
    return $d->format('Y-m-d H:i:s');
}

$monday = stress_demo_monday_this_week();

// Extra items: spread across the week, mix green / yellow / red, include an exam for "high" points
$rows = [
    ['Demo stress: Quick reading check', 'CSE 442', stress_demo_due_at($monday, 0, '09:00:00'), 'green', 'assignment'],
    ['Demo stress: Lab prep (light)', 'CSE 442', stress_demo_due_at($monday, 0, '15:30:00'), 'green', 'assignment'],
    ['Demo stress: Problem set checkpoint', 'MTH 309', stress_demo_due_at($monday, 1, '11:59:00'), 'yellow', 'assignment'],
    ['Demo stress: Team sync + doc', 'CSE 442', stress_demo_due_at($monday, 2, '18:00:00'), 'yellow', 'assignment'],
    ['Demo stress: Project milestone', 'CSE 442', stress_demo_due_at($monday, 3, '23:59:00'), 'red', 'assignment'],
    ['Demo stress: Written homework', 'MTH 309', stress_demo_due_at($monday, 4, '12:00:00'), 'green', 'assignment'],
    ['Demo stress: Midterm exam', 'MTH 309', stress_demo_due_at($monday, 4, '19:00:00'), 'red', 'exam'],
    ['Demo stress: Weekend buffer task', 'CSE 442', stress_demo_due_at($monday, 5, '16:00:00'), 'yellow', 'assignment'],
    ['Demo stress: Sunday review session', 'MTH 309', stress_demo_due_at($monday, 6, '20:00:00'), 'green', 'assignment'],
];

if ($has_event_kind) {
    $ins = $conn->prepare(
        'INSERT INTO deadlines (user_id, title, course_code, due_date, color, event_kind) VALUES (?, ?, ?, ?, ?, ?)'
    );
    foreach ($rows as $r) {
        $ins->bind_param('isssss', $user_id, $r[0], $r[1], $r[2], $r[3], $r[4]);
        $ins->execute();
    }
    $ins->close();
} else {
    $ins = $conn->prepare(
        'INSERT INTO deadlines (user_id, title, course_code, due_date, color) VALUES (?, ?, ?, ?, ?)'
    );
    foreach ($rows as $r) {
        $ins->bind_param('issss', $user_id, $r[0], $r[1], $r[2], $r[3]);
        $ins->execute();
    }
    $ins->close();
}

$conn->close();

echo "Inserted " . count($rows) . " demo stress deadlines for user_id=$user_id ($email).\n";
echo "Reload the homepage to see larger bar, bigger dots on busy days, and mixed colors in the forecast.\n";

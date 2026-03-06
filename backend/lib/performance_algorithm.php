<?php
/**
 * Performance algorithm layer for Student Overview (My Performance).
 *
 * This file is the single place to replace when the real algorithm is designed.
 * Currently returns dummy data for weekly_load (load + stress_level per day).
 *
 * Contract: All functions return arrays matching the API response shape used by
 * student_performance.php. Do not change the keys or value types so the frontend
 * stays compatible.
 */

/** Day order for weekly_load: Mon..Sun (MySQL DAYOFWEEK: Sun=1, Mon=2, ..., Sat=7) */
const WEEK_DAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * Dummy weekly load payload (7 days with day, load, stress_level).
 * Replace this implementation with the real algorithm when ready.
 *
 * @param int    $user_id       Current user id (for future algorithm: filter by enrolled students)
 * @param mysqli $conn          DB connection (for future algorithm: query deadlines/activity)
 * @param array  $course_codes  Course codes the user is enrolled in (for future algorithm)
 * @return array List of 7 items: [ ['day' => 'Mon', 'load' => float, 'stress_level' => 'Low'|'Medium'|'High'], ... ]
 */
function get_student_weekly_load($user_id, $conn, array $course_codes) {
    // DUMMY: static values. Replace with DB-driven aggregate across enrolled students when algorithm is designed.
    return [
        ['day' => 'Mon', 'load' => 1.0, 'stress_level' => 'High'],
        ['day' => 'Tue', 'load' => 1.0, 'stress_level' => 'High'],
        ['day' => 'Wed', 'load' => 1.0, 'stress_level' => 'High'],
        ['day' => 'Thu', 'load' => 0.5, 'stress_level' => 'Medium'],
        ['day' => 'Fri', 'load' => 0.15, 'stress_level' => 'Low'],
        ['day' => 'Sat', 'load' => 1.0, 'stress_level' => 'High'],
        ['day' => 'Sun', 'load' => 1.0, 'stress_level' => 'High'],
    ];
}

/**
 * Dummy weekly load for instructor view (aggregate across their students).
 * Replace with real algorithm when ready.
 *
 * @param mysqli $conn          DB connection
 * @param array  $course_codes  Course codes taught by instructor (for future algorithm)
 * @return array Same shape as get_student_weekly_load
 */
function get_instructor_weekly_load($conn, array $course_codes) {
    // DUMMY: static values. Replace with aggregate across instructor's students when algorithm is designed.
    return [
        ['day' => 'Mon', 'load' => 1.0, 'stress_level' => 'High'],
        ['day' => 'Tue', 'load' => 1.0, 'stress_level' => 'High'],
        ['day' => 'Wed', 'load' => 1.0, 'stress_level' => 'High'],
        ['day' => 'Thu', 'load' => 0.5, 'stress_level' => 'Medium'],
        ['day' => 'Fri', 'load' => 0.15, 'stress_level' => 'Low'],
        ['day' => 'Sat', 'load' => 1.0, 'stress_level' => 'High'],
        ['day' => 'Sun', 'load' => 1.0, 'stress_level' => 'High'],
    ];
}

<?php
/**
 * Weekly stress forecast — shared helpers (week bounds, item typing, workload).
 */

/**
 * Monday 00:00:00 and Sunday 23:59:59 in default timezone for a given week offset (0 = current week).
 *
 * @return array{0: DateTime, 1: DateTime}
 */
function forecast_week_bounds($week_offset = 0) {
    $tz = new DateTimeZone(date_default_timezone_get());
    $now = new DateTime('now', $tz);
    $now->setTime(0, 0, 0);
    $w = (int) $now->format('w'); // 0 = Sun … 6 = Sat
    $offset_to_monday = $w === 0 ? -6 : 1 - $w;
    $now->modify((string) $offset_to_monday . ' days');
    if ($week_offset !== 0) {
        $now->modify((string) ($week_offset * 7) . ' days');
    }
    $monday = clone $now;
    $monday->setTime(0, 0, 0);
    $sunday = clone $monday;
    $sunday->modify('+6 days');
    $sunday->setTime(23, 59, 59);
    return [$monday, $sunday];
}

/** @return 'low'|'medium'|'high' */
function forecast_workload_from_row(array $row, $has_event_kind) {
    $event_kind = 'assignment';
    if ($has_event_kind && isset($row['event_kind']) && $row['event_kind'] === 'exam') {
        $event_kind = 'exam';
    } elseif (!$has_event_kind) {
        $t = strtolower($row['title']);
        if (strpos($t, 'exam') !== false || strpos($t, 'midterm') !== false || strpos($t, 'final exam') !== false) {
            $event_kind = 'exam';
        }
    }
    if ($event_kind === 'exam') {
        return 'high';
    }
    $color = $row['color'] ?? 'green';
    if ($color === 'green') {
        return 'low';
    }
    if ($color === 'yellow') {
        return 'medium';
    }
    return 'medium';
}

/**
 * Human-readable type for API/tests (e.g. Midterm Exam, Homework Assignment).
 */
function forecast_item_type_label(array $row, $has_event_kind) {
    $title = $row['title'];
    $tl = strtolower($title);
    if ($has_event_kind && isset($row['event_kind']) && $row['event_kind'] === 'exam') {
        if (strpos($tl, 'midterm') !== false) {
            return 'Midterm Exam';
        }
        if (strpos($tl, 'final') !== false) {
            return 'Final Exam';
        }
        return 'Exam';
    }
    if (!$has_event_kind && (strpos($tl, 'midterm') !== false || strpos($tl, 'exam') !== false)) {
        if (strpos($tl, 'midterm') !== false) {
            return 'Midterm Exam';
        }
        return 'Exam';
    }
    return 'Homework Assignment';
}

/**
 * Map a DB row to a forecast item (week endpoint + load scoring).
 *
 * @return array<string, mixed>
 */
function forecast_item_payload(array $row, $has_event_kind) {
    $dt = new DateTime($row['due_date']);
    $workload = forecast_workload_from_row($row, $has_event_kind);
    $event_kind = 'assignment';
    if ($has_event_kind && isset($row['event_kind']) && $row['event_kind'] === 'exam') {
        $event_kind = 'exam';
    } elseif (!$has_event_kind) {
        $t = strtolower($row['title']);
        if (strpos($t, 'exam') !== false || strpos($t, 'midterm') !== false || strpos($t, 'final exam') !== false) {
            $event_kind = 'exam';
        }
    }

    return [
        'id' => (int) $row['id'],
        'title' => $row['title'],
        'course' => $row['course_code'],
        'item_type' => forecast_item_type_label($row, $has_event_kind),
        'workload' => $workload,
        'event_kind' => $event_kind,
        'due_date_iso' => $dt->format('c'),
    ];
}

/** 0 = Mon … 6 = Sun (ISO weekday Monday-based) */
function forecast_weekday_index_monday_first($due_datetime) {
    $dt = $due_datetime instanceof DateTime ? $due_datetime : new DateTime($due_datetime);
    $n = (int) $dt->format('N'); // 1 = Mon … 7 = Sun
    return $n - 1;
}

/** Points toward 0–100 load for one item */
function forecast_load_points($workload) {
    if ($workload === 'high') {
        return 28;
    }
    if ($workload === 'medium') {
        return 16;
    }
    return 9;
}

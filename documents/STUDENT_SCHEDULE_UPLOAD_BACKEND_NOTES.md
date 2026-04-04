# Student Schedule Upload (Frontend → Backend Notes)

## What this feature does
Students upload their schedule file to the frontend page:

- Frontend route: `frontend/src/pages/StudentScheduleUpload.jsx`
- Route path: `/student_schedule_upload` (and alias `/student-schedule-upload`)

The page POSTs the selected file to:

- Backend endpoint: `backend/api/schedule_upload.php` (field name: `file`)

The backend parses the file and stores resulting entries into the authenticated user's `deadlines` table.

These deadlines power the "Upcoming Deadlines" sidebar on `frontend/src/pages/HomePage.jsx`.

## Supported file formats
`backend/api/schedule_upload.php` now supports these extensions:

- `csv`
- `json`
- `txt`
- `ics` (iCalendar)

## iCalendar (`.ics`) parsing rules (current implementation)
File: `backend/api/schedule_upload.php`

For each `VEVENT` inside the iCalendar file, the backend currently creates **one** deadline row:

1. **Title source**
   - Uses `SUMMARY` (unescaped and whitespace-normalized).
   - If missing/empty, uses `Calendar event <counter>`.

2. **Due date / deadline timestamp source**
   - Uses `DTSTART` only (ignores `DTEND` and recurrence rules like `RRULE`).
   - Due time mapping depends on the DTSTART value shape:
     - `YYYYMMDD` (all-day / VALUE=DATE): interpreted as the date and stored at **23:59:00**.
     - `YYYYMMDDTHHMM` (no seconds): stored with seconds = `00`.
     - `YYYYMMDDTHHMMSS`: stored as provided.
     - `...Z` (UTC): parsed as UTC and converted to the server timezone before storing.
     - `DTSTART;TZID=<TZID>:...`: parsed using the provided `TZID` when possible.

3. **Points / stress color**
   - iCalendar events typically do not contain assignment/exam "points".
   - The backend currently assigns a constant default:
     - `points = 50`
   - Stress color derives from points using existing thresholds in `schedule_points_to_color()`:
     - `< 75` → `green`
     - `75–149` → `yellow`
     - `>= 150` → `red`

4. **Course code stored**
   - The backend stores `.ics`-derived deadlines with:
     - `course_code = 'My Schedule'`
   - This means student calendar events appear in the general homepage list (no course filtering).

## Notes / potential follow-ups
- If you want calendar events to map to specific courses, we’d need a mapping strategy (example: use `CATEGORIES` / `LOCATION` / title patterns / or a UI course selector).
- If you want deadline time to be `DTEND` instead of `DTSTART`, update the mapping rule accordingly (frontend currently expects “due” semantics, but it doesn’t distinguish start vs end).
- Recurring events (`RRULE`) are currently ignored; we could expand recurrences into individual deadlines if needed.


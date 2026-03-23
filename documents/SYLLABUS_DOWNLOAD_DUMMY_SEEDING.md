# Dummy Syllabus Download (Student) - Seeding Instructions

This project now supports **student downloads** of course syllabi as PDFs from the **Course Home** page.

## What’s implemented now

- Students can click **“Download Syllabus”** on the course home page.
- The backend streams a **PDF blob stored in MySQL** for that student’s course.
- Instructor syllabus upload is **not implemented yet** (only instructor upload will exist in a later phase). For now, dummy PDFs are seeded for the demo student.

## Prerequisites

1. MySQL is running and `backend/db_connection.php` points to the correct database.
2. The normal demo data seed has already been run so the demo student has courses:
   - `php scripts/create_test_user.php test@example.com testpassword123 test`
   - `php scripts/seed_demo_data.php test@example.com`

## Seed the dummy syllabus PDFs

Run this command from the repo root:

```bash
cd /Users/yiweifeng/Documents/cse442/s26-gradea1
php backend/scripts/seed_syllabus_demo_data.php test@example.com
```

This command:
- Creates the `course_syllabi` table if missing.
- Inserts/upserts the two dummy course PDFs into MySQL for the student’s courses (`CSE 442`, `MTH 309`).


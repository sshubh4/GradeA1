# GradeA1 — CSE 442 course platform

## What this app is for

We are building a **single place for a course term**: rostered students and instructors sign in with the same app, see their **courses and deadlines**, and use tools that connect **planning** (when things are due) with **wellbeing** (how heavy the week feels). Instructors run the section—**syllabus**, **assignments and exams**, **forum**, **classlist**, **grades**—without juggling a separate LMS for every workflow we care about in 442. Students get a **dashboard**, **per-course hubs**, **PDF submissions**, and **schedule-aware** views so the product is not only a gradebook but a **lightweight learning operating system** for one team’s deployment on **UB Aptitude** (test) and **Cattle** (production).

## What is distinctive

- **Stress and load in the UI** — Weekly stress forecast and related views tie **deadline density** to onboarding and schedule context, not just a list of due dates.
- **Student work schedule** — Students can upload or edit a **work schedule** (with persistent **tags and colors**) so availability thinking is first-class; calendar saves as structured data the backend can reuse.
- **Instructor teaching week** — Homepage **weekly academic schedule** aggregates meeting times across courses so instructors see conflicts and patterns at a glance.
- **Same-origin, cookie-based auth** — Sessions use an **HttpOnly** `auth_token` cookie scoped to the deploy path, which keeps browser `fetch` simple and matches how Apache serves the SPA and API together.
- **Course shell** — Hash routes (`#/course/...`) give a consistent **hero + tabs** experience (assignments, optional meeting-schedule upload, forum, grades/classlist) without a separate SPA per page.

## Stack

| Area | Stack |
|------|--------|
| **Frontend** | React (Vite), HashRouter, static deploy + Apache `mod_rewrite` |
| **Backend** | PHP APIs under `backend/api/`, MySQL, cookie session |
| **Auth** | `student` / `instructor` on `users.role`; demo instructor emails also recognized in the UI when role data is ambiguous |

## Cookie jar files for `curl` (`cookies.txt`, `student_cookies.txt`)

The API expects a **logged-in browser cookie** named `auth_token`. For **manual or scripted API checks**, `curl` can **write** and **read** that cookie using a small text file called a **cookie jar** (Netscape format).

| Flag | Meaning |
|------|--------|
| **`-c cookies.txt`** | After the request, **save** any `Set-Cookie` headers into `cookies.txt` (create or overwrite the jar). Use this on **`login.php`**. |
| **`-b cookies.txt`** | **Send** cookies from `cookies.txt` with the request (same as the browser after login). Use this on **`courses.php`**, **`deadline_submission.php`**, etc. |

Typical flow:

```bash
# 1) Log in and store the session cookie in cookies.txt
curl -X POST 'http://localhost:8000/backend/api/login.php' \
  -H 'Content-Type: application/json' \
  -d '{"email":"test@example.com","password":"yourpassword"}' \
  -c cookies.txt -v

# 2) Call an authenticated endpoint using that jar
curl -b cookies.txt 'http://localhost:8000/backend/api/courses.php' -v
```

Use **`student_cookies.txt`** or **`instructor_cookies.txt`** as the filename when you want **two jars at once** (e.g. compare student vs instructor responses in two terminals) so you do not overwrite the other session.

**Viewing the file:** `cookies.txt` is plain text; open it in an editor or `cat cookies.txt` to see lines like `auth_token` and paths. **Do not commit it** — it is a live session secret. This repo **gitignores** `cookies.txt`, `student_cookies.txt`, and `instructor_cookies.txt` for that reason. If you already committed one by mistake, remove it from git history or rotate the session (logout / clear token).

**Production URLs:** use your Aptitude base, e.g. `https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/backend/api/login.php`, with the same `-c` / `-b` pattern. See [documents/BACKEND_API.md](./documents/BACKEND_API.md) for more curl examples.

## Repository layout

| Path | Purpose |
|------|---------|
| `frontend/` | React SPA (`npm run dev` / `npm run build` → `frontend/dist/`) |
| `frontend/src/assets/` | **Source** images and SVGs imported by Vite (versioned with the app) |
| `backend/api/` | REST-style PHP endpoints (login, courses, deadlines, submissions, forum, …) |
| `backend/schema/` & `backend/scripts/` | SQL migrations, seeds, CLI helpers |
| `backend/uploads/` | Runtime uploads (submissions, attachments); not committed except `.gitkeep` |
| `backend/assets/syllabi/` | Sample PDF syllabi for local/demo use |
| `scripts/deploy/` | **Deploy & setup bash scripts** for Aptitude / Cattle (see below) |
| `documents/` | Maintainer docs: local setup, migrations, deploy, API notes ([index](./documents/README.md)) |
| `documents/examples/` | Course artifacts (CSV, HTML, stress notes) kept out of the repo root |
| `documents/archive/` | Older teaching guides and optional material (not required to run the app) |

## Quick start (local)

1. **MySQL** — create DB and user; see [documents/LOCAL_SETUP.md](./documents/LOCAL_SETUP.md).  
2. **Backend** — copy `backend/config.local.php.example` → `config.local.php`, run migrations from [documents/DATABASE_MIGRATIONS.md](./documents/DATABASE_MIGRATIONS.md).  
3. **PHP** — serve `backend/` (e.g. `php -S localhost:8000 -t backend`).  
4. **Frontend** — `cd frontend && npm install && npm run dev` (Vite proxies or uses full API URL per env).

## Deploy (Aptitude / Cattle)

From the **repository root**, run scripts in `scripts/deploy/` (they `cd` to the repo root automatically):

```bash
chmod +x scripts/deploy/*.sh
./scripts/deploy/deploy-backend.sh      # scp backend/
./scripts/deploy/deploy-frontend.sh     # npm run build + scp dist
./scripts/deploy/deploy-all.sh          # both (Aptitude)

./scripts/deploy/setup-aptitude.sh      # SSH: test users + seed (after migrations)
```

Cattle equivalents: `deploy-*-cattle.sh`, `setup-cattle.sh`, `deploy-all-cattle.sh`. Full URLs, permissions, and troubleshooting: [documents/DEPLOY_SERVERS.md](./documents/DEPLOY_SERVERS.md).

## Conventions

- **API base** — production uses path `/CSE442/2026-Spring/cse-442b/backend/api/`; localhost uses `http://localhost:8000/backend/api`.  
- **Hash routes** — `#/login`, `#/homepage`, `#/course/...`.  
- **Instructor detection** — `users.role` should be lowercase `instructor`; known demo instructor emails are also treated as instructors in the UI ([`frontend/src/utils/userRole.js`](./frontend/src/utils/userRole.js)).

## Documentation index

See **[documents/README.md](./documents/README.md)** for links to setup, migrations, deploy, API, and PR workflow.

## License / course

Built for **CSE 442 Spring 2026** (team deployment on UB Aptitude & Cattle). Adapt paths and course IDs if you fork for another term.

# GradeA1 — CSE 442 course platform

Full-stack web app for **UB CSE 442**: instructors manage courses, syllabi, deadlines, forums, and grading; students see courses, submit assignments (PDF), upload work schedules, and view stress / performance tooling.

| Area | Stack |
|------|--------|
| **Frontend** | React (Vite), HashRouter, deployed static assets + Apache `mod_rewrite` |
| **Backend** | PHP 8.x APIs under `backend/api/`, MySQL, session via HttpOnly `auth_token` cookie |
| **Auth** | Cookie-based sessions; roles `student` / `instructor` on `users.role` |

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

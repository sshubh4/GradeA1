# Deploying to Aptitude (aptitude.cse.buffalo.edu)

This guide covers how to deploy the Wellness Hub app so it works at:
- **Base URL**: `https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/frontend/`
- **Direct page access**: Typing the full URL for any page should work

## URL Structure

| URL | Page |
|-----|------|
| `.../cse-442b/frontend/` | Login (default) |
| `.../cse-442b/frontend/login` | Login |
| `.../cse-442b/frontend/homepage` | Homepage |
| `.../cse-442b/frontend/forgot-password` | Forgot Password |
| `.../cse-442b/frontend/create-account` | Create Account |

## Deployment Steps

### 1. Build the frontend

```bash
cd frontend
npm install
npm run build
```

This creates `frontend/dist/` with:
- `index.html` (entry point)
- `assets/` (JS, CSS, images)
- `.htaccess` (copied from `frontend/public/` – enables direct URL routing)

### 2. Deploy to Aptitude

On Aptitude, your project lives at:
```
/path/to/cse-442b/   (document root for .../CSE442/2026-Spring/cse-442b/)
```

**Required structure (frontend/ folder – ss695 can deploy here):**

```
cse-442b/
├── frontend/           ← deploy build output here
│   ├── index.html      ← from frontend/dist/
│   ├── .htaccess       ← from frontend/dist/ (enables SPA routing)
│   └── assets/         ← from frontend/dist/assets/
└── backend/            ← PHP API (login, courses, deadlines, etc.)
    ├── api/
    ├── schema/
    └── ...
```

**SCP to Aptitude** (ss695 owns frontend/ so deployment works):

```bash
./deploy-frontend.sh
```

Or manually:

```bash
cd frontend && npm run build && cd ..
scp frontend/dist/index.html frontend/dist/.htaccess ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/frontend/
scp -r frontend/dist/assets ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/frontend/
```

### 3. Deploy script

Run from project root:

```bash
chmod +x deploy-frontend.sh
./deploy-frontend.sh
```

This builds the frontend and SCPs to `.../cse-442b/frontend/`.

### 4. Verify Apache mod_rewrite

The `.htaccess` needs `mod_rewrite` enabled. On Aptitude/Cattle this is usually on. If direct URLs (e.g. `/homepage`) return 404, check with your course staff.

### 5. Database and backend

- Ensure MySQL database exists and schema is applied (`backend/schema/*.sql`).
- Run `php backend/scripts/create_test_user.php` and `php backend/scripts/seed_demo_data.php` as needed.
- PHP files in `backend/` must be reachable at `.../cse-442b/backend/api/...`.

## How it works

1. **`/` or `/login`**  
   User visits `.../frontend/` → Apache serves `index.html` → React loads → Router shows Login.

2. **Direct URL** (e.g. `/homepage`)  
   User visits `.../frontend/homepage` → `.htaccess` rewrites to `index.html` → React loads → Router reads path and shows Homepage.

3. **In-app navigation**  
   React Router handles all client-side navigation (Login → Homepage, etc.).

4. **API calls**  
   Frontend uses `/CSE442/2026-Spring/cse-442b/backend/api/...` for login, courses, deadlines.

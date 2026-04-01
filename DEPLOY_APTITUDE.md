# Deploying to Aptitude (aptitude.cse.buffalo.edu)

**Team reference (SSH, Cattle, permissions, migrations):** [documents/DEPLOY_SERVERS.md](documents/DEPLOY_SERVERS.md)

This guide covers how to deploy the Wellness Hub app so it works at:
- **Base URL**: `https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/`
- **Direct page access**: Typing the full URL for any page should work

## URL Structure

| URL | Page | `
|-----|------|
| `.../cse-442b/` | Login (default) |
| `.../cse-442b/login` | Login |
| `.../cse-442b/homepage` | Homepage |
| `.../cse-442b/forgot-password` | Forgot Password |
| `.../cse-442b/create-account` | Create Account |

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

**Required structure (deploy to cse-442b/ root):**

```
cse-442b/
├── index.html      ← from frontend/dist/
├── .htaccess       ← from frontend/dist/ (enables SPA routing)
├── assets/         ← from frontend/dist/assets/
└── backend/        ← PHP API (login, courses, deadlines, etc.)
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

This builds the frontend and SCPs to `.../cse-442b/`.

### 4. Verify Apache mod_rewrite

The `.htaccess` needs `mod_rewrite` enabled. On Aptitude/Cattle this is usually on. If direct URLs (e.g. `/cse-442b/homepage`) return 404, check with your course staff.

### 5. Deploy backend + fix "nothing on homepage"

Login works but homepage shows nothing? Courses and deadlines require the backend plus seeded data.

**5a. Deploy backend**

```bash
./deploy-backend.sh
```

(Deploys as ss695; use murray87 if ss695 cannot write to backend/.)

**5b. On Aptitude, run seed (SSH)**

```bash
ssh ss695@aptitude.cse.buffalo.edu
cd /data/web/CSE442/2026-Spring/cse-442b/backend
php scripts/create_test_user.php
php scripts/seed_demo_data.php test@example.com
```

**5c. Test**

1. Go to `.../cse-442b/login`
2. Log in with `test@example.com` / `testpassword123`
3. You should see courses (CSE 442, MTH 309) and deadlines on the homepage

**If you still see "Failed to load courses":**

- **404**: Backend not deployed – run `./deploy-backend.sh`
- **500**: DB not set up – run the seed commands above
- **401**: Cookie not sent – check you're on `aptitude.cse.buffalo.edu` (same domain as API)

## How it works

1. **`/` or `/login`**  
   User visits `.../cse-442b/` → Apache serves `index.html` → React loads → Router shows Login.

2. **Direct URL** (e.g. `/homepage`)  
   User visits `.../cse-442b/homepage` → `.htaccess` rewrites to `index.html` → React loads → Router reads path and shows Homepage.

3. **In-app navigation**  
   React Router handles all client-side navigation (Login → Homepage, etc.).

4. **API calls**  
   Frontend uses `/CSE442/2026-Spring/cse-442b/backend/api/...` for login, courses, deadlines.

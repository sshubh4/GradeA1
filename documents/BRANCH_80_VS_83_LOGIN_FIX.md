# Branch 80 (working) vs 83 (broken) – Login Fix

## What’s different

**Branch 80 (working):**
- Uses `http://localhost:8000/backend/api` for local dev
- No Vite proxy
- Login and HomePage both talk directly to port 8000
- Cookie is set by localhost:8000 and sent back to localhost:8000

**Branch 83 (broken):**
- Uses `/backend/api` (Vite proxy to port 8000)
- Proxy added to `vite.config.js`
- Cookie handling breaks with the proxy

## Easiest fix: match branch 80 for local dev

Revert the proxy-related changes and use direct `localhost:8000` again for local dev.

### 1. `frontend/vite.config.js` – remove proxy

```js
// Remove the server.proxy block entirely (or keep it but don't use it for API)
```

### 2. `frontend/src/pages/HomePage.jsx` – getApiBase

```js
const getApiBase = () =>
  window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8000/backend/api'   // Direct – matches branch 80
    : '/CSE442/2026-Spring/cse-442b/backend/api'
```

### 3. `frontend/src/pages/Login.jsx` – apiUrl

```js
const apiUrl = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://localhost:8000/backend/api/login.php'
  : '/CSE442/2026-Spring/cse-442b/backend/api/login.php'
```

### 4. Other files that use getApiBase

- CreateCourse.jsx
- ForgetPassword.jsx
- CreateAccount.jsx
- ResetPassword.jsx
- Any other page that calls the API

All should use `http://localhost:8000/backend/api` for local dev (or a shared `getApiBase()` that returns that).

## Trade-off

- **Branch 80 style:** Login works locally; page reload may log you out (different ports, cookie behavior).
- **Branch 83 style:** Same-origin via proxy; login broken due to proxy/cookie handling.

## Git commands for comparison

```bash
# Checkout working branch
git checkout 80-Implement-Logout-Button-Backend

# Compare specific files
git diff 80-Implement-Logout-Button-Backend 83-Create-Course-Backend-Instructor -- frontend/vite.config.js
git diff 80-Implement-Logout-Button-Backend 83-Create-Course-Backend-Instructor -- frontend/src/pages/HomePage.jsx

# Save full diff to file
git diff 80-Implement-Logout-Button-Backend 83-Create-Course-Backend-Instructor > /tmp/branch-diff.txt
```

# Giving Teammates Backend Deploy Access (Aptitude)

If a teammate runs `./deploy-backend.sh` and gets **"Permission denied"** when SCP tries to upload (e.g. `scp: dest open ".../backend/api/login.php": Permission denied`), they can log in to Aptitude but cannot write to the project directory. Fix this by making the backend directory **group-writable** so any team member in the project group can deploy.

## One-time setup (run as the user who currently owns the dir, e.g. murray87)

SSH into Aptitude as the account that owns the project directory (e.g. murray87), then run:

```bash
# 1. Go to the project root on the server
cd /data/web/CSE442/2026-Spring/cse-442b

# 2. Set the group on the whole tree to the course/team group (e.g. cse-442b)
chgrp -R cse-442b backend

# 3. Give the group write permission on backend (so teammates can upload)
chmod -R g+w backend

# 4. Ensure new files keep the group (optional but helpful)
chmod g+s backend
chmod g+s backend/api
```

Replace `cse-442b` with the actual group name for your team if different (check with `ls -la backend`).

## Teammate requirements

- **Group membership**  
  The teammate’s UBIT (e.g. ss695) must be in the group that owns the directory (e.g. `cse-442b`). Group membership is usually managed by **course staff**. If you ran the commands above but the teammate still gets permission denied, ask staff to add their UBIT to the project group.

- **Deploy as themselves**  
  In `deploy-backend.sh`, `REMOTE_USER` should be the **teammate’s UBIT**, not yours. Each person runs the script with their own UBIT so they SSH/SCP as themselves; the group write bit then allows them to write into `backend/`.

## Quick check

After the one-time setup, the teammate should:

1. Set `REMOTE_USER="ss695"` (or their UBIT) in `deploy-backend.sh`.
2. Run `./deploy-backend.sh` and enter **their** Aptitude password when prompted.

If they still get "Permission denied", verify on Aptitude (as a user who can read the dir):

```bash
ls -la /data/web/CSE442/2026-Spring/cse-442b/backend
groups ss695
```

The backend dirs should show group write (e.g. `drwxrwsr-x`), and `ss695` should be in the group shown (e.g. `cse-442b`).

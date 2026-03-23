# Giving Teammates Deploy Access (Aptitude & Cattle)

If a teammate gets **"Permission denied"** when SCP tries to upload (e.g. `scp: dest open ".../index.html": Permission denied`), they can log in but cannot write to the project directory. Fix this by making the project **group-writable**.

---

## Aptitude – One-time setup

SSH as murray87 (or whoever owns the dir), then run:

```bash
cd /data/web/CSE442/2026-Spring/cse-442b

chgrp -R cse-442b backend
chmod -R g+w backend
chmod g+s backend backend/api
```

---

## Cattle – One-time setup

If ss695 gets `Permission denied` on `index.html`, `.htaccess`, or `assets/`, the **entire project** needs group write. SSH as murray87:

```bash
cd /data/web/CSE442/2026-Spring/cse-442b

chgrp -R cse-442b .
chmod -R g+w .
chmod g+s backend backend/api assets
```

Replace `cse-442b` with the actual group name if different (check with `ls -la`).

## Teammate requirements

- **Group membership**  
  The teammate’s UBIT (e.g. ss695) must be in the group that owns the directory (e.g. `cse-442b`). Group membership is usually managed by **course staff**. If you ran the commands above but the teammate still gets permission denied, ask staff to add their UBIT to the project group.

- **Deploy as themselves**  
  In `deploy-backend.sh`, `REMOTE_USER` should be the **teammate’s UBIT**, not yours. Each person runs the script with their own UBIT so they SSH/SCP as themselves; the group write bit then allows them to write.

## Quick check

After the one-time setup, verify (as a user who can read the dir):

```bash
ls -la /data/web/CSE442/2026-Spring/cse-442b/
groups ss695
```

Dirs should show group write (e.g. `drwxrwsr-x`), and `ss695` should be in the group (e.g. `cse-442b`).

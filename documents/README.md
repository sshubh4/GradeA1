# Documentation

Essential references for developing and deploying this project:

| Document | Description |
|----------|-------------|
| [LOCAL_SETUP.md](./LOCAL_SETUP.md) | MySQL, PHP, Vite, `config.local.php`, local URLs |
| [DATABASE_MIGRATIONS.md](./DATABASE_MIGRATIONS.md) | SQL migrations order and how to apply them |
| [DEPLOY_SERVERS.md](./DEPLOY_SERVERS.md) | Aptitude & Cattle URLs, SCP/SSH, `chmod` / group deploy access |
| [BACKEND_API.md](./BACKEND_API.md) | Selected API contracts (classlist, course home, performance) |
| [CREATING_PULL_REQUEST.md](./CREATING_PULL_REQUEST.md) | PR checklist |

**Deploy scripts** (run from repo root): `scripts/deploy/` — see root [README.md](../README.md).

**Examples & research** (optional): [examples/](./examples/) — stress CSV, presentation HTML, algorithm notes.

**Archive** (historical / course handouts, not needed to build or run): [archive/](./archive/) — lecture testing guide, old Aptitude-only deploy notes, student-schedule backend notes, Postman forum manual tests.

**Other:** Python helper for stress buckets lives in [scripts/stress_level_algorithm_3bucket.py](./scripts/stress_level_algorithm_3bucket.py).

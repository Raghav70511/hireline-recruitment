# Django backend foundation

Use Python 3.12 and PostgreSQL 16 or later. Development verification used Python 3.12 and PostgreSQL 18.3. The pinned dependencies include Django 5.2 LTS, Django REST Framework, django-cors-headers and psycopg 3 with its binary wheel. Development and test commands use the same requirements file.

## Install and configure

From the repository root:

```sh
cd backend
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements/base.txt
cp -n .env.example .env
chmod 600 .env
python -c 'from secrets import token_urlsafe; print(token_urlsafe(60))'
```

Put the generated value in `DJANGO_SECRET_KEY` in your private `.env`. Choose your own `DB_PASSWORD` and `DEMO_PASSWORD`. Quote values containing spaces or shell metacharacters. The local settings use the standard library environment reader and do not load the file automatically.

### Neon connections

In the private backend environment, set `DATABASE_URL` to the pooled PostgreSQL URL and `DIRECT_DATABASE_URL` to the unpooled URL for the same Neon endpoint and database. Copy the complete URLs, including `sslmode` and `channel_binding`, and single-quote them when sourcing the file from a shell. Export the environment before starting Django. Runtime connections use transaction pooling with server-side cursors and automatic statement preparation disabled. Django management commands for migrations select the direct URL automatically.

Set `TEST_DATABASE_URL` to a local PostgreSQL connection with permission to create disposable test databases. A Unix socket path can be passed in the URL’s `host` query parameter. Percent-encode spaces as `%20`. Both Django tests and the Playwright test server use this connection. For a local-only setup, the existing `DB_*` variables still work when the URLs are empty.

Changing the connection selects another database. Schema migrations create and update tables, and the seed command adds its development fixtures. To transfer additional local records, back up the original database with `pg_dump -Fc` and copy its private media directory. Restore to an empty development database or branch, validate counts and file references, then switch both URLs together. For an already populated target, reconcile conflicting primary keys, unique emails and referenced files before importing.

### Local PostgreSQL

With PostgreSQL running, execute these once as a PostgreSQL administrator. Use unused names for a fresh installation. The password supplied at the prompt must match your private configuration.

```sh
createuser --pwprompt --createdb --no-superuser --no-createrole hireline_dev
createdb --owner=hireline_dev hireline
```

The development role needs permission to create the test database. Use a dedicated development installation or database. Django’s test runner creates and removes a separate `test_<DB_NAME>` database. Application runtime roles in production should have only the privileges needed for their work.

In each new shell, activate the virtual environment and export the settings:

```sh
. .venv/bin/activate
set -a
. ./.env
set +a
python manage.py check
python manage.py migrate
python manage.py seed_demo_data
python manage.py createsuperuser
python manage.py runserver 127.0.0.1:8043
```

Check `curl -i http://127.0.0.1:8043/api/health/`. A working database returns HTTP 200 and `{"status":"ok"}`. A failed connectivity check returns HTTP 503 and `{"status":"unavailable"}`. The query is a read-only `SELECT 1`. Use the separately created Django superuser at `/admin/`. The domain model screens are read-only. Viewing them requires staff access and the corresponding model permission or superuser privileges.

### Demo identities

| Role | Local email |
| --- | --- |
| Recruiter | recruiter@hireline.example |
| Viewer | viewer@hireline.example |
| Candidate | james@hireline.example |
| Candidate | maya@hireline.example |

Their initial password is the private `DEMO_PASSWORD` supplied when first seeded. All four accounts are non-staff. A rerun preserves existing passwords and edits. An imported/manual candidate profile is also present without a linked account. Both portals authenticate these accounts through Django.

The development-only seed command reserves deterministic UUIDs. It creates five jobs, six applications covering all stages, stage history, bookmarks, notifications and three real, harmless files in private storage. It never flushes tables. A PostgreSQL transaction and advisory lock serialize concurrent seed runs. A conflicting existing account email aborts the operation. On a handled failure newly written files are removed and database changes roll back. Filesystem crash recovery still needs reconciliation in a deployed system.

## Settings and operations

- `config.settings.development` is the default for management commands. Configure `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, and the PostgreSQL connection settings shown in [.env.example](.env.example).
- `config.settings.production` is the default for ASGI and WSGI entry points. Supply an explicit host list and a strong secret. Production disables DEBUG and demo seeding, requires HTTPS, sets secure session/CSRF cookies and HSTS, and configures PostgreSQL TLS with `verify-full`. Provision trust roots, verified DNS, HTTPS, static serving, backups and operational monitoring before deployment. Only explicitly listed CORS origins are permitted.
- `PRIVATE_MEDIA_ROOT` can override the default `backend/private-media/`. Uploaded files have no public URL or Django media route. `RESUME_MAX_BYTES` defaults to 5 MiB. HR policy files are limited to 10 MiB.
- Both portals use Django session authentication and CSRF protection. Vite proxies same-origin requests under /api to Django. Private file downloads check the signed-in account and role.

## Verify

```sh
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py migrate --check
python manage.py showmigrations
python manage.py test
```

For a production settings check, supply production environment values, then run `python manage.py check --deploy --settings=config.settings.production`. This checks configuration and does not deploy the app.

## Directory layout

```text
backend/
  apps/
    accounts/       Email user, manager and seed_demo_data command
    jobs/           Openings and job lifecycle
    candidates/     Profiles, private resumes and bookmarks
    applications/   Per-job submissions and stage history
    notifications/  Recipient-owned updates
    documents/      HR policy metadata and private files
    audit_logs/     Actor, target and redacted change details
  common/           UUID/timestamp base, validation, storage, admin and health
  config/           Settings, URL configuration, ASGI and WSGI
  requirements/     Pinned Python dependencies
  tests/            Model, PostgreSQL, seed and readiness tests
  manage.py
  .env.example
```

Each domain app owns its models, admin registration and migration history. See [database design](../docs/database-design.md) for deletion behavior and indexes.

### Already provisioned in this workspace

A dedicated, git-ignored cluster under `.local/pgdata` uses a private Unix socket, port 55439, and no TCP listener. The generated private `.env` points at that cluster. This leaves any pre-existing PostgreSQL installation data untouched. A local verification server uses port 8043. If the cluster is stopped, restart it from `backend/` using the PostgreSQL 18 binaries:

```sh
pg_ctl -D .local/pgdata -l .local/postgres.log -o "-h '' -k '$PWD/.local/socket' -p 55439" start
```

Keep the data and socket directories private to your OS account. The isolated cluster trusts local connections inside that directory. Other developers should use the fresh, password-based installation instructions above.

## Phase 3 verification record

On the isolated PostgreSQL 18.3 database, all ten project migrations were applied. Django reported no missing migrations and no pending migrations. Catalog inspection found every declared named model constraint and index, and all ten domain models were registered with Django Admin.

| Verification | Observed result |
| --- | --- |
| Django development system check and production configuration check | Zero issues |
| PostgreSQL-backed Django test suite | 14 tests passed, including raw database constraint violations, snapshot/retention behavior, seed repeatability and the simulated database-outage response |
| Live GET /api/health/ | HTTP 200, database query succeeded |
| Seed reruns | 4 users, 3 profiles, 5 jobs, 6 applications, 11 history entries, 2 resumes, 1 bookmark, 4 notices, 1 policy, 0 audit events |
| Frontend baseline and verification | ESLint, 6 unit/component tests, 10 Playwright workflows and production build passed |

The new files are the root README and ignore rules, the backend tree above and four design documents under `docs/`. The existing frontend has no tracked file changes for this phase. From the repository root, `git diff --name-status 57bcf2e HEAD` lists the delivered files against the audited frontend baseline.

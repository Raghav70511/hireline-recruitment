# Hireline recruitment platform

Hireline provides recruiter and candidate portals backed by Django and PostgreSQL. Recruiters manage jobs, candidates, hiring stages, CSV imports and private policies. Candidates manage profiles, resumes, applications, bookmarks and notifications.

## Stack and architecture

| Component | Implementation |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 6, React Router, TanStack Query, React Hook Form, Zod and Zustand |
| Backend | Python 3.12, Django 5.2 LTS and Django REST Framework |
| Database | PostgreSQL through psycopg 3, with pooled Neon runtime connections |
| AI | Groq SDK with authorized live-data and document-search tools |
| Policy retrieval | pypdf and python-docx extraction, PostgreSQL full-text passage search and validated citations |
| Private uploads | Vercel Blob in production, private filesystem storage in local development |
| Deployment | Two separate Vercel projects from one public GitHub repository |

The browser calls the frontend's `/api` path. The frontend Vercel project proxies it to the backend configured in `BACKEND_ORIGIN`. Django enforces sessions, CSRF, role permissions and candidate ownership before accessing Neon. Admin and static routes are also proxied. Other routes load the React SPA.

```text
recruitment-platform/
├── .github/workflows/ci.yml
├── backend/
│   ├── apps/                 accounts, jobs, candidates, applications, documents
│   ├── common/               health, private storage, API errors and shared limits
│   ├── config/               settings, database configuration, ASGI and WSGI
│   ├── portal/               authenticated APIs and AI tools
│   ├── tests/
│   ├── .env.example
│   ├── .python-version
│   ├── manage.py
│   ├── requirements.txt
│   └── vercel.json
├── frontend/
│   ├── src/                  portals, CSV validation, API client and forms
│   ├── e2e/
│   ├── public/               CSV template and eight-row demo
│   ├── .env.example
│   ├── package.json
│   └── vercel.json
└── docs/                     architecture, demo policies and deployment guide
```

## Features

- Jobs and candidates CRUD, hiring stages, recruiter notes, audit history and notifications.
- CSV upload, column mapping, cleanup, duplicate detection, row errors, review and explicit confirmation. The backend validates the accepted batch transactionally.
- Recruiter and Viewer permissions, plus ownership-restricted candidate profiles, resumes and applications.
- Groq tool calling for skills, experience, notice periods, job details and pipeline counts, with sources and unknown-answer handling.
- Private PDF, DOCX and TXT policies with bounded extraction, PostgreSQL passage search and validated citations. Scanned PDFs produce an OCR-required processing error.
- Stage-change proposals with Confirm/Cancel. The server checks owner, role, expiry and application version. Proposal interpretation currently uses local rules, while Groq read tools retain their existing behavior.
- Secure cookies, CSRF, exact credentialed CORS, no-store API responses, safe JSON errors and shared PostgreSQL-backed rate limits.

## Local setup

Use Node 22, Python 3.12 and PostgreSQL 16 or later. From the repository root, install the backend and copy its template.

```sh
cd backend
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
cp -n .env.example .env
chmod 600 .env
```

Edit the private `.env` with a Django secret and the intended database settings. Use matching pooled/direct Neon URLs, or the local `DB_*` fallback. Set `TEST_DATABASE_URL` to a local PostgreSQL database whose role can create disposable test databases. Generate a secret locally using Python's `secrets.token_urlsafe(64)` and place it in the private file.

```sh
set -a
. ./.env
set +a
.venv/bin/python manage.py migrate
.venv/bin/python manage.py runserver 127.0.0.1:8043
```

In a separate terminal, start the frontend.

```sh
cd frontend
npm ci
cp -n .env.example .env.local
npm run dev
```

The local Vite proxy uses `HIRELINE_API_TARGET`. Use `/login` for recruiters/viewers, `/candidate/login` for candidates, and `/candidate/register` for registration. Existing database accounts authenticate through Django. To add fictional development fixtures, set a private `DEMO_PASSWORD` and run `manage.py seed_demo_data` under development settings. The command preserves existing records.

See the [backend setup](backend/README.md) for local PostgreSQL and administration, and the [frontend guide](frontend/README.md) for browser tests.

## Environment variables

| Frontend | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | Browser API path, normally `/api` |
| `BACKEND_ORIGIN` | Backend HTTPS origin used by Vercel proxy routes |
| `VITE_RESUME_MAX_BYTES`, `VITE_POLICY_MAX_BYTES` | Public upload limits |
| `HIRELINE_API_TARGET` | Local Vite proxy target only |

| Backend or private maintenance environment | Purpose |
| --- | --- |
| `DJANGO_SETTINGS_MODULE` | `config.settings.production` on Vercel |
| `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS` | Stable signing secret and permitted hosts |
| `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` | Exact frontend HTTPS origin |
| `DATABASE_URL` | Pooled Neon runtime URL |
| `DIRECT_DATABASE_URL` | Matching direct URL for migration commands |
| `BLOB_READ_WRITE_TOKEN` or project OIDC with `BLOB_STORE_ID` | Private file access |
| `GROQ_API_KEY`, `GROQ_MODEL` | Server-side provider configuration |
| `RESUME_MAX_BYTES`, `POLICY_MAX_BYTES` | Server upload limits |
| `LOGIN_RATE_LIMIT`, `REGISTRATION_RATE_LIMIT`, `API_RATE_LIMIT`, `AI_RATE_LIMIT` | Shared rate-limit counts |
| `TEST_DATABASE_URL` | Local disposable test database connection |

The `.env.example` files document local defaults and optional tuning. Production uploads are capped at 4 MiB for Vercel Function request limits. Local defaults are 5 MiB for resumes and 10 MiB for policies. Credentials belong in the backend project. `VITE_` values are public browser configuration.

## Tests

With the backend environment exported and a local `TEST_DATABASE_URL`, run from `backend`.

```sh
.venv/bin/python manage.py test tests --noinput
.venv/bin/python manage.py makemigrations --check --dry-run
```

From `frontend`, run the following. Export the development/test environment before Playwright.

```sh
npm test
npm run lint
npm run build
npm run test:e2e
```

Django and Playwright use disposable local PostgreSQL databases. Tests cover permissions, sessions, CSV persistence, approval actions, provider errors, citations, remote-only PDF processing and concurrent rate limits. Default AI tests mock the provider. Optional live checks use fictional fixtures, require valid Groq access and consume provider quota.

```sh
HIRELINE_LIVE_GROQ=1 .venv/bin/python manage.py test tests.live_groq
HIRELINE_LIVE_GROQ=1 .venv/bin/python manage.py test tests.live_policy
```

## Production deployment

Follow the [exact two-project deployment guide](docs/vercel-deployment.md). Import the same repository twice, selecting `backend` with Django and `frontend` with Vite. Configure Neon, private Blob, Groq and the frontend origin before deployment. Apply production migrations separately through the direct Neon connection.

```sh
cd backend
set -a
. ./.env.production.local
set +a
.venv/bin/python manage.py check --deploy --settings=config.settings.production
.venv/bin/python manage.py migrate --plan --settings=config.settings.production
.venv/bin/python manage.py migrate --noinput --settings=config.settings.production
```

The new `accounts.0002_requestratelimit` migration adds shared counters. It is generated during preparation and must be applied to the selected application database before serving the new backend. Copy existing file bytes with `manage.py copy_private_media_to_blob` when retaining their database references. Health at `/api/health/` returns 200 for a working database or 503 when unavailable.

## Operations

Default limits allow 20 login attempts per IP per ten minutes, 10 registrations per IP per hour, 300 general API requests per account or IP per minute, and 12 assistant requests per account or IP per minute. Exhausted limits return 429 and `Retry-After`. Run `manage.py prune_rate_limits` periodically to remove counters that expired more than a day earlier.

Keep previews on separate databases, Blob stores and secrets. Configure backups and review runtime logs, Blob usage and provider quotas. See the [policy retrieval guide](docs/policy-retrieval.md), [database design](docs/database-design.md) and [assistant architecture](docs/backend-architecture.md#recruitment-assistant) for existing implementation details.

## Production URLs

- Frontend: https://hireline-recruitment-web.vercel.app
- Backend: https://hireline-recruitment-api.vercel.app
- API health: https://hireline-recruitment-api.vercel.app/api/health/
- Source: https://github.com/Raghav70511/hireline-recruitment

The two Vercel projects deploy the `frontend` and `backend` directories independently. Preview deployments require separate database and storage credentials.

Production verification and current limitations are documented in [the release report](docs/production-release.md). Download the [eight-row messy demo CSV](frontend/public/demo-candidates.csv) and [sample interview policy PDF](docs/demo-policies/Interview%20Policy.pdf).

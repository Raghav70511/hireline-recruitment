# Two-project Vercel deployment

The public [hireline-recruitment repository](https://github.com/Raghav70511/hireline-recruitment) contains both applications. Import it into two separate Vercel projects. Each project reads the configuration in its own Root Directory. The old root-level Vercel Services configuration has been removed from the prepared source.

## Architecture

```text
Browser → frontend Vercel project
            /api/*    → backend Vercel project → pooled Neon PostgreSQL
            /admin/*  → backend Vercel project → Django sessions and permissions
            /static/* → backend static assets
            other routes → React SPA
Backend → private Vercel Blob → bounded PDF/DOCX/TXT parsing → PostgreSQL passages
Backend → Groq tool calls → authorized tools → validated database/document citations
```

The API proxy keeps browser cookies and CSRF on the frontend origin. The backend is independently deployed using Django. Keep `VITE_API_BASE_URL=/api` for this setup. Direct cross-site cookie authentication between unrelated `.vercel.app` domains can be blocked by browsers.

## 1. Review the prepared source

The repository and existing Git history are retained. Review local changes before committing or pushing. A push can trigger deployment after Vercel Git integration is connected.

```sh
git status --short
git diff
git add .
git diff --cached --stat
git commit -m "Prepare separate Vercel frontend and backend projects"
git push origin main
```

Private environment files, `.vercel` directories, installed dependencies, uploads and build/test outputs are ignored. Keep real credentials out of `.env.example`.

## 2. Select both Vercel projects

When deployment is authorized, import the same repository twice. Use each project's actual assigned hostname for the environment settings.

| Setting | Frontend | Backend |
| --- | --- | --- |
| Suggested project name | `hireline-recruitment-web` | `hireline-recruitment-api` |
| Root Directory | `frontend` | `backend` |
| Framework | Vite | Django |
| Runtime | Node 22 for build | Python 3.12 |
| Install | `npm ci` | Automatic from `requirements.txt` |
| Build | `npm run build` | Automatic Django build and `collectstatic` |
| Output Directory | `dist` | Automatic |
| Configuration | `frontend/vercel.json` | `backend/vercel.json` |

The backend defines WSGI and ASGI applications. Vercel's Django detection selects the existing `config/asgi.py` application. Its timeout is configured as 300 seconds. Database migrations run as a separate release operation.

If Vercel reports a missing GitHub Login Connection, connect GitHub in Vercel account authentication settings, then select the repository in each project's Git settings. A connected Vercel chat integration alone does not establish this Git connection.

## 3. Configure Neon and private storage

Retain the existing database and records, or use a separately provisioned production branch. Set `DATABASE_URL` to the pooled Neon URL with the `-pooler` hostname. Keep the matching direct URL as `DIRECT_DATABASE_URL` in the private migration environment. Migration commands select the direct endpoint and verify that it identifies the same Neon database and endpoint.

Connect a private Vercel Blob store to the backend project. Use `BLOB_READ_WRITE_TOKEN`, or project OIDC credentials with `BLOB_STORE_ID`. Django continues to authorize downloads. Application code reads storage streams and passes document bytes to the isolated parser over standard input. Persistent file paths are unnecessary. PostgreSQL retains file references, passages and citation metadata.

Use separate databases, Blob stores and secrets for Preview. Configure Neon backups before applying production migrations. If migrations use a separate owner role, grant the runtime role access to the new rate-limit table. Keep the production Django signing secret stable across deployments.

## 4. Configure frontend environment variables

Set these in the frontend project's Production environment. The Vite build rejects a missing or malformed `BACKEND_ORIGIN` on Vercel.

| Name | Value |
| --- | --- |
| `VITE_API_BASE_URL` | `/api` |
| `BACKEND_ORIGIN` | Backend HTTPS origin, such as `https://YOUR_BACKEND.vercel.app` |
| `VITE_RESUME_MAX_BYTES` | `4194304` |
| `VITE_POLICY_MAX_BYTES` | `4194304` |

`BACKEND_ORIGIN` has no API suffix and no trailing slash. Vercel expands it in the API, admin and static proxy destinations. The configuration checks the filesystem before the SPA fallback, so actual assets load and refreshing nested React routes works.

Session cookies use `SameSite=Lax` through the frontend proxy. The backend also exposes rotated CSRF tokens in response headers. Public `VITE_` variables belong in the frontend project. Django, Neon, Blob and Groq secrets belong in the backend project.

## 5. Configure backend environment variables

| Name | Value or purpose |
| --- | --- |
| `DJANGO_SETTINGS_MODULE` | `config.settings.production` |
| `DJANGO_SECRET_KEY` | Stable random secret of at least 50 characters |
| `DJANGO_ALLOWED_HOSTS` | Backend hostname and permitted custom hosts, without schemes |
| `CORS_ALLOWED_ORIGINS` | Exact frontend HTTPS origin |
| `CSRF_TRUSTED_ORIGINS` | Exact frontend HTTPS origin |
| `DATABASE_URL` | Pooled Neon runtime URL |
| `BLOB_READ_WRITE_TOKEN` | Private Blob credential unless using project OIDC |
| `GROQ_API_KEY` | Server-side provider credential |
| `GROQ_MODEL` | An available model with native tool calling |
| `RESUME_MAX_BYTES` | `4194304` |
| `POLICY_MAX_BYTES` | `4194304` |

Optional tuning variables are listed in `backend/.env.example`. PostgreSQL-backed counters share rate limits across serverless instances. The defaults are 20 login attempts per IP per ten minutes, 10 registrations per IP per hour, 300 general API requests per account or IP per minute, and 12 assistant requests per account or IP per minute. Exhausted limits return 429 and `Retry-After`. A limiter database failure returns a safe 503. Health checks separately report database connectivity.

Runtime connections disable persistent Django connections, server-side cursors and automatic prepared statements for transaction pooling. Production verifies database TLS certificates. HTTPS, secure HttpOnly session cookies, exact credentialed CORS, CSRF and private/no-store API responses are configured by the backend. Unexpected API errors return safe JSON and a request ID. AI turns have a 240-second budget inside the 300-second function limit, and automatic SDK retries are disabled so rate-limit responses can reach the caller promptly.

## 6. Apply production migrations separately

Prepare a private `backend/.env.production.local` with the backend production variables and `DIRECT_DATABASE_URL`. Export it in a fresh shell. Review the target and plan before applying changes.

```sh
cd backend
.venv/bin/python -m pip install -r requirements.txt
set -a
. ./.env.production.local
set +a
.venv/bin/python manage.py check --deploy --settings=config.settings.production
.venv/bin/python manage.py migrate --plan --settings=config.settings.production
.venv/bin/python manage.py migrate --noinput --settings=config.settings.production
```

The new `accounts.0002_requestratelimit` migration adds the shared counters. Apply it before serving the prepared backend. Existing application tables and records are retained. These commands use the direct Neon connection through `backend/manage.py` and `config/database.py`.

Create an administrator with `manage.py createsuperuser` if required, and create Recruiter accounts through the existing administration workflow. The development seed command is disabled in production.

## 7. Transfer existing private uploads

When retaining a database with existing file references, export the private Blob credential in the same shell. Run from `backend` with the actual source directory.

```sh
.venv/bin/python manage.py copy_private_media_to_blob --source ./private-media --dry-run
.venv/bin/python manage.py copy_private_media_to_blob --source ./private-media
```

The command preserves stored paths and local originals, skips identical target bytes, and stops on missing sources or conflicting target content. Existing passage indexes stay in Neon. New policies are parsed and indexed synchronously with a 12-second parser timeout and an eight-second CPU budget. Scanned PDFs produce an OCR-required processing error.

Production uploads are capped at 4 MiB to fit under Vercel's 4.5 MB Function request limit. Larger production uploads require a direct-to-Blob flow. Local defaults remain 5 MiB for resumes and 10 MiB for policies.

## 8. Deploy and verify when authorized

Deploy the backend first. Its `/api/health/` endpoint must return HTTP 200 and `{"status":"ok"}`. Then deploy the frontend with `BACKEND_ORIGIN` pointing to that backend. The frontend `/api/health/` must return the same response.

Verify the following on the frontend origin.

1. Recruiter and candidate login, logout and role-restricted operations.
2. Jobs and Candidates read the intended Neon records.
3. Nested page refreshes and admin assets work.
4. CSV mapping, row errors, confirmation and persisted candidates work. The eight-row `frontend/public/demo-candidates.csv` uses the existing UX Researcher job UUID. With new candidate emails, it yields five valid records and three intentional invalid/duplicate records. Repeated imports detect existing emails.
5. PDF upload, indexing and private downloads survive redeployment. Candidate resumes remain ownership-restricted.
6. Groq returns live-data and policy answers with citations, and admits unsupported answers.
7. Stage proposals leave candidates unchanged until explicit approval. Cancel and stale-version checks work.
8. Excess requests return 429 with `Retry-After`. API errors remain sanitized.

## 9. Operate and update

Review runtime logs, database health, Blob usage and Groq quota. Application exception messages omit request bodies and credentials. Periodically remove counters that expired more than a day earlier.

```sh
.venv/bin/python manage.py prune_rate_limits
```

Use reviewed branches and isolated Preview resources. GitHub Actions runs frontend tests, lint and build, plus backend migration checks and tests. Configure branch protection and deployment checks when production promotion should wait for CI. Apply backward-compatible migrations separately. Application rollback and database recovery are separate operations.

## References

- [Django on Vercel](https://vercel.com/docs/frameworks/full-stack/django)
- [Vercel project configuration](https://vercel.com/docs/project-configuration/vercel-json)
- [Function limits](https://vercel.com/docs/functions/limitations)
- [Private Blob Python SDK](https://vercel.com/docs/vercel-blob/python-sdk-reference)

## Local preparation verification

| Check | Result |
| --- | --- |
| Backend tests | 60 passed against disposable local PostgreSQL |
| Frontend unit tests | 8 passed |
| Browser suite | 14 passed, 2 opt-in live tests skipped |
| Frontend lint and production build | Passed |
| Vercel-mode frontend build | Passed with an HTTPS backend origin |
| Missing/local backend origin guard | Invalid localhost origin rejected |
| Django production deployment check and static collection | Passed |
| Frontend/backend Vercel JSON schema checks | Passed |
| Frontend build and publishable-source credential scans | Passed |
| Production live Groq checks | Database citations, newly uploaded PDF citations and unknown answers passed; intermittent provider errors/conservative unknown answers also observed |

Production deployment completed on December 8, 2026. The `accounts.0002_requestratelimit` migration is applied. Both projects are linked to GitHub `main`, and production health checks return HTTP 200. Preview deployments are disabled until isolated resources are configured. Large production uploads above 4 MiB require a direct-to-Blob flow. See [the production release report](production-release.md) for verification results and limitations.

## Prepared file inventory

`M` identifies a modified file, `A` an added file, and `D` the obsolete root configuration removed for this architecture.

```text
M .gitignore
M .vercelignore
M README.md
M backend/.env.example
M backend/apps/accounts/models.py
M backend/config/settings/base.py
M backend/config/settings/production.py
M backend/config/urls.py
M backend/portal/ai/agent.py
M backend/portal/ai/client.py
M backend/portal/assistant.py
M backend/portal/auth.py
M backend/portal/http.py
M backend/tests/browser_server.py
M backend/tests/test_assistant_groq.py
M backend/tests/test_blob_storage.py
M backend/tests/test_policy_rag.py
M docs/vercel-deployment.md
M frontend/.env.example
M frontend/src/config/api.ts
M frontend/src/features/candidate/model.ts
M frontend/src/features/documents/Documents.tsx
M frontend/src/services/api.ts
M frontend/vite.config.ts
D vercel.json
A backend/.vercelignore
A backend/apps/accounts/management/commands/prune_rate_limits.py
A backend/apps/accounts/migrations/0002_requestratelimit.py
A backend/common/errors.py
A backend/common/middleware.py
A backend/common/rate_limits.py
A backend/tests/test_production.py
A backend/vercel.json
A frontend/.vercelignore
A frontend/src/test/api.test.ts
A frontend/vercel.json
```

## Deployed projects

- Frontend project `hireline-recruitment-web`: https://hireline-recruitment-web.vercel.app
- Backend project `hireline-recruitment-api`: https://hireline-recruitment-api.vercel.app

Both reuse pre-existing Vercel projects. The formerly failed duplicate backend project was renamed and configured as the frontend. The older single-project deployment is retained separately; no project was deleted. Production deployments use the authenticated Vercel integration and GitHub pushes. The local Vercel CLI is installed through `npx` but is signed out.

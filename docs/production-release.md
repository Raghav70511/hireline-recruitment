# Production release — December 8, 2026

## Production URLs

| Application | URL | Vercel project | Root |
| --- | --- | --- | --- |
| Frontend | https://hireline-recruitment-web.vercel.app | hireline-recruitment-web | frontend |
| Backend | https://hireline-recruitment-api.vercel.app | hireline-recruitment-api | backend |
| Backend health | https://hireline-recruitment-api.vercel.app/api/health/ | HTTP 200, `{"status":"ok"}` | |
| Proxied health | https://hireline-recruitment-web.vercel.app/api/health/ | HTTP 200, `{"status":"ok"}` | |
| Source | https://github.com/Raghav70511/hireline-recruitment | public, main | |

Both selected projects reuse existing resources and are connected to GitHub `main`. The previously failed duplicate backend project was renamed `hireline-recruitment-web` and configured as the frontend. The older single-project application is retained separately. No new paid resources were created.

## Deployment failures resolved

The original backend build stopped while importing Django production settings at its combined allowed-host/signing-secret guard. The original Vercel values were sensitive and unreadable, so the historical log cannot distinguish which predicate failed. Production now uses the existing stable 86-character local signing secret and the actual backend hostname without wildcards. Local deployment checks and the resulting production build pass.

The latest deployment source includes the prepared two-project configuration; the failing initial deployment had used the older `6c5c4d4` source. Implementation commits are `6c11c33` and `b5a8d30`; this documentation is committed separately.

Live testing also found a serverless PDF parsing failure. Vercel injects bundled dependencies into the parent Python interpreter, while an isolated parser subprocess does not inherit that search path. The parser now receives the installed parser-package roots explicitly. It continues to use isolated Python, an empty environment, byte input, CPU/address-space limits, and a timeout. A regression test covers PDF and Word parsing with site initialization disabled. The repaired production upload, indexing and citation flow passed.

## Database and storage

Neon runtime connections use the existing pooled endpoint with verified TLS, zero persistent Django connection age and disabled automatic prepared statements. The matching direct endpoint was used to review and apply `accounts.0002_requestratelimit`, which only creates the shared rate-limit table. No reset or flush occurred.

The pre-existing 9 users, 4 jobs, 16 candidate profiles, 16 applications and 3 document records retain their original IDs. Before/after count and ID digests matched after the migration; after live tests the same checks passed with only synthetic fixtures excluded.

The existing private `hireline-private-uploads` Blob store is reused through its backend-only production credential. PDF and resume uploads/downloads passed. Anonymous requests to both direct Blob URLs returned HTTP 403, while unauthorized API downloads returned HTTP 404. File references and indexed passages persist in Neon.

Synthetic test accounts and records remain for inspection. The synthetic vacancy was closed after testing and its applications are labelled as synthetic verification data. Existing candidate records were not edited.

## Environment variables

Backend Production has `DJANGO_SETTINGS_MODULE`, `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, `DATABASE_URL`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, `GROQ_API_KEY`, `GROQ_MODEL`, `RESUME_MAX_BYTES`, `POLICY_MAX_BYTES`, and `BLOB_READ_WRITE_TOKEN`.

Frontend Production has `VITE_API_BASE_URL`, `BACKEND_ORIGIN`, `VITE_RESUME_MAX_BYTES`, and `VITE_POLICY_MAX_BYTES`. Its backend-secret entries inherited from the repurposed project were cleared. No backend credentials are present in the frontend private environment file or deployed entry assets.

`DIRECT_DATABASE_URL` is kept in the ignored local migration environment and is not uploaded to either runtime. Production database/provider/signing secrets were removed from Preview scopes or cleared. Preview deployment creation is disabled until separate preview resources are available.

Private production files are `backend/.env.production.local` and `frontend/.env.production.local`, with mode 0600. They remain ignored. No credential values are included in this report.

## Verification results

| Check | Result |
| --- | --- |
| Backend automated tests | 60 passed on disposable local PostgreSQL |
| Frontend automated tests | 8 passed |
| Frontend lint and production build | Passed |
| Local browser workflows | 14 passed, 2 opt-in live tests skipped |
| GitHub Actions for implementation commit b5a8d30 | Passed |
| Django production check | Passed, no issues |
| Recruiter login through deployed frontend | Passed |
| Candidate signup and browser login | Passed |
| Candidate and Viewer role restrictions | Passed |
| Synthetic job CRUD | Passed |
| Synthetic candidate create/update/archive | Passed |
| Hiring stage updates | Passed |
| CSV column mapping, cleanup and visible row errors | Passed in production browser |
| CSV confirmation and persistence | 8 rows, 5 imported, 3 skipped; five CSV applications verified in Neon |
| Repeated CSV import | Existing emails detected, 0 valid, confirmation disabled |
| PDF upload, extraction, index and UI state | Passed after parser fix |
| Resume upload, application and ownership checks | Passed |
| Live Groq database tools and citations | Passed |
| Live Groq retrieval and citations for newly uploaded PDF | Passed with document identifier supplied |
| Unknown salary question | Safe unknown answer passed |
| Stage proposal before approval | Candidate unchanged |
| Explicit approval | Stage persisted across subsequent requests |
| Candidate approval attempt and repeated approval | Rejected |
| Cancelled proposal | Candidate unchanged |
| Foreign-origin CSRF request | HTTP 403 |
| Session and API caching | Secure HttpOnly session, private/no-store API |
| Anonymous direct Blob downloads | HTTP 403 |
| Anonymous/candidate policy API downloads | HTTP 404 |
| Nested routes and page refresh | Passed |
| Credential scan | No matches in 289 historical blobs or publishable source; production entry assets also checked |

The public [messy demo CSV](https://hireline-recruitment-web.vercel.app/demo-candidates.csv) uses the actual existing UX Researcher job ID `e2900e42-4a6d-52f0-b160-dbfecec0ef82`. Its five valid addresses were refreshed for the production demo. It also contains a repeated email, an invalid email and a missing name. The production browser test used a separately identified synthetic job and distinct synthetic emails, preserving the downloadable demo for first use. Subsequent imports correctly detect existing records.

The [sample PDF](demo-policies/Interview%20Policy.pdf) is included in the repository. Full deployment configuration and the prepared file inventory are in [the deployment guide](vercel-deployment.md).

## Limitations and operational follow-up

- Groq remains nondeterministic. During verification, some calls returned a provider HTTP 400 surfaced safely as API HTTP 502, and repeated general policy questions sometimes returned a conservative unknown despite relevant indexed text. Database citations, policy citations and unknown-answer handling each passed live checks, including a citation to the newly uploaded PDF. Grounding checks remain enforced. [Groq documents the distinction between JSON mode and schema-constrained outputs](https://console.groq.com/docs/structured-outputs); stricter synthesis schemas are a possible future improvement, not part of this deployment change.
- Recruiter signup is not a public application feature. Candidate signup remains available; recruiter accounts use the existing controlled Django account/admin provisioning workflow. No public recruiter self-elevation was added.
- Production uploads are capped at 4 MiB. Scanned PDFs require OCR, which the existing application does not provide.
- Preview environments need separate Neon, Blob and provider resources before they are enabled.
- The Vercel CLI reported signed out; authenticated Vercel APIs and GitHub production auto-deployments completed the release. Git push authentication succeeded through the existing credential helper.
- No new monitoring service, backup subscription, paid plan, domain purchase or other paid resource was provisioned. Use existing database recovery facilities and review provider quotas and runtime logs during operation.

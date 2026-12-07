# Deploy Hireline to GitHub and Vercel

The repository root contains `vercel.json`. It defines React and Django services on one domain. Requests to `/api`, `/admin`, and `/static` reach Django. Other requests reach React, including browser route refreshes. Vercel Services is currently beta. The database remains managed PostgreSQL, such as Neon. Uploaded files use a private Vercel Blob store.

## 1. Publish the repository

Create an empty GitHub repository with your chosen visibility. Public visibility is required by the assignment brief. From the repository root, review the pending files and commit the intended application changes.

```sh
git status --short
git add .
git diff --cached --stat
git commit -m "Prepare Hireline for Vercel deployment"
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

Replace the example remote with the repository you created. Local environment files, private uploads, installed dependencies, build outputs, and Vercel link files are ignored. Inspect the staged diff before committing. Existing commits are retained.

GitHub Actions checks frontend tests, lint and build, plus backend migrations and tests against disposable PostgreSQL. Require the checks on `main` using GitHub branch protection or a ruleset. Configure Vercel deployment checks if production promotion should wait for GitHub checks.

## 2. Prepare production data

Create a managed PostgreSQL database or dedicated Neon production branch. Retain both the pooled runtime URL and direct migration URL for that same database and role. Use a separate database branch for preview deployments. Configure automated backups or point-in-time recovery with the database provider.

Existing data appears in production only when production uses its database. The local private upload directory must also be copied to Blob when retaining an existing database.

## 3. Import into Vercel

In Vercel, choose **Add New → Project**, import the GitHub repository, and use the repository root as the Root Directory. Keep the service build settings in `vercel.json`. The backend has `manage.py`, `requirements.txt`, and a Python 3.12 version file for detection. The frontend uses Node 22 and `npm ci`.

## 4. Configure environment variables

Set the following for Production in Vercel's project environment settings. Repeat with separate secrets and database credentials for Preview. Keep all database, Blob and Groq credentials in backend environment variables.

| Variable | Value |
| --- | --- |
| `DJANGO_SETTINGS_MODULE` | `config.settings.production` |
| `DJANGO_SECRET_KEY` | A stable random secret of at least 50 characters |
| `DJANGO_ALLOWED_HOSTS` | Your production hostname, without `https://` |
| `CSRF_TRUSTED_ORIGINS` | Your exact production origin, including `https://` |
| `DATABASE_URL` | Pooled PostgreSQL connection URL |
| `GROQ_API_KEY` | Your provider key |
| `GROQ_MODEL` | A tool-calling model supported by your Groq account |
| `BLOB_READ_WRITE_TOKEN` | Private Blob store token, added when connecting the store |

Generate the Django secret locally, then enter it directly in Vercel's secret environment field.

```sh
python3 -c 'import secrets; print(secrets.token_urlsafe(64))'
```

Vercel deployment and production hostnames are also added to Django's allowed hosts from Vercel's system environment. Add custom domains explicitly. The frontend uses `/api`, with same-origin cookies. Secret values must never use a `VITE_` prefix because Vite exposes those variables to browsers.

## 5. Connect private Blob storage

Create a **private** Blob store in Vercel Storage and connect it to the project. Use a separate store for previews when the preview database is separate. Production settings automatically select private Blob storage when `VERCEL=1`. Django continues to enforce file download permissions.

Server uploads are capped at 4 MiB in the Vercel configuration on both frontend and backend. Vercel Functions have a 4.5 MB request limit. The existing local development defaults are 5 MiB for resumes and 10 MiB for policies. Supporting larger files on Vercel requires a direct-to-Blob upload flow.

## 6. Apply database migrations

Use a private local environment file for the intended production database. Set the production Django variables, `DATABASE_URL`, and `DIRECT_DATABASE_URL`. The direct URL must identify the same database as the pooled URL. Export the values before running commands from `backend/`.

```sh
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python manage.py check --deploy
.venv/bin/python manage.py migrate --plan
.venv/bin/python manage.py migrate
.venv/bin/python manage.py createsuperuser
```

The migration changes the selected database. Review its target and plan first. Vercel builds collect static files automatically. Database migrations run separately so preview builds and simultaneous deployments do not run them against production.

Create a Recruiter account through Django Admin after creating your administrator. Use a unique password for each real account. The development seed command is disabled under production settings.

## 7. Copy existing private uploads when retaining the database

Export the production Blob token in the same local shell. Use the actual directory holding the files referenced by that database. These commands preserve stored file names and retain the local originals.

```sh
.venv/bin/python manage.py copy_private_media_to_blob --source ./private-media --dry-run
.venv/bin/python manage.py copy_private_media_to_blob --source ./private-media
```

The copy can be rerun. It skips identical bytes and stops if a target contains different bytes or a source file is missing. Retry after addressing the reported file. If a fresh production database has no uploads, this step has no files to copy.

## 8. Deploy and verify

Deploy from Vercel after the environment and database are ready. On the resulting HTTPS domain, verify the following.

1. `/api/health/` returns `{"status":"ok"}`.
2. Recruiter and candidate sign-in work, including CSRF-protected writes and logout.
3. Jobs and Candidates show the intended database records.
4. Import the demo CSV against a database containing its UX Researcher job ID. Previously imported demo emails are correctly rejected as duplicates.
5. Upload a small policy and resume, redeploy, and verify both files still open with the correct permissions.
6. Ask the assistant a database question and a policy question. Verify sources, unknown answers, and Confirm/Cancel for a stage change.
7. Refresh a nested React URL and check `/admin/` static assets.

Use Vercel runtime logs to investigate failed requests. Check database connectivity, secret configuration and private Blob access before promoting a deployment. Configure uptime checks, provider quota alerts, and production access controls for the intended users. Login endpoints currently lack application-level rate limiting, and the assistant's default local-memory throttle is per instance. Configure a shared throttle backend and login abuse protection before a broad public launch.

## 9. Ship updates

Push a feature branch to generate a preview with isolated data. Run CI and preview checks, review any migration plan, then merge to the production branch. Apply backward-compatible database migrations separately. Vercel can roll back application deployments, while database recovery follows the database provider's backup procedure.

## References

- [Django on Vercel](https://vercel.com/docs/frameworks/full-stack/django)
- [Vercel Services](https://vercel.com/docs/services)
- [Private Blob Python SDK](https://vercel.com/docs/vercel-blob/python-sdk-reference)
- [Vercel Function limits](https://vercel.com/docs/functions/limitations)

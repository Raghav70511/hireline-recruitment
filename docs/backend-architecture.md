# Backend architecture

This document records the Phase 3 design. The current portal integration and setup are described in the [project guide](../README.md).

One Django project and one PostgreSQL database serve the single DEFITEX organization. Recruiter and candidate views are projections over the same application. The frontend remains a separate Vite project with its existing mock API. The implemented backend exposes database readiness and Django Admin. The remaining sections describe future application behavior.

## Authorization design

| Capability | Recruiter | Viewer | Candidate |
| --- | --- | --- | --- |
| Read recruitment analytics, jobs, pipeline, candidate submissions and HR policies | Organization records | Read-only organization records | Own applications and published job projection only |
| Create/edit jobs, move stages, manage private notes, import CSV, manage policies | Authorized organization writes | None | None |
| Ask assistant questions with citations | Authorized sources | Read-only answers from authorized sources | None |
| Approve a proposed change | Own, unexpired, authorized proposal | None | None |
| Profile, resumes, saved jobs, submissions, notifications | Review role-appropriate submitted information | Read role-appropriate submitted information | Own records only |
| Django Admin | Separate staff flag and Django model permissions | Same | Same |

Current mocks assume a single organization. Avoid inventing tenant memberships. Future request identity must come from the server session. Ignore demo identity headers and exclude role, staff status and ownership IDs from public registration/write schemas. Enforce both queryset scoping and object permissions. Validate file ownership at download time and return private responses. Imported profiles require verified account ownership before linking. Staff-only inspection is already available through Django Admin. Application roles alone confer no API authorization.

## Transaction boundaries

- **Submit.** Resolve the authenticated profile, lock the job, confirm Open and verify resume ownership. Validate and copy candidate-visible details and job snapshot, insert the unique application, initialization history, notification if opted in, and audit entry together. Map a duplicate-key race to 409.
- **Update stage.** Lock the application, check role and expected version, increment the version and append history. Write the candidate-facing notification and redacted audit row in the same transaction. Never copy notes to that notification.
- **Close job.** Lock the same job used by submission, change status and generate relevant closure notices. Past applications retain snapshots.
- **Default resume.** Lock the profile before changing defaults. Keep the referenced old version available for historical applications.
- **Import.** Validate file type, length and headers before decoding with Python’s csv module. Map the raw columns, trim whitespace, normalize stage/availability case, emails and phone formatting. Validate dates, required fields, numeric experience and notice, missing jobs and ambiguous job titles. Return raw/corrected rows, row-level issues and counts. Never infer missing fields. Return a preview identity bound to actor, file digest, mapping and expiry. On explicit confirmation recheck permissions and duplicates, commit the accepted batch transactionally and return imported/skipped counts. Repeat confirmation must not duplicate rows. Profile resolution requires deliberate identity handling. Do not claim an existing account using its email. No import-history table is required by the present UI.

## Recruitment assistant

Hireline uses Groq because its official Python SDK supports native local tool calling on the configured model. Django keeps responsibility for identity, permissions, queries, citations and writes. The default model is `openai/gpt-oss-20b`. Check model availability for your account with the opt-in test below. [Groq models](https://console.groq.com/docs/models) · [Tool use](https://console.groq.com/docs/tool-use/overview)

Create a project key in the Groq console and set `GROQ_API_KEY` in private `backend/.env`. Export the file into the backend process and restart Django. Optional settings are `GROQ_MODEL`, `GROQ_TIMEOUT_SECONDS` (30 per request), `GROQ_MAX_TOOL_ROUNDS` (5) and `GROQ_MAX_COMPLETION_TOKENS` (1024). Configuration is read when a question needs Groq. Install the backend requirements in the existing virtual environment. [Create a Groq key](https://console.groq.com/keys) · [Quickstart](https://console.groq.com/docs/quickstart)

**Request flow.** The session-authenticated recruiter or viewer posts a prompt and optional owned conversation ID to `/api/assistant/chat`. Django sends the prompt, up to six recent Groq messages and nine read-only function schemas. Each tool call receives a matching tool-result message. Django rechecks database permissions and validates arguments on each call. No provider request holds a database transaction open. A successful turn saves both messages together and returns the conversation ID. The portal reuses the same request UUID when retrying a send, so replaying a completed turn returns its stored conversation. A concurrent change produces HTTP 409 so the client can refresh before retrying.

| Tool | Accepted arguments | Database result |
| --- | --- | --- |
| `search_documents` | query, document_id, limit | Ranked passages from current indexed HR policies with verified locations |
| `list_open_jobs` | none | Open job IDs, titles, departments, locations, employment types, statuses and openings |
| `search_jobs` | keyword, department, location, employment_type, status, limit | Keyword searches title and description. Department and location match case-insensitively. |
| `get_job_details` | job_id | Job fields, up to 800 characters of description, experience requirement and active application counts by stage. Required skills and salary have no dedicated job fields. |
| `search_candidates` | name, skills, min_experience, max_experience, max_days, stage, job_id, job_title, availability, limit | One row per active application, including its job, stage, skills, experience, notice and availability |
| `get_candidate_details` | exactly one of application_id, candidate_id, name | Candidate ID means profile UUID. A name is a case-insensitive substring. Multiple applications produce a clarification with job titles and application IDs. |
| `search_candidates_by_notice_period` | max_days, job_id, skills | Active applications with recorded notice at or below the threshold. “Soon” defaults to 15 days. The response shows the applied threshold. |
| `get_application_status` | application_id | Application and profile IDs, job, stage and update timestamp |
| `get_pipeline_summary` | same candidate filters as search, excluding limit | PostgreSQL groups all matching active applications by stage, including zero counts in the displayed summary. Multiple applications by one person count separately. |

**Filtering and follow-ups.** PostgreSQL merges the submitted snapshot with recruiter edits, including explicit nulls. All supplied filters must match. Name and job title allow partial text. Each requested skill must match a whole trimmed token, case-insensitively, in a stored array or comma-separated string. React and React Native are distinct tokens. Missing numeric fields cannot satisfy a numeric filter. Searches accept up to eight skills and return at most 12 records per call. Text filters are bounded to 120 characters and enums use the existing model choices. Tool execution rechecks the active staff role, excludes archived applications and uses bound query parameters.

The persisted Groq turn records its validated searches. A follow-up includes bounded recent messages, source labels and filters so the model can run a fresh search. For example, after “Show candidates who know React”, ask “Which of them can join within ten days?” then “How many of those applications are interviewing?” Model interpretation of conversational filters can vary. Confirm the filters displayed with the result.

**Evidence.** Tool results contain records, normalized filters and a truncation flag. Django renders only retrieved IDs selected by the model. It builds citation text from returned fields, and identifies pipeline aggregates by dataset and a digest of the filters. Invented citations produce the unknown answer. Verified empty searches display the applied filters. Provider failures yield a retryable error. Aggregate counts cover the full query; detail and search answers are bounded. The assistant supports factual retrieval and does not score candidate suitability.

**Privacy and availability.** Groq is an external provider. It receives the question, bounded recent Groq conversation text and the fields above. Common phone and email patterns are masked, but free text can contain other sensitive information. Only send authorized recruiting questions. Authorized policy searches send bounded excerpts to Groq. Resume bytes, contact fields and local assistant turns are excluded. The endpoint uses a per-user request throttle, the SDK permits one transient retry, and a turn can execute at most six calls. The default local-memory throttle is per Django process. Errors leave conversation history available for retry.

**Local features.** Current policy answers use Groq and cite indexed passages. The UI labels historical local answers and local stage-change proposals. A recruiter can propose a stage change, then explicitly confirm or cancel it. Confirmation checks ownership, expiry and expected application version. The model has no write tool. LLM-driven proposals remain future work. See the [document processing and retrieval guide](policy-retrieval.md) for file limits, policy citations and reindexing.

### Verification

From `backend/`, activate the project virtual environment and export the private environment. Use a local PostgreSQL `TEST_DATABASE_URL` with test-database creation privileges.

```sh
set -a
. ./.env
set +a
.venv/bin/python manage.py test tests
```

The default suite mocks Groq at the HTTP transport. To exercise the real provider, explicitly opt in below. Both suites use Django’s disposable local test database. The live suite creates fictional fixtures and exercises open jobs, natural-language notice periods, combined skill searches, interviewing counts, duplicate-name clarification, unknown salary and a credentials request through the assistant endpoint. It checks tool names and filters for the expanded searches. It checks real model access, native tool calling, exact database citations and the unsupported salary response. It consumes provider quota.

```sh
HIRELINE_LIVE_GROQ=1 .venv/bin/python manage.py test tests.live_groq
cd ../frontend
HIRELINE_LIVE_GROQ=1 npm run test:e2e -- assistant.spec.ts
```

The browser harness starts a separate local Django server and seeds fictional jobs and applications. It checks open jobs, two notice-period questions and unknown salary in the Recruiter Portal. Run live suites sequentially to reduce provider throttling. Ordinary Playwright runs exercise provider-error handling with the key disabled.

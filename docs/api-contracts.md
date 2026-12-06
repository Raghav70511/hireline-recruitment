# REST contract plan

**Available now:** `GET /api/health/` returns 200 with `{"status":"ok"}` after querying PostgreSQL, or 503 with `{"status":"unavailable"}`. Django Admin uses its own staff session. All recruitment endpoints below are proposed. The browsers continue using MSW.

## Wire conventions

Keep the existing `/api` prefix and slashless frontend paths for planned business endpoints, or normalize paths centrally before a write. Do not rely on a redirect to add a slash to a POST body. Keep camelCase JSON and opaque string IDs. Serializers map fields explicitly, including jobId → job_id, notice → notice_days, experience → years_experience on profiles, experience → experience_requirement on jobs, candidateId → application_id on action proposals. ID, owner, timestamps, version increments and permission decisions are server-owned.

Use date-only strings on legacy list rows and ISO 8601 timestamps for events. Preserve the six case-sensitive stages Applied, Shortlisted, Interview, Offer, Hired, Rejected and job statuses Open, Closed, Draft. Empty optional strings on the wire and nullable numbers correspond to the existing Zod forms. Candidate-facing input must reject stage, internal notes and arbitrary account/profile ownership. Use separate read projections for recruiter versus candidate contexts.

Default lists return arrays to existing clients. Future opt-in `?page=1&pageSize=25` returns `{count,next,previous,results}` with allowlisted sorting and filters. Maintain `{message}` on failures for the current client; add `code` and `fields` for structured validation. Use 400 invalid input, 401 unauthenticated, 403 insufficient permission, 404 unavailable or out-of-scope records and 409 duplicate/stale/protected records. For legacy writes preserve a JSON acknowledgement even on deletion: the current client always parses JSON. New creates may return 201 with the documented record. Example conflict:

```json
{"message":"This application has changed. Request a new proposal.","code":"stale_application"}
```

## Endpoint families

| Future endpoint under /api | Request and successful response |
| --- | --- |
| POST auth/login, auth/candidate/login, auth/candidate/register, auth/logout | Accept credentials or candidate registration fields. Establish/revoke a Django-authenticated session and return minimal current identity and role. The mock's token shape needs a service-layer adapter. GET auth/me restores the current session. Cookie-based auth requires CSRF validation for writes and restricted credentialed origins. |
| GET/POST jobs, GET/PATCH/DELETE jobs/:id | List Job[], create/edit validated job fields, return compatible Ack for legacy writes. Include UUID and created date on reads. No destructive cascading of applications. |
| GET/POST candidates, GET/PATCH/DELETE candidates/:id | Project Application plus submitted candidate fields, retain candidateSchema compatibility. Manual creation resolves/creates a contact profile, then inserts an application. Update editable recruiter fields explicitly; stage changes append history. Separate private notes from submitted contact snapshots. |
| PATCH candidates/:id {stage,version?} | Reuse the stage transition operation, require authorized recruiter, reject stale expected versions, return Ack. Add version preconditions to interactive clients during integration. GET activity returns sanitized Activity[]. |
| POST candidates/import/preview and candidates/import/confirm | Preview multipart CSV plus mapping, return previewId, raw/clean rows, issues and counts. Confirmation accepts previewId and writes only reviewed rows. Return counts and stable import outcome. Support existing candidates/import cleaned-record contract only with equivalent server-side revalidation. |
| GET/POST documents, GET/DELETE documents/:id | Return authorized HR policy metadata. Multipart uploads return pending metadata. Detail includes verified sections when available. Archive referenced sources. |
| GET candidate/workspace, candidate/jobs, candidate/jobs/:id | Return Workspace aggregate or visible job list/detail. Derive identity on the server. |
| GET/PATCH candidate/profile, PATCH candidate/settings | Read/update own profile fields or notification preference. Verify changes to account email separately. |
| GET/POST candidate/resumes, PATCH/DELETE candidate/resumes/:id | Multipart file or metadata action, set default, replace with a new version or remove from active library. Return Resume or Ack as mapped. Only an owner or authorized reviewer may obtain private bytes via a separate authenticated download. |
| GET/POST candidate/saved-jobs, DELETE candidate/saved-jobs/:jobId | List/save/remove own bookmarks. Duplicate saves can return existing success. |
| GET/POST candidate/applications, GET candidate/applications/:id | Accept Submission and return Application with original job, submitted details, resume version metadata, stage, applied/updated timestamps and candidate-visible history. Prevent same-profile/job duplicates. |
| GET candidate/notifications, PATCH candidate/notifications/:id, POST candidate/notifications/read-all | Own notifications only; read updates are idempotent. Map stored interview/offer/rejection kinds to the frontend's stage event category while preserving descriptive titles. |
| POST assistant/chat | Accept {prompt} and optionally a future conversationId. Return Reply{text,sources,action?}. Use authorized query tools and verifiable citations. A proposed action does not modify recruitment data. If conversation storage is added, scope future GET conversations and message history to requester. |
| POST assistant/actions/:id/confirm or /cancel | Empty body plus authenticated request. Resolve requester, permission, current state, expiry and expected application version. Return action outcome with candidateId/from/to/version and a single execution result. Map persisted Executed to mock confirmed and Cancelled to cancelled. |

The frontend-to-backend mapping lists each current route, exact mock call and role. The architecture document covers CSV confirmation, stage transitions, safe AI actions, idempotency and auditing. No public reset operation or public privileged role selector is proposed.

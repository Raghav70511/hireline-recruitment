# Hireline | DEFITEX recruitment platform

Hireline includes linked recruiter and candidate portals in one browser-only recruitment workspace. It ships with 9 fictional jobs, 48 candidates, sample HR policy excerpts, and a persistent local mock API.

## Run locally

Use Node 22 and npm. From this directory run:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The first visit to `/` starts a recruiter demo. Direct visits to protected routes require a session. To try login, sign out under Settings or visit `/login` in a fresh browser profile.

| Role | Email | Password |
| --- | --- | --- |
| Recruiter | recruiter@defitex.demo | Hireline123 |
| Viewer | viewer@defitex.demo | Hireline123 |

Remember me selects local storage instead of session storage. Settings includes simulated role switching, light/dark appearance, sign out, and a confirmed workspace reset.

## Recruiter workflows

- **Overview** derives job counts, hiring metrics, daily applications, and pipeline charts from the same records as the directory. Selected candidates are those currently hired.
- **Jobs and candidates** support search, filters, sorting, pagination, details, validated edits, and confirmed deletion. Associated candidates must be reassigned before deleting a job.
- **Pipeline** supports drag-and-drop and a keyboard-operable stage selector on each card.
- **CSV import** includes a sample file, raw preview, mapping, normalization, validation, row-level issues, and explicit confirmation. Candidate email identifies duplicates. Unknown references, blank required values, and invalid rows are excluded. Correct source values and re-upload to retry. A batch is committed together.
- **Documents** accepts nonempty PDF, DOCX, and TXT files up to 10 MiB. Uploaded files retain metadata only. Seed policies contain small fictional excerpts. No document indexing, embeddings, or retrieval service is involved.
- **Assistant** uses deterministic request matching. Try “Move Olivia Bennett to Interview.” Review the candidate ID, old stage, and new stage before confirming. Cancel discards the proposal. Changing the candidate after a proposal makes it stale. Policy citations reference only the seeded excerpt. Chat history persists locally.

## Architecture and API boundary

Feature screens call the typed fetch client and TanStack Query hooks in `src/services/api.ts`. Query invalidation refreshes shared data after mutations. Zustand stores session state. Schemas and common domain types are in `src/types`. MSW intercepts HTTP requests in the browser and its handlers persist records to local storage. Clearing browser storage removes the demo. Use localhost or HTTPS for service workers.

| Endpoint | Methods | Purpose |
| --- | --- | --- |
| /api/jobs, /api/candidates | GET, POST | List and create |
| /api/jobs/:id, /api/candidates/:id | GET, PATCH, DELETE | Detail, update, remove |
| /api/candidates/import | POST | Import validated records |
| /api/documents | GET, POST | List and upload metadata |
| /api/documents/:id | DELETE | Remove a document |
| /api/activity | GET | Workspace history |
| /api/assistant/chat | POST | Answer a prompt or store a proposed action |
| /api/assistant/actions/:id/confirm, /cancel | POST | Apply or cancel a pending proposal |
| /api/reset | POST | Restore seeded workspace |

Read endpoints return typed records or lists. CRUD mutations return an acknowledgement, and failures return a non-success status with a message. Confirm and cancel return an action with its updated status.

**Phase 2 boundary.** Authentication, roles, and the demo role header are simulated and provide no production security. A real backend must authenticate the session, check permissions for each write, bind a proposal to its user and workspace, and transactionally verify confirmation, version, and single execution before changing data. No generated text runs as code. For backend integration, disable MSW with `VITE_USE_MOCKS=false`, set `VITE_API_BASE_URL`, and replace demo identity and file transport in the service layer.

## Verification

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Playwright starts or reuses the local Vite server on port 5173. It uses installed Chrome on macOS when available, or the installed Playwright Chromium on other platforms. Set `CHROME_PATH` to select a browser executable.

## Candidate portal

Open `/candidate/login` or follow **Candidate sign in** from the recruiter login screen. Two seeded candidates share the demo password `Hireline123`.

| Candidate | Login |
| --- | --- |
| James Wilson | james.wilson@example.com |
| Maya Rivera | maya.rivera@example.com |

Registration at `/candidate/register` accepts fictional account details, a confirmed demo password, and acceptance of the local demo terms. Mock registration persists a salted PBKDF2 verifier. Plaintext passwords are never written to browser storage. The session store supports tab-scoped sign-in and Remember me. Each candidate request carries its demo session token. The mock handler resolves ownership from that token, checks the role, and scopes reads and writes. Navigating to the other portal does not change the user's role.

| Section | Routes and behavior |
| --- | --- |
| Recruiter | `/login`, `/recruiter/dashboard`, `jobs`, `candidates`, `pipeline`, `import`, `documents`, `assistant`, `settings` under `/recruiter/` |
| Dashboard | `/candidate/dashboard` with account-specific metrics, recent activity and recommendations ranked by skills, location or experience |
| Discovery | `/candidate/jobs`, `/candidate/jobs/:jobId`, `/candidate/saved-jobs` with open-role search, filters, sorting, bookmarks and application links |
| Apply | `/candidate/jobs/:jobId/apply` reviews personal details, selects or uploads a resume, collects qualifications and an optional cover letter, then requires explicit submission |
| Tracking | `/candidate/applications`, `/candidate/applications/:applicationId` display submitted details, resume metadata and the actual stage history |
| Account | `/candidate/profile`, `/candidate/resume`, `/candidate/notifications`, `/candidate/settings` manage personal information, resume versions, read states, appearance and in-app preferences |

Profile completion uses eight equally weighted fields listed on the profile screen. Candidates can edit experience, education, links and skills independently of their submitted applications. Dashboard recommendations use deterministic matching. When no job matches, the dashboard directs the candidate to complete their profile.

### Shared data and synchronization

One local mock database holds both portals. On first access an additive migration attaches candidate profiles, owned resources and applications to the existing recruiter data. Matching seeded accounts link to existing records using their fictional email. Existing recruiter edits survive. Fresh seeds and resets include multiple applications per demo profile. Recruiter Settings → Reset data restores both portals and invalidates candidate sessions.

Each application ID also identifies its recruiter pipeline row. One person can apply for several jobs. Submission, linked recruiter row, status history and notification commit together inside the existing browser lock. Rechecks at submission time reject duplicate applications, unavailable resumes and jobs that have closed. Recruiter stage edits and confirmed assistant actions call the same history/notification hook. Proposals and cancellations create no candidate event. Job closure removes the opening from discovery, preserves existing applications and notifies affected subscribers. Settings can turn future notifications off without hiding stage history.

Submitted contact details, job information, cover letter and resume metadata are snapshots. Profile edits and resume replacements do not rewrite them. The visible stage and history update together. Recruiters can edit the linked row or deliberately delete it, which removes that application and its related notifications. A linked submission stays associated with its original job. Recruiter notes and other candidates' information are excluded from candidate responses.

Query keys include the candidate session, account changes clear cached data, and storage events invalidate queries in other tabs on the same origin. To demonstrate both roles simultaneously, use separate tabs with **Remember me** unchecked. Refreshing either tab also reads the persisted state.

### Candidate mock contracts

| Endpoint under /api | Methods | Scope |
| --- | --- | --- |
| auth/candidate/register, auth/candidate/login | POST | Create fictional account or issue mock session |
| candidate/workspace | GET | Current account's dashboard, owned resources and visible jobs |
| candidate/profile | GET, PATCH | Read and validate current profile |
| candidate/jobs, candidate/jobs/:id | GET | Open listings and permitted linked job details |
| candidate/applications, candidate/applications/:id | GET | Current candidate's submissions |
| candidate/applications | POST | Validate and submit |
| candidate/saved-jobs, candidate/saved-jobs/:jobId | GET, POST / DELETE | Bookmarks |
| candidate/resumes, candidate/resumes/:id | GET, POST / PATCH, DELETE | Resume metadata, replacement and default selection |
| candidate/notifications, candidate/notifications/:id, candidate/notifications/read-all | GET / PATCH / POST | List and mark read |
| candidate/settings, candidate/logout | PATCH / POST | Notification preference and session revocation |

### Project layout and change inventory

```text
recruitment-platform/frontend/
  src/app/                  App.tsx, CandidateRoutes.tsx
  src/layouts/              AuthLayout, RecruiterLayout, CandidateLayout
  src/features/candidate/   Auth, Dashboard, Jobs, Applications, Profile,
                            Resumes, Notifications, Settings, shared, model,
                            resumePreview
  src/features/             existing recruiter features and shared login
  src/components/           shared UI, forms, record details and feedback
  src/mocks/                handlers, seed, assistant, candidateApi, candidateData
  src/services/             shared typed HTTP client and Query mutations
  src/stores/               shared role, candidate token and session persistence
  src/types/                recruiter types and candidate persistence models
  src/styles/               shared tokens and candidate.css
  src/test/                 portal.test.tsx, candidate.test.ts
  e2e/                      workflows.spec.ts, candidate.spec.ts
```

Candidate features, layout, routes, mock API/data modules, persistence types, stylesheet and tests are new. Integration edits are in the existing router, recruiter login, record details, API client, session store, shared types, mock handlers and seed generator. Both portals reuse the installed dependencies and lockfile.


<details>
<summary>Created and modified files, relative to frontend/</summary>

**Created**

- `e2e/candidate.spec.ts`
- `src/app/CandidateRoutes.tsx`
- `src/features/candidate/Applications.tsx`
- `src/features/candidate/Auth.tsx`
- `src/features/candidate/Dashboard.tsx`
- `src/features/candidate/Jobs.tsx`
- `src/features/candidate/Notifications.tsx`
- `src/features/candidate/Profile.tsx`
- `src/features/candidate/Resumes.tsx`
- `src/features/candidate/Settings.tsx`
- `src/features/candidate/model.ts`
- `src/features/candidate/resumePreview.ts`
- `src/features/candidate/shared.tsx`
- `src/layouts/CandidateLayout.tsx`
- `src/mocks/candidateApi.ts`
- `src/mocks/candidateData.ts`
- `src/styles/candidate.css`
- `src/test/candidate.test.ts`
- `src/types/portal.ts`

**Modified**

- `README.md`
- `src/app/App.tsx`
- `src/components/common/Records.tsx`
- `src/features/auth/Login.tsx`
- `src/mocks/handlers.ts`
- `src/mocks/seed.ts`
- `src/services/api.ts`
- `src/stores/session.ts`
- `src/types/index.ts`

</details>

### Demo limits and backend handoff

Resume uploads validate extension and size (default 5 MiB, configurable via `VITE_RESUME_MAX_BYTES`). Metadata persists. An uploaded PDF can be previewed from its local bytes in the current tab until refresh or sign-out. DOCX files and seeded resume metadata have no document preview. There is no server upload, resume parsing or scoring. Notifications are local events. Historical seeded timestamps represent demo records, not scheduled meetings.

Anyone with browser storage access can inspect or modify the mock database. Production integration needs server-owned identities and sessions, authorization and field filtering on every request, database constraints for candidate/job uniqueness, and transactions for applications, stage history, notifications and AI confirmations. Replace local resume handling with authorized file storage and access-controlled downloads. Replace mock session headers in the shared API client. Existing validation, page components and workflow sequencing can then consume equivalent backend contracts.

Run `npm test` and `npm run test:e2e` for both portals, `npm run lint` for static checks, and `npm run build` for strict TypeScript checking and the Vite production bundle. `npm run preview` serves the generated build locally.

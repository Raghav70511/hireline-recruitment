# Hireline | DEFITEX Recruiter Portal

Phase 1 is a browser-only recruitment workspace. It ships with 9 fictional jobs, 48 candidates, sample HR policy excerpts, and a persistent local mock API.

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

## Workflows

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

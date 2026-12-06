# Backend architecture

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

## Future assistant and document retrieval

Read tools accept typed filters over permission-scoped ORM querysets. They return only approved fields and source references including candidate/application or job IDs. Separate policy retrieval should return verified excerpts from an authorized document. A future chunk record can hold document/version ID, order, extracted text and optional page or section, after the retrieval implementation is selected. Cite actual evidence. Unsupported queries return the existing unknown-answer response. The model never receives arbitrary SQL execution or write credentials.

A future PendingAction will store a UUID, requesting user, whitelisted action type, target application, proposed changes, expected stage/version, status, created/expires/approved/executed timestamps. Persist only a proposal when the user asks for a change. Resolve ambiguity by asking for an application ID. Confirmation must be explicit. Cancel leaves the application unchanged.

The confirmation transaction will lock the proposal and application, check user, role, expiration, status and expected version, then use the same validated stage-change logic as a manual update. Record approval, result, history, notification and redacted audit entry atomically. Replaying an executed proposal returns its recorded outcome or a documented 409, without repeating side effects. Candidate-facing records never reveal approval discussions. Design statuses are Pending, Approved, Executed, Cancelled, Expired and Failed. Log only required identifiers and allowlisted deltas such as stage names or version numbers. Never record passwords, bearer tokens, raw resume contents or entire prompts by default.

## Phase boundary

Phase 4 establishes session authentication, verified ownership and tested object-level authorization. CRUD, CSV ingestion, private delivery, document extraction, conversation storage, model tools and safe-action execution are subsequent features. No external notification service, AI SDK, vector service or deployment was added.

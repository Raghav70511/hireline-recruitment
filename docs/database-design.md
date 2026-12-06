# Database design

All domain primary keys are UUIDs, which serialize as opaque strings. Records use timezone-aware creation and update timestamps. The custom user keeps Django’s date joined and last login. The database owns application identity independently of browser storage and demo ID formats.

```mermaid
erDiagram
    USER o|--o| CANDIDATE_PROFILE : owns
    USER ||--o{ JOB : creates
    CANDIDATE_PROFILE ||--o{ RESUME : stores
    CANDIDATE_PROFILE ||--o{ APPLICATION : submits
    JOB ||--o{ APPLICATION : receives
    RESUME o|--o{ APPLICATION : accompanies
    APPLICATION ||--o{ APPLICATION_STAGE_HISTORY : records
    USER o|--o{ APPLICATION_STAGE_HISTORY : changes
    CANDIDATE_PROFILE ||--o{ SAVED_JOB : saves
    JOB ||--o{ SAVED_JOB : bookmarked
    USER ||--o{ NOTIFICATION : receives
    JOB o|--o{ NOTIFICATION : concerns
    APPLICATION o|--o{ NOTIFICATION : concerns
    USER ||--o{ DOCUMENT : uploads
    USER o|--o{ AUDIT_LOG : acts
```

| Model | Identity, validation and storage |
| --- | --- |
| User | Email replaces username. Manager and save normalize case/spacing. A unique index plus a canonical lowercase, trimmed, nonempty database check covers direct writes. Role is constrained to Recruiter, Candidate or Viewer. New accounts default to Candidate. Password hashing uses Django. Staff/superuser flags are independent. |
| CandidateProfile | Optional unique user FK, explicit verified linking in the future. Contact email is searchable and nonunique. Two people or unverified imports may share a contact address. Nullable experience and notice distinguish unknown from zero. Both are nonnegative at database level. Skills are a JSON array of strings, work entries contain role/organization, education entries contain qualification/school. Model validators check populated structures. Links are URL fields. |
| Job | Recruiter author, title, department, location, description, free-text experience requirement, employment type, positive openings and controlled Draft/Open/Closed status. Experience accepts labels such as “3–5 years” and rejects blank text during validation. The current UI has no required-skills or salary field. |
| Application | One unique profile/job pair. Current stage, source and version live on the application. The applied_at timestamp preserves the original application date on historical imports. Separate submitted details and public job snapshots preserve what was submitted. Private recruiter notes are a separate column. Resume required for portal source, optional for manual or CSV entries. A profile can be at different stages for different jobs. |
| ApplicationStageHistory | An ordered record of an observed change, with previous/new stage, actor, source and timestamp. Empty previous stage identifies initialization. Both the application and history reference the same stage enum. Database checks reject unknown stages and no-op changes. |
| Resume | Owned private file, original filename, size, content type and default flag. A partial unique index permits at most one default per profile. Size and extension validators run at the model/form boundary. A positive byte count is enforced by PostgreSQL. Replace by creating a new version and changing the default. Archive retired versions via archived_at. A database check prevents an archived resume being the default. Referenced versions and their files are retained. |
| SavedJob | A unique profile/job pair and save date. Removing a bookmark has no effect on an application. |
| Notification | Recipient plus optional application and job. Read state derives from nullable read_at. Kinds cover submission, general stage, interview, offer, rejection and job closure. Model validation checks linked application ownership and job consistency. |
| Document | Private file, original filename, type, size, uploader and lifecycle status. Archive flag preserves future citations. Pending is the initial state. There is no extraction worker in this phase. |
| AuditLog | Actor, action, target resource type and UUID, source and redacted JSON changes. Generic target identifiers allow retention across resource archival. Audit rows carry no cascading reference to the target. |

**Constraint boundaries.** Foreign keys, uniqueness and CHECK constraints apply to concurrent and bulk SQL writes. Django `full_clean()` additionally checks choices, links, file metadata, JSON structure, role-limited relations and cross-table rules such as resume ownership. Ordinary `save()` does not call it. Future API services must validate data and recheck ownership, job status and authorization inside the write transaction. Snapshot immutability, history continuity, file content identification and append-only audit retention require controls on future write paths.

**Index choices.** Primary keys, unique pairs, one-to-one relations and Django foreign keys already supply indexes. Job status/descending creation time supports published listings, department/location supports filters. Profiles use a lower(email) lookup index for explicit case-normalized searches. Stage/application time and standalone application time support the pipeline and recent applications. The partial notification index serves each recipient’s unread feed in time order. The audit target/type/time index supports ordered inspection. Keyword search optimization can follow actual query plans.

**Deletion and retention.** Jobs and profiles with applications, linked users, referenced resumes and historical actors are protected. Stage history and linked notifications also protect their applications. Close a job or deactivate an account to end access. Unreferenced bookmarks can cascade on profile/job deletion. Django Admin exposes domain records for inspection only. ORM deletion of unreferenced metadata does not delete stored files. Archive documents rather than removing historical references. Future deletion/retention services must coordinate file cleanup, audit retention and any required anonymization. The mock’s hard removal behavior needs a documented conflict or archival response when historical records exist.

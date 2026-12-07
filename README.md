# Hireline recruitment platform

Both React portals use the Django API and PostgreSQL. The recruiter portal displays jobs, applications, hiring stages, audit activity and uploaded policies. The candidate portal displays open jobs and the signed-in candidate’s profile, submissions, resumes, bookmarks and notifications.

Start Django on port 8043 using the [backend setup](backend/README.md). In a second terminal, run `cd frontend && npm ci && npm run dev`. Open the Vite URL and choose recruiter or candidate sign-in. Candidate registration is available from the sign-in page.

The frontend sends requests to the same-origin `/api` path. Django authenticates the session, enforces role and record ownership, and reads the database configured in its private environment. Existing development records appear when the configured database contains them.

See the [frontend guide](frontend/README.md) for browser tests and the [database design](docs/database-design.md) for the original foundation schema.

The recruiter assistant uses Groq to search jobs and applications, combine skills, experience and notice-period filters, retrieve details and count applications by hiring stage. Configure the backend key, then run the fictional-data smoke test before enabling it for recruiters. [Assistant setup and verification](docs/backend-architecture.md#recruitment-assistant)

Recruiters can upload PDF, DOCX and TXT policies and ask the assistant for cited passages. [Policy retrieval, demo files and indexing commands](docs/policy-retrieval.md)

Deploy both portals and Django to Vercel using the [GitHub and Vercel deployment steps](docs/vercel-deployment.md).

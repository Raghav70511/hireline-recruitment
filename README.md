# Hireline · DEFITEX recruitment platform

Hireline has two React portals and a Django/PostgreSQL backend foundation. The recruiter and candidate portals run together in the browser with their existing Mock Service Worker. The Django service runs independently. Its only application API is the database readiness check at `GET /api/health/`. Django Admin is available for staff inspection at `/admin/`.

| Directory | Contents |
| --- | --- |
| [frontend](frontend/README.md) | Recruiter and candidate demos, routes, local credentials and browser tests |
| [backend](backend/README.md) | Django settings, domain models, migrations, private files, development fixtures and tests |
| [docs](docs/backend-architecture.md) | Architecture, authorization boundaries and future transaction design |

## Local development

Start the frontend with `cd frontend && npm ci && npm run dev`. Keep MSW enabled. To run Django, create a dedicated PostgreSQL database, configure the environment and follow the [backend setup](backend/README.md). Starting Django does not change either portal’s data source.

See the [database design and ER diagram](docs/database-design.md), [proposed REST contracts](docs/api-contracts.md), and [route-by-route frontend audit](docs/frontend-backend-mapping.md). Phase 4 will establish API authentication, verified account ownership and server-side role and object authorization. Recruitment CRUD, CSV processing, secure downloads, document retrieval and approved AI execution belong to later milestones.

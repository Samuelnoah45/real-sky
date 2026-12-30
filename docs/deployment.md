# Deployment

Everything in this doc is **Planned**. Today only the database runs in Docker, for local development.

## Environments

| Environment | Purpose | Data |
| --- | --- | --- |
| local | development | seed data |
| staging | testing before release, demos for pilot companies | seed or anonymized data |
| production | live companies | real data |

## Runtime pieces

| Service | Image | Notes |
| --- | --- | --- |
| `web` | Nginx serving the built frontend (`frontend/dist`) | SPA fallback to `index.html`; long cache for hashed assets |
| `api` | Node 20 slim running `node dist/main` | needs a persistent private volume for receipts at `FILE_STORAGE_DIR`, shared by every copy of the API, until object storage is added; otherwise stateless |
| `worker` | same image as `api`, started with the worker entrypoint | BullMQ jobs |
| `db` | PostgreSQL 16 (managed service preferred) | daily backups, point-in-time recovery if available |
| `redis` | Redis 7 (managed or container) | queues, cache, rate limits |
| object storage | S3-compatible bucket(s) | public media behind a CDN, private documents signed only |
| reverse proxy | Nginx, Caddy or a cloud load balancer | TLS, HSTS, gzip/brotli, request size limits |

Each app gets a multi-stage `Dockerfile` (install → build → small runtime image, non-root user).

## Hosting

Any cloud or a local Ethiopian host works, since everything is containers. Things to weigh:

- **Latency to users in Ethiopia:** a data center close to East Africa, or at least a CDN with a nearby edge for media, makes the building map and photos feel faster.
- **Webhooks:** Meta, and payment providers if online payment comes later, must be able to reach the API's webhook URL over HTTPS.
- **Data rules:** check with the pilot company whether customer ID documents must stay in Ethiopia. **Open.**

A simple first production setup: one VM or small cluster running `web`, `api` and `worker` with Docker Compose, a managed PostgreSQL, Redis, and an S3-compatible bucket with a CDN. Move to Kubernetes or a container platform only when one VM is not enough.

## CI/CD (GitHub Actions)

**Built:** `.github/workflows/ci.yml` runs on every pull request and on pushes to `main`. It builds the backend, runs its unit tests and its end-to-end tests against a PostgreSQL 16 service container, and type checks and builds the frontend. Linting, frontend tests, Playwright and everything under "On merge to `main`" are still planned.

On every pull request:

1. Install with `npm ci` in `frontend/` and `backend/` (cached).
2. Lint and type check.
3. Backend unit and integration tests (PostgreSQL service container).
4. Frontend unit tests and production build.
5. Playwright smoke tests against the built app (later).

On merge to `main`:

1. Build and push `web` and `api` images tagged with the commit SHA.
2. Deploy to staging, run migrations, run smoke tests.
3. Promote the same images to production by manual approval.
4. Run migrations, then roll the `api` and `worker` containers.

## Configuration and secrets

- Environment variables are listed in [setup](setup.md#environment-variables).
- Production secrets live in the host's secret store or GitHub Actions environment secrets, never in the repo or images.
- `DB_SYNCHRONIZE` must be unset in staging and production.

## Backups and recovery

- Daily full database backup, kept 30 days; WAL archiving for point-in-time recovery where the host supports it.
- Daily backup of the receipts folder (`FILE_STORAGE_DIR`), kept as long as the database backups and stored just as privately. The database only holds the names of the files.
- Object storage versioning on the private documents bucket.
- A restore is tested on staging at least once a month. A backup that has never been restored doesn't count.

## Monitoring

- Error tracking: Sentry (frontend and backend).
- Logs: structured JSON logs from NestJS, shipped to a log service; no personal data in logs.
- Health checks: `GET /api/health` (database and Redis) for the load balancer.
- Uptime checks on the public site and the API.
- Alerts on failed jobs, webhook verification failures and receipts left unchecked for days.

## Release checklist

- Migrations reviewed and tested on staging data.
- `.env.example` updated for any new variable.
- Docs in `docs/` updated and labels moved from **Planned** to **Built**.
- Rollback plan: previous image tag ready; migration is backward compatible with it.

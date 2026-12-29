# Local setup

## Requirements

- Node.js 20 or newer, npm
- Docker with Docker Compose
- Git

## Run the starter (Built)

```bash
git clone https://github.com/Samuelnoah45/real-sky.git
cd real-sky

# 1. Environment files
cp .env.example .env
cp .env.example backend/.env
echo "VITE_API_URL=http://localhost:3000/api" > frontend/.env

# 2. Database (PostgreSQL 16 on localhost:5432)
docker compose up -d db

# 3. Backend on http://localhost:3000/api
cd backend
npm install
npm run start:dev

# 4. Frontend on http://localhost:5173 (second terminal)
cd frontend
npm install
npm run dev
```

Set `JWT_SECRET` in `backend/.env` to at least 32 random characters (`openssl rand -base64 48`); the API won't start without it. With `DB_MIGRATE_ON_START=true` (the default in `.env.example`) the API runs the migrations when it starts. To run them by hand: `npm run migration:run` in `backend/`.

Then open http://localhost:5173, choose **Set up a company**, and you are signed in as its Owner. Invite the rest of the team from **People**. See [user management](user-management.md).

Quick check:

```bash
curl http://localhost:3000/api/properties
# 401 {"code":"NOT_SIGNED_IN", ...}  every route except /auth needs a token now
```

**If you ran the starter before user management:** its tables were created by `synchronize` with other column names. Reset the local database once with `docker compose down -v`, then start again.

**If you have a local database from before December 29, 2026:** nothing to reset. The two new migrations run when the API starts. The first one **deletes the equipment sales table and its records**, changes properties marked `rented` to `reserved`, and turns `tenant` customers into buyers and `landlord` customers into sellers. To keep a copy first:

```bash
docker compose exec db pg_dump -U realsky realsky > before-sites.sql
```

The second one adds sites and customer tracking, and rewrites Ethiopian phone numbers as `+251…`.

**Sales and payments** come with one more migration, `SalesAndPayments`. It also runs when the API starts, with nothing to reset. It gives the built-in roles their new permissions (custom roles need them added by hand), sets every company to 7 days and no fee, and makes a reservation with no end date for each lead that is already at `reserved`. Leads already at `contract_signed` or later keep their stage; record their sale from the lead to start tracking payments. Uploaded receipts go to `backend/storage` unless `FILE_STORAGE_DIR` says otherwise. Reverting the migration deletes every reservation, sale and payment.

### Useful commands

| Where | Command | What it does |
| --- | --- | --- |
| root | `docker compose up -d db` | start PostgreSQL |
| root | `docker compose down` | stop it (data stays in the `db-data` volume) |
| root | `docker compose down -v` | stop and delete the data |
| root | `docker compose exec db psql -U realsky -d realsky` | open a SQL shell |
| backend | `npm run start:dev` | API with reload |
| backend | `npm run build` | compile to `dist/` |
| backend | `npm run migration:run` | apply pending migrations |
| backend | `npm run migration:revert` | undo the last migration |
| backend | `npm run migration:generate -- src/database/migrations/Name` | write a migration from entity changes |
| backend | `npm test` | unit tests |
| backend | `npm run test:e2e` | end-to-end tests (needs a `realsky_test` database). Add `-- customer`, `-- sales` or `-- user` for one file. |
| frontend | `npm run dev` | Vite dev server |
| frontend | `npm run build` | type check and production build |
| frontend | `npm run type-check` | `vue-tsc` only |

## Environment variables

### Built (used by the starter today)

| Variable | Used by | Default | Description |
| --- | --- | --- | --- |
| `POSTGRES_USER` | compose, backend | `realsky` | Database user |
| `POSTGRES_PASSWORD` | compose, backend | `change-me` | Database password. Always change outside local dev. |
| `POSTGRES_DB` | compose, backend | `realsky` | Database name |
| `POSTGRES_HOST` | backend | `localhost` | Database host (`db` inside Compose) |
| `POSTGRES_PORT` | compose, backend | `5432` | Database port |
| `PORT` | backend | `3000` | API port |
| `CORS_ORIGIN` | backend | `http://localhost:5173` | Allowed browser origin |
| `DB_SYNCHRONIZE` | backend | unset (false) | `true` creates tables from entities. Keep it off; use migrations. |
| `DB_MIGRATE_ON_START` | backend | unset (false) | `true` runs pending migrations when the API starts |
| `JWT_SECRET` | backend | none, required | Signs access tokens. At least 32 characters. |
| `ACCESS_TOKEN_MINUTES` | backend | `15` | Access token lifetime |
| `REFRESH_TOKEN_DAYS` | backend | `30` | Refresh token and session lifetime |
| `COOKIE_SECURE` | backend | unset | `true` in production |
| `APP_URL` | backend | `http://localhost:5173` | Frontend URL used in invitation and reset links |
| `ALLOW_SIGNUP` | backend | `true` | `false` turns off company sign-up |
| `EXPOSE_DEV_LINKS` | backend | unset | `true` returns forgot-password links in the response. Local only. |
| `TRUST_PROXY` | backend | unset | `true` behind a reverse proxy |
| `FILE_STORAGE_DIR` | backend | `./storage` | Private folder for uploaded receipts. Must be kept and backed up in production, and never served by a web server. |
| `NODE_ENV` | backend | unset | `production` hides dev-only logging of reset links |
| `VITE_API_URL` | frontend | `http://localhost:3000/api` | API base URL, read at build time |

### Planned

| Variable | Description |
| --- | --- |
| `API_URL` | Public URL of the API, used for webhook callback URLs |
| `REDIS_URL` | Redis for BullMQ, cache and rate limits |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET_PUBLIC`, `S3_BUCKET_PRIVATE`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Object storage. Use MinIO locally. |
| `CDN_URL` | Optional CDN in front of public media |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | Email |
| `SMS_PROVIDER`, `SMS_API_KEY`, `SMS_SENDER_ID` | Local SMS gateway (provider not chosen) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | Telegram notifications and bot |
| `CHAPA_SECRET_KEY`, `CHAPA_WEBHOOK_SECRET` | Chapa payments (later: online payment waits) |
| `TELEBIRR_APP_ID`, `TELEBIRR_APP_KEY`, `TELEBIRR_MERCHANT_CODE`, `TELEBIRR_PUBLIC_KEY`, `TELEBIRR_PRIVATE_KEY` | Telebirr payments (later: online payment waits). Exact names depend on the provider's current API. |
| `META_APP_ID`, `META_APP_SECRET`, `META_VERIFY_TOKEN` | Meta lead ads (later phase) |
| `FIELD_ENCRYPTION_KEY` | Key for encrypting ID numbers at rest |
| `SENTRY_DSN` | Error tracking |
| `VITE_DEFAULT_LOCALE` | `am` or `en` |
| `VITE_MAP_STYLE_URL` | MapLibre style URL for site maps (see [visualization](visualization.md)) |

Secrets never go in the repo. `.env` and `.env.*` are already in `.gitignore` (except `.env.example`). Add every new variable to `.env.example` with a safe placeholder in the same pull request that uses it.

## Planned local services

When Redis and object storage are added, `docker-compose.yml` gains:

```yaml
  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]
  minio:
    image: minio/minio
    command: server /data --console-address ":9001"
    ports: ["9000:9000", "9001:9001"]
    environment:
      MINIO_ROOT_USER: realsky
      MINIO_ROOT_PASSWORD: change-me-too
```

## Seed data (Planned)

`npm run seed` in `backend/` will create one demo company, an admin, an agent, a finance user, one compound with two blocks, home types, a few hundred homes in mixed statuses, customers, leads and sales with installments, so every screen has something to show.

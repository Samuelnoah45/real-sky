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

With `DB_SYNCHRONIZE=true` the backend creates the tables from the entities on start. This is for development only.

Quick check:

```bash
curl http://localhost:3000/api/properties
# []
```

### Useful commands

| Where | Command | What it does |
| --- | --- | --- |
| root | `docker compose up -d db` | start PostgreSQL |
| root | `docker compose down` | stop it (data stays in the `db-data` volume) |
| root | `docker compose down -v` | stop and delete the data |
| root | `docker compose exec db psql -U realsky -d realsky` | open a SQL shell |
| backend | `npm run start:dev` | API with reload |
| backend | `npm run build` | compile to `dist/` |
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
| `DB_SYNCHRONIZE` | backend | unset (false) | `true` creates tables from entities. Never in production. |
| `VITE_API_URL` | frontend | `http://localhost:3000/api` | API base URL, read at build time |

### Planned

| Variable | Description |
| --- | --- |
| `NODE_ENV` | `development`, `test`, `production` |
| `APP_URL` | Public URL of the frontend, used in emails and payment return URLs |
| `API_URL` | Public URL of the API, used for webhook callback URLs |
| `JWT_ACCESS_SECRET`, `JWT_ACCESS_TTL` | Access token signing key and lifetime (for example `15m`) |
| `JWT_REFRESH_SECRET`, `JWT_REFRESH_TTL` | Refresh token key and lifetime (for example `30d`) |
| `REDIS_URL` | Redis for BullMQ, cache and rate limits |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET_PUBLIC`, `S3_BUCKET_PRIVATE`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Object storage. Use MinIO locally. |
| `CDN_URL` | Optional CDN in front of public media |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | Email |
| `SMS_PROVIDER`, `SMS_API_KEY`, `SMS_SENDER_ID` | Local SMS gateway (provider not chosen) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | Telegram notifications and bot |
| `CHAPA_SECRET_KEY`, `CHAPA_WEBHOOK_SECRET` | Chapa payments (**Open**: question 5) |
| `TELEBIRR_APP_ID`, `TELEBIRR_APP_KEY`, `TELEBIRR_MERCHANT_CODE`, `TELEBIRR_PUBLIC_KEY`, `TELEBIRR_PRIVATE_KEY` | Telebirr payments (**Open**: question 5). Exact names depend on the provider's current API. |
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

`npm run seed` in `backend/` will create one demo company, an admin, an agent, a finance user, one project with two buildings, unit types, a few hundred units in mixed statuses, customers, leads and sales with installments, so every screen has something to show.

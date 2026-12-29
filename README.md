# Real Estate Sky

Real Estate Sky is a management system for real estate businesses. Agencies use it to manage their **properties**, their **customers**, and the **equipment they sell**.

## Documentation

Technical docs are in [`docs/`](docs/README.md):

- [Architecture](docs/architecture.md)
- [Data model](docs/data-model.md)
- [Visualization (building spins, 3D, 360° tours)](docs/visualization.md)
- [API reference](docs/api-reference.md)
- [Local setup and environment variables](docs/setup.md)
- [User management (roles, permissions, teams, sign-in)](docs/user-management.md)
- [Conventions](docs/conventions.md)
- [Deployment](docs/deployment.md)
- [Open questions](docs/open-questions.md)

## Stack

| Part | Tech |
| --- | --- |
| Frontend | Vue 3, Vite, TypeScript, Vue Router, Pinia |
| Backend | NestJS, TypeScript, TypeORM |
| Database | PostgreSQL 16 (Docker Compose) |

## Project layout

```
real-sky/
├── frontend/          # Vue 3 single-page app
│   └── src/
│       ├── views/     # Sales pages, auth/ (sign-in) and admin/ (people, roles, branches, teams, activity)
│       ├── stores/    # Pinia stores
│       ├── router/    # Vue Router
│       └── api/       # Small fetch client for the backend
├── backend/           # NestJS REST API
│   └── src/
│       ├── properties/
│       ├── customers/
│       ├── equipment-sales/
│       ├── modules/   # access, auth, users, roles, org, companies, activity
│       └── database/  # TypeORM data source and migrations
├── docker-compose.yml # PostgreSQL
└── .env.example
```

## Data model

User management (companies, branches, teams, users, roles, sessions, activity log) is described in [docs/user-management.md](docs/user-management.md). Every sales record belongs to a company and an owner.

- **Property**: title, address, city, type (house, apartment, land, commercial), status (available, reserved, sold, rented), price, bedrooms, bathrooms, area.
- **Customer**: full name, email, phone, type (buyer, seller, tenant, landlord), notes.
- **Equipment sale**: item name, quantity, unit price, sale date, status (pending, paid, delivered, cancelled), linked to a customer and optionally to a property.

## Run it locally

Requirements: Node.js 20+, npm and Docker.

```bash
# 1. Environment files
cp .env.example .env
cp .env.example backend/.env
echo "VITE_API_URL=http://localhost:3000/api" > frontend/.env

# 2. Database
docker compose up -d db

# 3. Backend on http://localhost:3000/api
cd backend
npm install
npm run start:dev

# 4. Frontend on http://localhost:5173 (in another terminal)
cd frontend
npm install
npm run dev
```

Set `JWT_SECRET` in `backend/.env` to at least 32 random characters first. The API runs its migrations on start (`DB_MIGRATE_ON_START=true`). Open http://localhost:5173 and choose **Set up a company** to create the first Owner account.

## API

All routes are under `/api` and need a sign-in token, except `/auth/*`. The user management routes (`/auth`, `/me`, `/users`, `/roles`, `/branches`, `/teams`, `/company`, `/activity`) are listed in [docs/user-management.md](docs/user-management.md#api).

| Resource | Routes |
| --- | --- |
| Properties | `GET/POST /properties`, `GET/PATCH/DELETE /properties/:id`, `POST /properties/:id/assign` |
| Customers | `GET/POST /customers`, `GET/PATCH/DELETE /customers/:id`, `POST /customers/:id/assign` |
| Equipment sales | `GET/POST /equipment-sales`, `GET/PATCH/DELETE /equipment-sales/:id` |

## Next steps

- Projects, buildings, floors and units in place of the flat property
- Reservations, sales and installment payments
- Email and SMS sending for invitations and resets
- Property photos and documents
- CI

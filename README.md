# Real Estate Sky

Real Estate Sky is a management system for real estate businesses. Companies use it to manage their **sites and homes**, their **customers**, the **salespeople** who bring those customers in, and the **sales and payments** that follow.

## Documentation

Technical docs are in [`docs/`](docs/README.md):

- [Architecture](docs/architecture.md)
- [Data model](docs/data-model.md)
- [Visualization (building spins, 3D, 360° tours)](docs/visualization.md)
- [API reference](docs/api-reference.md)
- [Local setup and environment variables](docs/setup.md)
- [User management (roles, permissions, teams, sign-in)](docs/user-management.md)
- [Sites, buildings and homes](docs/sites.md)
- [Customer tracking (leads, follow-ups, visits)](docs/customer-tracking.md)
- [Sales and payments (reservations, payment plans, receipts)](docs/sales-and-payments.md)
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
│       ├── views/     # Customers, leads/, sales/, sites/, auth/ (sign-in) and admin/ (people, roles, branches, teams, activity)
│       ├── components/ # Shared parts, tracking/ for leads, follow-ups and visits, sales/ for sales and receipts
│       ├── stores/    # Pinia stores
│       ├── router/    # Vue Router
│       └── api/       # Small fetch client for the backend
├── backend/           # NestJS REST API
│   └── src/
│       ├── properties/
│       ├── customers/
│       ├── modules/   # access, auth, users, roles, org, companies, activity, sites, leads, sales, files
│       └── database/  # TypeORM data source and migrations
├── docker-compose.yml # PostgreSQL
└── .env.example
```

## Data model

User management (companies, branches, teams, users, roles, sessions, activity log) is described in [docs/user-management.md](docs/user-management.md). Every sales record belongs to a company and an owner.

- **Site**: one apartment building or a compound. It holds buildings, floors, home types and homes, and the salespeople who sell there. See [docs/sites.md](docs/sites.md).
- **Customer**: full name, email, phone, type (buyer, seller), notes.
- **Lead**, **follow-up**, **visit** and the customer's **history**. See [docs/customer-tracking.md](docs/customer-tracking.md).
- **Payment plan**, **reservation**, **sale**, **installment**, **payment** and its **receipt**. See [docs/sales-and-payments.md](docs/sales-and-payments.md).
- **Property**: the flat listing from the first version: title, address, city, type, status (available, reserved, sold), price, bedrooms, bathrooms, area. Not linked to sites.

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

Set `JWT_SECRET` in `backend/.env` to at least 32 random characters first. Uploaded receipts are kept in `backend/storage` (`FILE_STORAGE_DIR`), which git ignores. The API runs its migrations on start (`DB_MIGRATE_ON_START=true`). Open http://localhost:5173 and choose **Set up a company** to create the first Owner account.

## API

All routes are under `/api` and need a sign-in token, except `/auth/*`. The user management routes (`/auth`, `/me`, `/users`, `/roles`, `/branches`, `/teams`, `/company`, `/activity`) are listed in [docs/user-management.md](docs/user-management.md#api).

| Resource | Routes |
| --- | --- |
| Properties | `GET/POST /properties`, `GET/PATCH/DELETE /properties/:id`, `POST /properties/:id/assign` |
| Customers | `GET/POST /customers`, `GET/PATCH/DELETE /customers/:id`, `POST /customers/:id/assign` |
| Leads | `/leads`, `/leads/:id/stage`, `/leads/:id/assign`, `/leads/:id/activities`, `/reports/leads` ([all routes](docs/customer-tracking.md#api)) |
| Follow-ups and visits | `/follow-ups`, `/visits` ([all routes](docs/customer-tracking.md#api)) |
| Sites and homes | `/sites`, `/buildings/:id`, `/floors/:id`, `/unit-types/:id`, `/units` ([all routes](docs/sites.md#api)) |
| Sales and payments | `/payment-plans`, `/reservations`, `/sales`, `/installments`, `/milestones`, `/payments` ([all routes](docs/sales-and-payments.md#api)) |

## Next steps

- Reminders to buyers before a payment is due and when it is late
- Email and SMS sending for invitations and resets
- Site photos and documents
- CI

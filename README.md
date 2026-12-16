# Real Sky

Real Sky is a management system for real estate businesses. Agencies use it to manage their **properties**, their **customers**, and the **equipment they sell**.

## Documentation

Technical docs are in [`docs/`](docs/README.md):

- [Architecture](docs/architecture.md)
- [Data model](docs/data-model.md)
- [Visualization (building spins, 3D, 360° tours)](docs/visualization.md)
- [API reference](docs/api-reference.md)
- [Local setup and environment variables](docs/setup.md)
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
│       ├── views/     # Properties, Customers, Equipment sales pages
│       ├── stores/    # Pinia stores
│       ├── router/    # Vue Router
│       └── api/       # Small fetch client for the backend
├── backend/           # NestJS REST API
│   └── src/
│       ├── properties/
│       ├── customers/
│       └── equipment-sales/
├── docker-compose.yml # PostgreSQL
└── .env.example
```

## Data model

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

In development the backend creates the tables from the entities (`DB_SYNCHRONIZE=true`). Turn that off and add TypeORM migrations before going to production.

## API

All routes are under `/api`.

| Resource | Routes |
| --- | --- |
| Properties | `GET/POST /properties`, `GET/PATCH/DELETE /properties/:id` |
| Customers | `GET/POST /customers`, `GET/PATCH/DELETE /customers/:id` |
| Equipment sales | `GET/POST /equipment-sales`, `GET/PATCH/DELETE /equipment-sales/:id` |

## Next steps

- Authentication and roles (agency admin, agent)
- Multi-agency support (one tenant per agency)
- Property photos and documents
- Migrations, tests and CI

# Real Estate Sky technical documentation

Real Estate Sky is a web platform for Ethiopian real estate companies to manage their sites and homes, their salespeople and customers, sales and installment payments.

These docs describe how the system is built and how it is meant to grow. The product scope (roles, features, roadmap, competitor research) lives in the separate product documentation; these docs turn that scope into a technical plan.

## Status labels

Every section is labelled so it is clear what exists today and what is still a plan.

| Label | Meaning |
| --- | --- |
| **Built** | In the starter on `main` today. |
| **Planned** | Agreed direction, not built yet. Names and shapes may change. |
| **Open** | Depends on a product question that is not answered yet. See [open questions](open-questions.md). |

## Contents

| Doc | What it covers |
| --- | --- |
| [Architecture](architecture.md) | Frontend, backend, database, how they talk, multi-tenancy, auth, file storage, background jobs, payments, messaging, i18n and calendar. |
| [Data model](data-model.md) | Entities, fields, relations and constraints, with a Mermaid ER diagram. |
| [Visualization](visualization.md) | Building spins, floor plans, 3D compound fly-over and 360° tours: research, library choices, data model, live availability, asset pipeline, mobile performance, admin tools and phases. |
| [API reference](api-reference.md) | REST endpoints grouped by module, request and response conventions, errors, pagination, webhooks. |
| [Local setup](setup.md) | Running the stack on your machine, and every environment variable. |
| [Conventions](conventions.md) | Folder structure, coding standards, migrations, testing, git workflow. |
| [Deployment](deployment.md) | Environments, containers, CI/CD, backups and monitoring. |
| [User management](user-management.md) | Companies, branches, sales teams, staff accounts, roles with scoped permissions, invitations, sign-in and sessions, record ownership and the activity log. **Built.** |
| [Sites, buildings and homes](sites.md) | Apartment buildings and compounds, floors, home types, homes, and the salespeople at each site. **Built.** |
| [Customer tracking](customer-tracking.md) | Leads and their pipeline, follow-ups, visits, customer history and the lead report. **Built.** |
| [Sales and payments](sales-and-payments.md) | Payment plans each company builds, reservations, sales, installments, and payments tracked from receipts that finance checks. **Built.** |
| [Open questions](open-questions.md) | Product decisions that change the technical design. |

## Where the code stands

The starter on `main` is a working skeleton:

- **Frontend (Built):** Vue 3, Vite, TypeScript, Vue Router, Pinia. Pages for Dashboard, Leads, Follow-ups, Visits, Customers, Sites, Properties, Sales, Payments, Payment plans and the Lead report.
- **Backend (Built):** NestJS 10, TypeORM 0.3, `pg`. CRUD modules for `properties` and `customers`, and the feature modules below, under `/api`, with `class-validator` DTOs.
- **User management (Built):** sign-up of a company, branches, sales teams, staff invitations, 7 built-in roles plus custom roles with `own`/`team`/`branch`/`company` scopes, sign-in with rotating refresh tokens, sessions, suspension and hand-over, and an activity log. Customers and properties belong to a company and an owner, and every route needs a token. See [user management](user-management.md).
- **Sites (Built):** apartment buildings and compounds with blocks, floors, home types and homes, and salespeople placed at one or more sites. See [sites](sites.md).
- **Customer tracking (Built):** leads through 8 stages, one buyer per home, follow-ups, visits, the customer's history and a lead report. See [customer tracking](customer-tracking.md).
- **Sales and payments (Built):** payment plans built by each company, reservations that run out, sales with their installments, and payments tracked from uploaded receipts once finance has checked them. See [sales and payments](sales-and-payments.md).
- **Database (Built):** PostgreSQL 16 in Docker Compose. The schema comes from TypeORM migrations in `backend/src/database/migrations`.
- **Tests (Built, partly):** unit tests for the permission, pipeline, phone number, home code, payment schedule and file type rules, and end-to-end tests for user management, sites, customer tracking, and sales and payments (`npm test`, `npm run test:e2e` in `backend/`).
- **CI (Built, partly):** GitHub Actions runs the backend build, unit tests and end-to-end tests, and the frontend type check and build, on every pull request and on `main` (`.github/workflows/ci.yml`).
- **Not built yet:** payment reminders, contracts as PDF, online payment, media, i18n, email and SMS sending, row-level security, linting and deployment from CI.

The first version's single `Property` entity is still there next to sites, and nothing links the two (see [data model](data-model.md#from-the-starter-to-the-planned-model)).

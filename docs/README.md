# Real Estate Sky technical documentation

Real Estate Sky is a web platform for Ethiopian real estate companies to manage their projects, units, customers, sales, installment payments and add-on sales (equipment or materials).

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
| [Open questions](open-questions.md) | Product decisions that change the technical design. |

## Where the code stands

The starter on `main` is a working skeleton:

- **Frontend (Built):** Vue 3, Vite, TypeScript, Vue Router, Pinia. Pages for Dashboard, Properties, Customers and Equipment sales, backed by a generic Pinia resource store.
- **Backend (Built):** NestJS 10, TypeORM 0.3, `pg`. CRUD modules for `properties`, `customers` and `equipment-sales` under `/api`, with `class-validator` DTOs.
- **User management (Built):** sign-up of a company, branches, sales teams, staff invitations, 7 built-in roles plus custom roles with `own`/`team`/`branch`/`company` scopes, sign-in with rotating refresh tokens, sessions, suspension and hand-over, and an activity log. Customers, properties and equipment sales now belong to a company and an owner, and every route needs a token. See [user management](user-management.md).
- **Database (Built):** PostgreSQL 16 in Docker Compose. The schema comes from TypeORM migrations in `backend/src/database/migrations`.
- **Tests (Built, partly):** unit tests for the permission rules and end-to-end tests for user management (`npm test`, `npm run test:e2e` in `backend/`).
- **Not built yet:** the project/building/floor/unit model, reservations, sales, installments, payments, media, i18n, email and SMS sending, row-level security and CI.

The starter's single `Property` entity is a placeholder. The planned model replaces it with Project → Building → Floor → Unit (see [data model](data-model.md#from-the-starter-to-the-planned-model)).

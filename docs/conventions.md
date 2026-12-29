# Conventions

## Repository layout

**Built today**

```
real-sky/
├── frontend/              Vue 3 SPA
│   └── src/{views,components,stores,router,api,lib}
├── backend/               NestJS API
│   ├── src/{properties,customers,common}
│   ├── src/modules/{access,auth,users,roles,org,companies,activity}   user management
│   ├── src/modules/{sites,leads}   sites and customer tracking
│   ├── src/modules/{sales,files}   sales, payments and private files
│   ├── src/database/{data-source.ts,migrations/}
│   └── test/              end-to-end tests
├── docs/                  This documentation
├── docker-compose.yml
└── .env.example
```

**Planned**

```
backend/src/
├── main.ts
├── app.module.ts
├── config/                typed config, validated at start (env schema)
├── common/                guards, decorators, interceptors, pipes, filters, base entity
├── database/
│   ├── data-source.ts     TypeORM DataSource for the CLI
│   ├── migrations/
│   └── seeds/
├── modules/
│   └── <feature>/
│       ├── <feature>.module.ts
│       ├── <feature>.controller.ts
│       ├── <feature>.service.ts
│       ├── entities/
│       ├── dto/
│       └── <feature>.service.spec.ts
└── jobs/                  BullMQ processors
frontend/src/
├── app/                   app shell, layouts, router, i18n setup
├── modules/
│   └── <feature>/{views,components,store.ts,api.ts}
├── components/            shared UI
├── composables/
├── lib/                   api client, date (Ethiopian calendar), money formatting
└── locales/{am,en}/
```

## Naming

| Thing | Convention | Example |
| --- | --- | --- |
| Database tables | plural snake_case | `payment_plans` |
| Database columns | snake_case | `company_id`, `expires_at` |
| Entities and classes | PascalCase singular | `PaymentPlan` |
| API paths | plural kebab-case | `/payment-plans` |
| API JSON fields | camelCase | `expiresAt` |
| Vue components | PascalCase files | `BuildingMap.vue` |
| Composables | `useX` | `useInventory` |
| Enums | string values in snake_case | `'site_visit'` |

## Coding standards

- TypeScript `strict` in both apps (the backend starter has `strictNullChecks` and `noImplicitAny` on; turn on full `strict` when adding ESLint).
- ESLint + Prettier, run in CI and on commit (lint-staged). Planned: `@typescript-eslint`, `eslint-plugin-vue`.
- Controllers stay thin: validate, call one service method, return. Business rules live in services.
- Every input goes through a DTO with `class-validator`. Never pass a raw body to a repository.
- Never read `company_id` from the request; take it from the tenant context.
- Money in the backend uses decimal strings or a decimal library, not JavaScript floats, for arithmetic.
- Dates are stored and sent in Gregorian/UTC; calendar conversion happens only in the frontend `lib/date` module.
- No secrets, tokens, receipts or real customer data in code, tests, fixtures or logs. Mask phone numbers and ID numbers in logs.
- User-facing text always goes through i18n keys, with both `am` and `en` added together.

## Database migrations

- Every schema change is a TypeORM migration in `backend/src/database/migrations/` (**Built**). Keep `DB_SYNCHRONIZE` off.
- Generate: `npm run migration:generate -- src/database/migrations/<Name>`; run: `npm run migration:run`; revert: `npm run migration:revert` (scripts **Built**). The CLI reads `backend/.env`.
- Review every generated migration by hand. Add RLS policies, partial unique indexes and check constraints by hand, since TypeORM doesn't generate them.
- Migrations are forward-only in production. A revert is a new migration.
- Destructive changes (drop column, rename) go in two releases: stop using it, then remove it.
- Production deploys run migrations as a separate step before the new API version starts.

## Testing (Partly built)

**Built:** Jest unit tests next to the code (`*.spec.ts`, `npm test`) and Jest + Supertest end-to-end tests against a real PostgreSQL database in `backend/test/` (`npm run test:e2e`, uses the `realsky_test` database, which it wipes). They cover the permission, pipeline, phone number, home code, payment schedule and file type rules, and the user management, sites, customer tracking, and sales and payments flows. The rest of this section is still planned.

| Layer | Tool | What |
| --- | --- | --- |
| Backend unit | Jest | services and pure logic: installment schedule generation, price rules, status transitions |
| Backend integration | Jest + Testcontainers (PostgreSQL) + Supertest | controllers end to end against a real database, including tenant isolation and RLS |
| Frontend unit | Vitest + Vue Test Utils | components, stores, `lib/date` Ethiopian calendar conversion |
| End to end | Playwright | login, reserve a unit, record a payment, view the building map, on a mobile viewport |

Must-have tests:

- A user from company A can never read or change company B's records (one test per module).
- Two parallel reservations for the same unit: one succeeds, one gets 409. (**Built**)
- Installments always add up to the sale's final price. (**Built**)
- The same receipt can't be counted as two payments. (**Built**)
- Ethiopian calendar conversion round-trips for known dates, including Pagume.

## Git workflow

- `main` is always deployable. Work on short branches named `feature/…`, `fix/…`, `docs/…`.
- Pull requests need passing CI. Keep them small, one feature or fix each.
- Commit messages in the imperative: `Add reservation expiry job`.
- Update the relevant file in `docs/` in the same pull request as the code it describes, and move the label from **Planned** to **Built**.

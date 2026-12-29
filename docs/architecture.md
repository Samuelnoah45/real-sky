# Architecture

## Overview

```mermaid
flowchart LR
  subgraph Clients
    A[Staff app<br/>Vue 3 SPA]
    B[Buyer portal<br/>Vue 3 SPA]
    C[Public listing pages]
    T[Telegram bot]
  end

  subgraph API["NestJS API (/api/v1)"]
    G[Auth guard + tenant context]
    M[Feature modules]
    W[Webhooks]
  end

  subgraph Data
    P[(PostgreSQL 16)]
    R[(Redis)]
    S[(S3-compatible storage)]
  end

  Q[BullMQ workers]

  subgraph External
    SMS[SMS gateway]
    TG[Telegram Bot API]
    META[Meta Graph API]
  end

  A & B & C --> G --> M
  T --> W
  M --> P
  M --> R
  M -- signed URLs --> S
  M -- enqueue --> R --> Q
  Q --> P
  Q --> SMS & TG
  META --> W
```

| Part | Technology | Status |
| --- | --- | --- |
| Frontend | Vue 3, Vite, TypeScript, Vue Router, Pinia | **Built** |
| UI kit | PrimeVue or Naive UI | **Planned** (not chosen) |
| i18n | vue-i18n (Amharic and English) | **Planned** |
| Backend | NestJS 10, TypeScript | **Built** |
| ORM | TypeORM 0.3 | **Built** |
| Validation | class-validator, class-transformer, global `ValidationPipe` | **Built** |
| Database | PostgreSQL 16 | **Built** (Docker Compose) |
| Auth | JWT access token + rotating refresh token | **Built** |
| Cache and queues | Redis + BullMQ | **Planned** |
| File storage | A private folder on the API's disk, for receipts | **Built** |
| Object storage | S3-compatible (AWS S3, Cloudflare R2, MinIO) | **Planned** |
| PDF generation | HTML templates rendered to PDF in a worker | **Planned** |
| Containers | Docker, Docker Compose | **Built** for the database only |

## Frontend

**Built today**

- One Vue 3 single-page app in `frontend/`, built with Vite.
- `src/router/index.ts`: routes for the dashboard, leads, follow-ups, visits, customers, sites, properties, sales, payments, payment plans, the lead report and the admin pages, each with the permission it needs.
- `src/api/client.ts`: a small `fetch` wrapper reading `VITE_API_URL`, with `get`, `post`, `patch`, `delete`.
- `src/stores/resource.ts`: `defineResourceStore<T>()` builds a Pinia store with `items`, `loading`, `error`, `fetchAll`, `create`, `update`, `remove` for any REST resource.
- `src/components/tracking`: the forms and lists shared by the lead, customer, visit and follow-up pages.
- `src/components/sales`: the forms, tables and receipt viewer of the sales pages.
- `src/lib/labels.ts` and `src/lib/format.ts`: the words shown for fixed values, and dates and money.
- `src/api/types.ts`: TypeScript types that mirror the backend entities by hand.

**Planned**

- **Three surfaces, one codebase at first:** the staff app (company admin, agents, finance), the buyer portal and public listing pages. They start as route groups in the same app (`/app/*`, `/portal/*`, `/p/:companySlug/*`) with separate layouts, and can be split later if bundle size or SEO needs it. Public pages may move to server-side rendering (for example Nuxt) if search ranking matters; that is a later decision.
- **Feature folders:** move from `views/` + `stores/` to `src/modules/<feature>/` (views, components, store, api) as features grow. See [conventions](conventions.md).
- **Auth in the client:** access token kept in memory, refresh token in an `httpOnly` cookie; the API client retries once on 401 after calling `/auth/refresh`. Route guards check role.
- **Shared types:** generate client types from the backend's OpenAPI spec instead of copying them by hand.
- **Visual inventory:** the building map and floor plans are drawn with SVG from the `/sites/:id/inventory` payload. Each unit cell is colored by status. 3D is out of the MVP (open question 4). The full plan for spins, 3D and 360° tours is in [visualization](visualization.md).
- **Mobile first:** agents and buyers mostly use phones; every screen is designed for narrow widths first. Images are lazy loaded in responsive sizes.

## Backend

**Built today**

- NestJS app in `backend/`. `main.ts` sets the global prefix `api`, CORS from `CORS_ORIGIN`, and a global `ValidationPipe` with `whitelist` and `transform`.
- `AppModule` wires `ConfigModule` (global) and `TypeOrmModule.forRootAsync` reading `POSTGRES_*` variables, with `autoLoadEntities` and `synchronize` controlled by `DB_SYNCHRONIZE`.
- Feature modules, each with entities, DTOs, services and controllers: `properties`, `customers`, `modules/sites`, `modules/leads`, `modules/sales`, `modules/files`, and the user management modules.
- `common/numeric.transformer.ts` turns PostgreSQL `NUMERIC` strings into numbers.

**Module map**

| Module | Responsibility | Phase |
| --- | --- | --- |
| `auth` | Login, refresh, logout, password reset, buyer OTP (open question 1) | **Built** |
| `companies` | Tenants, plans, settings, public slug | **Built** |
| `users` | Staff users, roles, language preference | **Built** |
| `sites` | Sites, buildings, floors, home types, homes, inventory, salespeople per site | **Built** |
| `customers` | Customer profiles, duplicate detection by phone | **Built** |
| `leads` | Leads, stages, assignment, follow-ups, visits, customer history, lead report | **Built** (routing rules planned) |
| `sales` | Payment plans, reservations, sales, installments, and payments tracked from uploaded receipts | **Built** (online payment later) |
| `files` | Private file storage and file type checks | **Built** (disk; object storage planned) |
| `documents` | File metadata, contract templates, PDF generation | 2 |
| `notifications` | SMS, email and Telegram reminders | 2 |
| `media` | Media library, processing, tours | 1 (library), 3 (tours) |
| `marketing` | Campaigns, tracked links, ad spend, Meta lead ads | 1 (links), 2 (Meta) |
| `reports` | Inventory, sales, collections (the lead report is built in `leads`, totals for sales and payments in `sales`) | 1 |
| `audit` | Activity log written by an interceptor | **Built** |
| `public` | Unauthenticated listing pages and lead form | 2 |

Each module owns its entities and exposes a service; other modules call that service rather than its repository. Cross-module side effects (for example "payment confirmed → update installment → maybe update sale status") go through NestJS events or BullMQ jobs, not direct chains of calls.

## How the parts talk

- **Browser → API:** JSON over HTTPS. Today the base path is `/api`; the planned versioned path is `/api/v1`. See [API reference](api-reference.md).
- **API → PostgreSQL:** TypeORM repositories. Work that must be all-or-nothing (reserve a home, hand a lead over, confirm a payment) runs in one transaction.
- **API → Redis:** BullMQ queues for slow or scheduled work, plus short-lived caches (inventory payloads) and rate-limit counters.
- **API → storage (receipts, Built):** receipts are small and private, so they go through the API: it checks the file, keeps it on its own disk, and hands it out only to people who may see the payment.
- **API → storage (media, Planned):** the API never streams large files. It issues pre-signed upload URLs; the browser uploads directly; the API then records the object key. Downloads use short-lived signed GET URLs.
- **Providers → API:** Meta callbacks (and payment callbacks, if online payment comes later) hit `/api/v1/webhooks/:provider`. Each webhook is verified, stored raw, and processed idempotently by a job.

## Multi-tenancy (Partly built)

**Built:** every company-owned table has `company_id`, the auth guard puts the user's company on the request, and every service filters by it and sets it on insert. Scopes inside a company (`own`, `team`, `branch`, `company`) are described in [user management](user-management.md#permissions-and-scopes). **Still planned:** the foreign key from `company_id` to `companies`, AsyncLocalStorage context, row-level security and super admin, as below.


- One database, shared schema. Every company-owned table has a non-null `company_id` (UUID) with a foreign key to `companies` and an index.
- **Request context:** after authentication, a guard puts `{ userId, companyId, role }` in request-scoped context (AsyncLocalStorage). Services read `companyId` from there, never from the request body.
- **Query scoping:** a base repository helper adds `company_id = :companyId` to every query, and `company_id` is set automatically on insert.
- **Row-level security as a backstop:** each request runs `SET LOCAL app.company_id = '<uuid>'` inside its transaction, and RLS policies on company-owned tables allow only matching rows. A bug in application code then returns nothing instead of another company's data.
- **Super admin** requests run with a separate database role that bypasses RLS, and every such request is written to the audit log.
- **Public pages** resolve the company from `:companySlug` and read only published data.
- Unique constraints include `company_id` where the value is unique per company (for example home `code` within a site, customer email).

## Authentication and authorization (Built for staff)

Staff sign-in, roles and permissions are built. The details are in [user management](user-management.md). What differs from the plan below: sign-in is email and password only for now; refresh tokens live in `user_sessions`; and instead of a fixed role list checked with `@Roles()`, each company has editable roles that map permissions to a scope, checked with `@RequirePermission()`. Buyer sign-in, super admin, discount approval limits and rate limits are still planned.

The original plan:


- **Staff:** email or phone + password. Passwords hashed with argon2id. Login returns a short-lived access JWT (about 15 minutes) and sets a refresh token in an `httpOnly`, `Secure`, `SameSite=Lax` cookie. Refresh tokens are stored hashed in `refresh_tokens`, rotated on every use, and revoked on logout or reuse.
- **Buyers:** depends on open question 1. If buyers sign in, the likely flow is phone number + one-time SMS code, since phone is the common identifier in Ethiopia.
- **Roles:** `super_admin`, `company_admin`, `sales_agent`, `finance_officer` and `buyer`. Checked with a `@Roles()` decorator and a guard.
- **Record rules:** agents see their own leads by default; managers see all. Discounts above a role's limit need approval. These live in services, not only in the UI.
- **Rate limits:** `@nestjs/throttler` on auth and public endpoints.

## File and media storage (Partly built)

**Built:** uploaded receipts, kept in a private folder behind the `FileStorage` interface and opened only through the API. See [keeping receipts private](sales-and-payments.md#keeping-receipts-private). **Still planned:** everything below.

- Object storage bucket per environment, private by default. Keys look like `companies/{companyId}/{kind}/{uuid}.{ext}`.
- **Upload flow:** `POST /media/uploads` returns a pre-signed PUT URL and a pending record; the client uploads; `POST /media/:id/complete` confirms and enqueues processing.
- **Processing job:** generate WebP sizes (thumb, medium, large), strip EXIF location, add the company watermark where the setting is on. Face and plate blurring and AI staging are later phases.
- **Delivery:** published listing media can go through a CDN; private documents (IDs, contracts) are only ever served by signed URLs that expire in minutes.
- **Expiring share links** for media packs are a later phase: a token row with an expiry, resolved by a public endpoint.

## Background jobs (Planned)

Until the worker exists, the API itself looks every 5 minutes for reservations whose time is up. Several API processes can do this at once: each reservation is locked and looked at again before it is ended.

BullMQ on Redis, run by a separate worker process built from the same backend code.

| Queue | Jobs |
| --- | --- |
| `reservations` | Take over ending reservations at `expires_at` from the API. |
| `reminders` | Daily scan for installments due soon or overdue; send SMS/Telegram/email. |
| `documents` | Render contract PDFs. |
| `media` | Resize, compress, watermark. |
| `webhooks` | Process stored provider callbacks. |
| `leads` | Reassign leads not contacted within the routing rule's time. |

Jobs are idempotent and keyed by the record they act on, so a retry never double-sends or double-charges.

## Payments (Built)

Online payment waits. Money moves outside Real Estate Sky, and the platform tracks it from the receipts buyers bring in. The whole flow, its rules and its API are in [sales and payments](sales-and-payments.md); in short:

1. The buyer pays the company directly and brings the receipt.
2. The salesperson opens the buyer's sale or reservation and uploads a photo or PDF, with the amount, payment date, bank and reference number. The payment is `pending_confirmation` and doesn't count yet.
3. Finance checks the receipt. Confirming it updates the installments, the buyer's balance and the lead in one transaction. A wrong one goes back to the salesperson with a reason.
4. Payments are never deleted. A mistake found later is undone with a linked entry and a reason.

### Online payment, later

When it is wanted, Telebirr and Chapa fit behind one interface: start a checkout, verify the provider's callback, and confirm the transaction with the provider before a `Payment` is created. Those payments need no uploaded receipt, so the rule that every payment has one becomes a rule for the other methods. Nothing in the receipt flow has to change for it.

## Messaging (Planned)

A `notifications` module with channel adapters: SMS (a local Ethiopian gateway, not chosen yet), Telegram Bot API, and email (SMTP). Templates exist in Amharic and English, picked by the customer's language. Every message sent is logged with its status. The unified inbox and Telegram bot are later phases (open question 12).

## Internationalization and calendar (Planned)

- **Languages:** Amharic (`am`) and English (`en`). The UI uses vue-i18n with one message file per language per feature. Each user and customer has a `language` field. API error messages return a stable `code` so the client can translate them.
- **User-entered content** that needs both languages (project names, unit type descriptions, listing captions) is stored as JSONB `{ "am": "...", "en": "..." }` for those specific fields only.
- **Fonts:** pick a font family that covers Ethiopic script (for example Noto Sans Ethiopic) for UI and PDFs.
- **Calendar:** all dates are stored in the database as Gregorian `date` or `timestamptz` (UTC). The client converts to the Ethiopian calendar for display when the user's setting says so, through one shared date utility used by every screen and every PDF. Due dates entered in the Ethiopian calendar are converted to Gregorian before they are sent.
- **Time zone:** display in `Africa/Addis_Ababa` by default; diaspora customers can have their own time zone.
- **Currency:** amounts in ETB stored as `numeric(14,2)` with a `currency` column where USD is possible. USD payments store the rate used on the payment date.

## Security (Planned)

- HTTPS only; HSTS at the proxy.
- Helmet headers, strict CORS allow-list from `CORS_ORIGIN`.
- DTO validation on every input (already on via `ValidationPipe` with `whitelist`).
- Audit log for price, discount, payment, reservation and status changes (**Built**).
- Signed URLs for every private file.
- Secrets only in environment variables or a secrets manager, never in the repo.
- Daily backups with a tested restore (see [deployment](deployment.md)).

## Performance targets (Planned)

- Building map for one project loads in under 2 seconds on a mobile connection. The inventory endpoint returns one compact payload per project and is cached in Redis, invalidated when a unit's status or price changes.
- List endpoints are paginated (see [API reference](api-reference.md#pagination-filtering-and-sorting)).
- Indexes on every foreign key and every `company_id`.

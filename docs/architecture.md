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
| File storage | S3-compatible (AWS S3, Cloudflare R2, MinIO) | **Planned** |
| PDF generation | HTML templates rendered to PDF in a worker | **Planned** |
| Containers | Docker, Docker Compose | **Built** for the database only |

## Frontend

**Built today**

- One Vue 3 single-page app in `frontend/`, built with Vite.
- `src/router/index.ts`: routes for the dashboard, leads, follow-ups, visits, customers, sites, properties, the lead report and the admin pages, each with the permission it needs.
- `src/api/client.ts`: a small `fetch` wrapper reading `VITE_API_URL`, with `get`, `post`, `patch`, `delete`.
- `src/stores/resource.ts`: `defineResourceStore<T>()` builds a Pinia store with `items`, `loading`, `error`, `fetchAll`, `create`, `update`, `remove` for any REST resource.
- `src/components/tracking`: the forms and lists shared by the lead, customer, visit and follow-up pages.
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
- Feature modules, each with entities, DTOs, services and controllers: `properties`, `customers`, `modules/sites`, `modules/leads`, and the user management modules.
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
| `sales` | Reservations, sales, price changes and discount approvals | 1 |
| `payments` | Payment plan templates, installments, payments tracked from uploaded receipts | 1 (online payment later) |
| `documents` | File metadata, contract templates, PDF generation | 2 |
| `notifications` | SMS, email and Telegram reminders | 2 |
| `media` | Media library, processing, tours | 1 (library), 3 (tours) |
| `marketing` | Campaigns, tracked links, ad spend, Meta lead ads | 1 (links), 2 (Meta) |
| `reports` | Inventory, sales, collections (the lead report is built in `leads`) | 1 |
| `audit` | Activity log written by an interceptor | **Built** |
| `public` | Unauthenticated listing pages and lead form | 2 |

Each module owns its entities and exposes a service; other modules call that service rather than its repository. Cross-module side effects (for example "payment confirmed → update installment → maybe update sale status") go through NestJS events or BullMQ jobs, not direct chains of calls.

## How the parts talk

- **Browser → API:** JSON over HTTPS. Today the base path is `/api`; the planned versioned path is `/api/v1`. See [API reference](api-reference.md).
- **API → PostgreSQL:** TypeORM repositories. Work that must be all-or-nothing (reserve a home, hand a lead over, confirm a payment) runs in one transaction.
- **API → Redis:** BullMQ queues for slow or scheduled work, plus short-lived caches (inventory payloads) and rate-limit counters.
- **API → storage:** the API never streams large files. It issues pre-signed upload URLs; the browser uploads directly; the API then records the object key. Downloads use short-lived signed GET URLs.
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

## File and media storage (Planned)

- Object storage bucket per environment, private by default. Keys look like `companies/{companyId}/{kind}/{uuid}.{ext}`.
- **Upload flow:** `POST /media/uploads` returns a pre-signed PUT URL and a pending record; the client uploads; `POST /media/:id/complete` confirms and enqueues processing.
- **Processing job:** generate WebP sizes (thumb, medium, large), strip EXIF location, add the company watermark where the setting is on. Face and plate blurring and AI staging are later phases.
- **Delivery:** published listing media can go through a CDN; private documents (IDs, contracts, receipts) are only ever served by signed URLs that expire in minutes.
- **Expiring share links** for media packs are a later phase: a token row with an expiry, resolved by a public endpoint.

## Background jobs (Planned)

BullMQ on Redis, run by a separate worker process built from the same backend code.

| Queue | Jobs |
| --- | --- |
| `reservations` | Expire reservations at `expires_at` and free the unit. |
| `reminders` | Daily scan for installments due soon or overdue; send SMS/Telegram/email. |
| `documents` | Render contract PDFs. |
| `media` | Resize, compress, watermark. |
| `webhooks` | Process stored provider callbacks. |
| `leads` | Reassign leads not contacted within the routing rule's time. |

Jobs are idempotent and keyed by the record they act on, so a retry never double-sends or double-charges.

## Payments (Planned)

Online payment waits. For now, money moves outside Real Estate Sky, and the platform tracks it from the receipts buyers bring in.

```mermaid
sequenceDiagram
  participant B as Buyer
  participant S as Company staff
  participant R as Real Estate Sky
  B->>B: pays at the bank, by transfer or in cash
  B->>S: brings or sends the receipt
  S->>R: uploads the receipt with amount, date, bank and reference
  R->>R: payment is "pending confirmation"
  Note over S,R: someone checks the receipt (who: open question 16)
  S->>R: confirms it
  R->>R: installment and buyer's balance are updated
```

1. The buyer pays the company directly and brings the receipt.
2. Someone at the company opens the buyer's sale, picks the installment and uploads a photo or PDF of the receipt, with the amount, payment date, bank and reference number.
3. The payment is saved as `pending_confirmation`. It shows on the schedule, and doesn't count as paid yet.
4. Once the receipt is checked, the payment becomes `confirmed`. In the same transaction the installment's `paid_amount` and status change, and the activity log records who did it.
5. The buyer's statement shows what is paid, what is waiting for a check, what is left and what is due next.

Rules:

- A payment always has at least one receipt.
- One receipt can't count twice. The same file, or the same bank and reference number, is refused.
- A payment can cover part of an installment, or more than one: the extra goes to the next one due.
- Payments are never deleted. A mistake found after confirming is reversed with a linked entry and a reason.
- Receipts are private files, opened through links that expire in minutes ([file storage](#file-and-media-storage-planned)). So file storage has to be built before this.

Not decided yet: who checks a receipt before it counts, and what happens to one that is wrong or unreadable ([open questions 16 and 17](open-questions.md)).

### Online payment, later

When it is wanted, Telebirr and Chapa fit behind one interface: start a checkout, verify the provider's callback, and confirm the transaction with the provider before a `Payment` is created. Those payments need no uploaded receipt. Nothing in the receipt flow has to change for it.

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
- Audit log for price, discount, payment, reservation and status changes.
- Signed URLs for every private file.
- Secrets only in environment variables or a secrets manager, never in the repo.
- Daily backups with a tested restore (see [deployment](deployment.md)).

## Performance targets (Planned)

- Building map for one project loads in under 2 seconds on a mobile connection. The inventory endpoint returns one compact payload per project and is cached in Redis, invalidated when a unit's status or price changes.
- List endpoints are paginated (see [API reference](api-reference.md#pagination-filtering-and-sorting)).
- Indexes on every foreign key and every `company_id`.

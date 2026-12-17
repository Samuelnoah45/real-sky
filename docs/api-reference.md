# API reference

## Status

| Part | Status |
| --- | --- |
| `/api/properties`, `/api/customers`, `/api/equipment-sales` CRUD | **Built** (token and permissions required, no pagination) |
| `/api/auth`, `/api/me`, `/api/users`, `/api/roles`, `/api/branches`, `/api/teams`, `/api/company`, `/api/activity` | **Built**. Documented in [user management](user-management.md#api). |
| Everything under `/api/v1` below | **Planned** |

When the planned API lands, the starter routes are removed (see [data model](data-model.md#from-the-starter-to-the-planned-model)).

## Built endpoints (starter)

Base URL: `http://localhost:3000/api`. JSON in and out. Every route needs `Authorization: Bearer <accessToken>` and the matching permission (for example `customers.read`); lists return only the records in the caller's scope, and new records are owned by their creator. `POST /customers/:id/assign` and `POST /properties/:id/assign` with `{ userId }` hand a record to another agent. IDs are UUIDs; a malformed ID returns 400 from `ParseUUIDPipe`. Unknown body fields are stripped by `ValidationPipe({ whitelist: true })`.

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/properties` | | `Property[]`, newest first |
| GET | `/properties/:id` | | `Property` or 404 |
| POST | `/properties` | `title`, `address`, `city`, `price` required; `type`, `status`, `bedrooms`, `bathrooms`, `area`, `description` optional | `Property` |
| PATCH | `/properties/:id` | any subset of the POST fields | `Property` |
| DELETE | `/properties/:id` | | 204 |
| GET | `/customers` | | `Customer[]` |
| GET | `/customers/:id` | | `Customer` or 404 |
| POST | `/customers` | `fullName` required; `email`, `phone`, `type`, `notes` optional | `Customer` |
| PATCH | `/customers/:id` | any subset | `Customer` |
| DELETE | `/customers/:id` | | 204 |
| GET | `/equipment-sales` | | `EquipmentSale[]` with `customer` and `property` embedded, newest sale date first |
| GET | `/equipment-sales/:id` | | `EquipmentSale` or 404 |
| POST | `/equipment-sales` | `itemName`, `unitPrice`, `saleDate` (ISO date), `customerId` required; `quantity`, `status`, `propertyId`, `notes` optional | `EquipmentSale`; 404 if the customer or property doesn't exist |
| PATCH | `/equipment-sales/:id` | any subset | `EquipmentSale` |
| DELETE | `/equipment-sales/:id` | | 204 |

## Planned API conventions

### Base path and versioning

`/api/v1`. A breaking change goes to `/api/v2`; additive changes (new fields, new endpoints) stay in v1. An OpenAPI spec is generated with `@nestjs/swagger` and served at `/api/docs` outside production.

### Authentication

`Authorization: Bearer <access token>` on every non-public route. The refresh token travels in an `httpOnly` cookie and is only read by `/auth/refresh`. The company is taken from the token, never from the URL or body (super admin routes are the exception).

### Requests and responses

- JSON, `camelCase` fields in the API (the database uses snake_case).
- Money as a decimal string with two places plus a currency: `{ "amount": "2450000.00", "currency": "ETB" }`. Strings avoid floating-point loss.
- Dates as ISO 8601: `date` as `YYYY-MM-DD` (Gregorian), timestamps in UTC with `Z`. Ethiopian calendar conversion happens in the client.
- Bilingual fields as `{ "am": "…", "en": "…" }`.
- Create returns 201 with the record. Delete returns 204.

### Pagination, filtering and sorting

List endpoints return:

```json
{ "data": [ ... ], "meta": { "page": 1, "pageSize": 25, "total": 312 } }
```

Query parameters: `page` (default 1), `pageSize` (default 25, max 100), `sort` (`field` or `-field` for descending), `q` for text search, and field filters such as `status=available&projectId=…`. Large exports use a separate async report endpoint.

### Errors

```json
{ "statusCode": 409, "code": "UNIT_NOT_AVAILABLE", "message": "Unit B-0704 is already reserved.", "details": { "unitId": "…" } }
```

`code` is stable and translated by the client into Amharic or English. Common statuses: 400 validation, 401 not signed in, 403 role not allowed, 404 not found (also for other companies' records), 409 state conflict, 422 business rule failed, 429 rate limited.

### Idempotency

`POST` endpoints that move money or inventory (`reservations`, `sales`, `payments`, `payments/*/initiate`) accept an `Idempotency-Key` header. A repeated key within 24 hours returns the first response instead of acting twice.

## Planned endpoints by module

Roles: **SA** super admin, **CA** company admin, **AG** sales agent, **FI** finance officer, **BU** buyer. "Own" means records assigned to the caller.

### Auth

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| POST | `/auth/login` | anyone | email or phone + password → access token, sets refresh cookie |
| POST | `/auth/refresh` | anyone with cookie | rotates the refresh token |
| POST | `/auth/logout` | signed in | revokes the refresh token |
| POST | `/auth/password/forgot`, `/auth/password/reset` | anyone | emailed or SMS link |
| POST | `/auth/otp/request`, `/auth/otp/verify` | buyers | **Open**: only if buyers sign in (open question 1) |
| GET | `/me` | signed in | profile, role, company, language, calendar |
| PATCH | `/me` | signed in | language, calendar, password |

### Companies and users

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| GET, POST | `/companies` | SA | onboarding |
| GET, PATCH | `/companies/:id` | SA | plan, status |
| GET, PATCH | `/company/settings` | CA | logo, defaults, discount limits, reservation days |
| GET, POST | `/users` | CA | invite staff |
| GET, PATCH, DELETE | `/users/:id` | CA | delete deactivates |

### Projects and inventory

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| GET, POST | `/projects` | CA (write), all staff (read) | |
| GET, PATCH | `/projects/:id` | CA | |
| GET, POST | `/projects/:id/buildings` | CA | |
| PATCH, DELETE | `/buildings/:id` | CA | |
| GET, POST | `/buildings/:id/floors` | CA | |
| PATCH | `/floors/:id` | CA | floor plan image, label |
| GET, POST | `/floors/:id/units` | CA | bulk create with `?bulk=true` |
| GET | `/units` | staff | filters: `projectId`, `buildingId`, `status`, `unitTypeId`, `minPrice`, `maxPrice`, `bedrooms` |
| GET, PATCH | `/units/:id` | CA (write) | price changes write a `PriceChange` row |
| POST | `/units/bulk-price` | CA | percent or amount change for a filter |
| GET, POST | `/projects/:id/unit-types` | CA | |
| PATCH | `/unit-types/:id` | CA | |
| GET | `/projects/:id/inventory` | staff, public (published only) | compact payload for the building map; see [visualization](visualization.md) |

`/projects/:id/inventory` returns one payload per project, cached and invalidated on change:

```json
{
  "projectId": "…",
  "version": 1734360000,
  "buildings": [
    { "id": "…", "name": "Block B", "floors": [
      { "id": "…", "number": 7, "units": [
        { "id": "…", "code": "B-0704", "unitTypeId": "…", "status": "reserved", "price": "3150000.00", "sizeM2": 92.5 }
      ] }
    ] }
  ],
  "unitTypes": [ { "id": "…", "name": "2 bedroom", "bedrooms": 2 } ]
}
```

### Customers and leads

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| GET, POST | `/customers` | staff | POST merges on matching `+251` phone |
| GET, PATCH | `/customers/:id` | staff | |
| GET | `/customers/:id/timeline` | staff | leads, activities, reservations, sales, payments, documents in date order |
| POST | `/customers/:id/merge` | CA | merge a duplicate into this record |
| GET, POST | `/leads` | AG (own), CA (all) | filters: `stage`, `source`, `assignedUserId`, `projectId` |
| GET, PATCH | `/leads/:id` | AG (own), CA | |
| PATCH | `/leads/:id/stage` | AG, CA | writes a `stage_change` activity |
| PATCH | `/leads/:id/assign` | CA | |
| GET, POST | `/leads/:id/activities` | AG, CA | notes, calls, follow-up reminders |
| POST | `/leads/import` | CA | CSV upload |

### Reservations and sales

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| POST | `/units/:id/reservations` | AG, CA | 409 if the unit is not available; sets `expiresAt` from company settings |
| GET | `/reservations` | staff | filter by status |
| DELETE | `/reservations/:id` | AG (own), CA | cancels and frees the unit |
| POST | `/reservations/:id/convert` | AG, CA | creates a sale |
| POST | `/sales` | AG, CA | unit, customer, plan template, discount; above the role's discount limit returns `status: "pending_approval"` |
| POST | `/sales/:id/approve-discount` | CA | |
| GET | `/sales`, `/sales/:id` | staff | |
| PATCH | `/sales/:id` | CA | status changes are audited |
| GET | `/sales/:id/schedule` | staff, BU (own) | installments with paid and remaining amounts |
| POST | `/sales/:id/contract` | AG, CA | generates a contract PDF from a template |

### Payment plans and payments

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| GET, POST | `/projects/:id/payment-plans` | CA | stage list must total 100% |
| PATCH | `/payment-plans/:id` | CA | does not change existing sales |
| POST | `/installments/:id/payments` | FI | manual payment with receipt media ID |
| POST | `/payments/:id/confirm` | FI | |
| POST | `/payments/:id/reverse` | FI, CA | creates a reversal row with a reason |
| GET | `/payments` | FI, CA | filters: `method`, `status`, date range |
| POST | `/payments/:provider/initiate` | staff, BU | **Open** on which provider first (question 5); returns `checkoutUrl` |
| POST | `/webhooks/:provider` | provider | signature checked; raw body stored; processed by a job |
| GET | `/payments/:id/receipt` | FI, BU (own) | signed URL to the receipt PDF |

### Catalog and orders (Open: question 2)

| Method | Path | Who |
| --- | --- | --- |
| GET, POST | `/products` | CA |
| GET, PATCH, DELETE | `/products/:id` | CA |
| GET, POST | `/orders` | AG, CA |
| GET, PATCH | `/orders/:id` | AG, CA |
| POST | `/orders/:id/payments` | FI |

### Media and documents

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| POST | `/media/uploads` | staff | returns a pre-signed PUT URL and a pending `MediaAsset` |
| POST | `/media/:id/complete` | staff | starts processing |
| GET | `/media` | staff | filter by `ownerType`, `ownerId`, `kind` |
| PATCH, DELETE | `/media/:id` | CA | publish, tags, order |
| POST | `/documents` | staff | same upload flow, private bucket |
| GET | `/documents/:id/url` | staff, BU (own) | short-lived signed URL |

### Reports

| Method | Path | Who |
| --- | --- | --- |
| GET | `/reports/inventory?projectId=` | CA |
| GET | `/reports/sales?from=&to=&groupBy=agent\|project\|month` | CA |
| GET | `/reports/collections?from=&to=` | CA, FI |
| GET | `/reports/leads?from=&to=&groupBy=source\|agent\|stage` | CA |

### Public (no auth)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/public/:companySlug` | company profile and published projects |
| GET | `/public/:companySlug/projects/:projectSlug` | project, unit types, media, inventory (published units only, no customer data) |
| POST | `/public/:companySlug/leads` | lead form; rate limited; captcha **Planned**; tracking link `?ref=` stored as source |

**Open:** a cross-company marketplace (`/public/search`) depends on open question 6.

### Buyer portal (Open: question 1)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/portal/sales` | the buyer's own sales |
| GET | `/portal/sales/:id/schedule` | installments |
| GET | `/portal/documents` | own contracts and receipts |
| GET | `/portal/projects/:id/progress` | construction progress feed |

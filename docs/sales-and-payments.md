# Sales and payments

**Built.** From a reserved home to a fully paid one: reservations, signed sales, payment plans each company builds itself, and payments tracked from the receipts buyers bring in.

Code: `backend/src/modules/{sales,files}` and `frontend/src/{views/sales,components/sales}`. The lead behind every sale is in [customer tracking](customer-tracking.md), the homes are in [sites](sites.md).

## Contents

- [Concepts](#concepts)
- [How a deal moves](#how-a-deal-moves)
- [Payment plans](#payment-plans)
- [Reservations](#reservations)
- [Sales](#sales)
- [Installments and how money is spread](#installments-and-how-money-is-spread)
- [Receipts](#receipts)
- [Keeping receipts private](#keeping-receipts-private)
- [Permissions](#permissions)
- [Data model](#data-model)
- [API](#api)
- [Error codes](#error-codes)
- [Screens](#screens)
- [Running the tests](#running-the-tests)
- [Defaults chosen and what is not built](#defaults-chosen-and-what-is-not-built)

## Concepts

| Thing | What it is |
| --- | --- |
| **Payment plan** | A list of stages with a percentage and a time to pay each one. Every company builds its own. |
| **Reservation** | A home held for one buyer for a while. |
| **Sale** | A signed contract for one home, with its price and schedule. |
| **Installment** | One amount the buyer owes, with a due date or the building stage it waits for. |
| **Payment** | Money the buyer paid, with the receipt that proves it. It counts once finance has checked the receipt. |
| **Receipt** | The photo or PDF of what the bank or the cashier gave the buyer. |

Every reservation and sale belongs to a lead. Online payment waits; money moves outside Real Estate Sky.

## How a deal moves

```mermaid
stateDiagram-v2
  [*] --> reserved: lead moved to Reserved
  reserved --> contract_signed: sale recorded
  site_visit --> contract_signed: sale recorded without reserving first
  contract_signed --> paying: first payment confirmed
  paying --> handed_over: home handed over
  contract_signed --> handed_over: home handed over
  reserved --> [*]: time ran out or cancelled
```

- Moving a lead to `reserved` makes the reservation. Moving it back, or marking it lost, ends it.
- `contract_signed` can't be set by hand any more: it needs a sale (`SALE_REQUIRED`). From there the sale moves the lead, and the stage can't be changed on the lead (`LEAD_HAS_SALE`).
- When a reservation runs out or a sale is cancelled, the home is free again. The lead goes back to `site_visit` if the customer has visited, otherwise to `contacted`, or to `lost` when a reason is given.

## Payment plans

A plan is offered at every site or at one site. Its stages add up to exactly 100% (`PLAN_NOT_100`), and each one falls due in one of four ways:

| Trigger | Due | Example |
| --- | --- | --- |
| `on_signing` | The day the contract is signed | 20% down payment |
| `after_signing` | Some days or months after signing | 5% every month for a year |
| `on_date` | A fixed date, the same for every buyer | 10% on June 30 |
| `milestone` | When the building reaches a stage | 15% when the roof is finished |

- The editor can split what is left of 100% into equal monthly payments, and shows what a buyer would pay at an example price.
- A sale copies the stages, so changing, switching off or deleting a plan never changes a signed sale.
- A plan that is switched off can't be picked for a new sale.

**Building stages.** Installments that wait for a building stage have no due date. When the building gets there, someone with `payment_plans.manage` marks the stage as reached and picks the day buyers have to pay by. Every buyer in that building who was waiting for it gets that date.

## Reservations

Each company sets its own time and fee under **Payment plans → Reservation terms** (`reservationDays` and `reservationFee` in the company settings):

- **Time:** 7 days for a new company, ending at midnight in Addis Ababa. 0 holds a home until someone ends the reservation.
- **Fee:** 0 for a new company, so no fee. The fee is what the company asks for. It is shown and tracked, and a home can be reserved before it is paid.
- Changing the terms applies to new reservations only.
- Someone with `sales.update` can give one reservation another time or fee.
- The home's price is kept with the reservation. If the list price changes meanwhile, the buyer keeps the old one.
- The API looks every 5 minutes for reservations whose time is up and frees their homes. A reservation with money on it, confirmed or still being checked, isn't ended: it shows as "time is up" and a person decides.
- A reservation can't be cancelled while a receipt on it waits for finance (`RECEIPTS_WAITING`).

Money paid while the home is reserved, the fee included, counts towards the price once the sale is recorded.

## Sales

Recording a sale needs a home, a payment plan and the day the contract was signed. The schedule is worked out from the plan.

- **List price and company plan:** any salesperson can record the sale of a lead they work.
- **Another price, or a schedule made for one buyer:** needs `sales.change_terms`, held by the Owner, Company admin and Branch manager (`TERMS_NEED_MANAGER`). The difference with the list price is kept and shown.
- **Changing the schedule later** needs the same permission and a reason. The installments must add up to the price, and money already paid is spread over the new ones.
- **Handing over** records the day. It doesn't need the price to be fully paid, and it can be taken back.
- **Cancelling** needs `sales.cancel` and a reason. The home is free again and the payments stay on record. Giving money back happens outside Real Estate Sky. A home that was handed over can't be cancelled before that is taken back.

| Sale status | Meaning |
| --- | --- |
| `contract_signed` | Nothing confirmed yet |
| `paying` | Some money confirmed |
| `completed` | The whole price confirmed |
| `cancelled` | Ended; the home is free |

`soldById` is the salesperson who made the sale. It stays the same when the buyer is handed to someone else.

## Installments and how money is spread

Confirmed money goes to the installment that is due first, and what is left over goes to the next one. Installments that wait for a building stage come last. The buyer doesn't choose which installment a payment is for, so the schedule always follows from the total paid.

| Status | Meaning |
| --- | --- |
| `paid` | Covered in full |
| `overdue` | Past its due date and not covered |
| `partially_paid` | Partly covered, not late |
| `due` | Due today |
| `upcoming` | Due later |
| `waiting` | Waits for a building stage |

Statuses are worked out when they are read, with the date in Addis Ababa. Amounts are counted in santim, and the last stage takes the rounding, so installments always add up to the price.

## Receipts

```mermaid
sequenceDiagram
  participant B as Buyer
  participant S as Salesperson
  participant R as Real Estate Sky
  participant F as Finance
  B->>B: pays at the bank, by transfer or in cash
  B->>S: brings the receipt
  S->>R: uploads it with amount, date, bank and reference
  R->>F: waits under "To check"
  alt The receipt is right
    F->>R: confirms it
    R->>R: installments and balance change
  else Something is wrong
    F->>R: sends it back with a reason
    R->>S: shows under "Sent back"
    S->>R: corrects it or adds a new photo
    R->>F: waits under "To check" again
  end
```

| Payment status | Counts | Meaning |
| --- | --- | --- |
| `pending_confirmation` | No | Finance hasn't checked the receipt yet |
| `confirmed` | Yes | Finance checked it |
| `rejected` | No | Sent back to the salesperson with a reason |
| `reversed` | No | Confirmed by mistake and undone |

Rules:

- A payment always comes with a receipt: JPG, PNG, WebP or PDF, up to 10 MB. The type is read from the file itself, not from its name.
- A transfer, mobile money payment or cheque needs the bank or service and the reference number. Cash doesn't.
- **A receipt counts once.** The same file, or the same bank and reference number, is refused in the whole company (`RECEIPT_ALREADY_USED`). A payment that was sent back or undone lets go of its receipt, so it can be recorded where it belongs. When the same number is used at another bank, finance sees a warning.
- A payment can't be more than what is left to pay, counting receipts still being checked (`MORE_THAN_LEFT`).
- Payments are never deleted. Undoing a confirmed one adds a second row with the opposite amount and a reason.
- When a payment is corrected with a new photo, the old photo stays on record.

Everything is written to the customer's history and the [activity log](user-management.md#activity-log) with who did it.

## Keeping receipts private

- Files are kept in a folder on the API's disk (`FILE_STORAGE_DIR`), one folder per company, with random names. No web server hands them out, and there are no links to share.
- The only way to open one is `GET /payments/:id/receipts/:receiptId`, with a sign-in token and `payments.read` over that payment. Another company, or a salesperson who doesn't work that buyer, gets 404.
- Responses are marked `no-store` and `nosniff`, and can't run as a page.
- `storage/` is in `.gitignore`. Never put a real receipt in the repo, a test or a bug report. The tests make up their own images.
- The database backup doesn't include the files. Back up the folder too: see [deployment](deployment.md#backups-and-recovery).

`FileStorage` in `modules/files` has three methods (`save`, `read`, `remove`). An S3 version can replace the disk one without changing anything else.

## Permissions

| Permission | Owner, Company admin | Branch manager | Sales manager | Sales agent | Finance officer | Front desk |
| --- | --- | --- | --- | --- | --- | --- |
| `sales.read` | Company | Branch | Team | Own | Company | — |
| `sales.create` | Yes | Yes | Yes | Yes | — | — |
| `sales.update` | Company | Branch | Team | — | — | — |
| `sales.change_terms` | Company | Branch | — | — | — | — |
| `sales.cancel` | Company | Branch | — | — | — | — |
| `payment_plans.manage` | Yes | — | — | — | Yes | — |
| `payments.read` | Company | Branch | Team | Own | Company | — |
| `payments.record` | Company | Branch | Team | Own | Company | — |
| `payments.confirm` | Yes | — | — | — | Yes | — |

- Reserving a home and recording a sale also need `leads.update` over the lead.
- Reservation terms are company settings, so they need `company.manage`.
- A company can change all of this in its roles, for example to let branch managers check receipts.
- Finance can upload a receipt and confirm it as well. A company that wants two people for that can take `payments.record` away from the role.

## Data model

```mermaid
erDiagram
  sites |o--o{ payment_plans : "offered at"
  leads ||--o{ reservations : makes
  units ||--o{ reservations : "held by"
  leads ||--o{ sales : "signed as"
  units ||--o{ sales : "sold in"
  reservations |o--o| sales : "became"
  payment_plans |o--o{ sales : "used by"
  sales ||--|{ installments : "scheduled as"
  sales |o--o{ payments : "paid by"
  reservations |o--o{ payments : "paid by"
  payments ||--|{ payment_receipts : "proved by"
```

`reservations`, `sales` and `payments` also have `company_id`, `owner_user_id`, `team_id` and `branch_id`, like every owned record.

| Table | Key columns |
| --- | --- |
| `payment_plans` | `company_id`, `site_id`?, `name` (unique per company), `description`, `stages` jsonb: list of `{ label, percent, trigger, after?, unit?, date?, milestone? }`, `is_active` |
| `reservations` | `lead_id`, `customer_id`, `unit_id`, `status` (`active`, `converted`, `expired`, `cancelled`), `price`, `fee_amount`, `expires_at`?, `notes`, `closed_at`, `closed_reason`, `created_by_id` |
| `sales` | `lead_id`, `customer_id`, `site_id`, `unit_id`, `reservation_id`?, `sold_by_id`, `contract_number`, `signed_on`, `list_price`, `final_price`, `paid_amount`, `currency`, `payment_plan_id`?, `plan_name`, `status`, `handed_over_on`, `notes`, `cancelled_at`, `cancelled_reason`, `created_by_id` |
| `installments` | `company_id`, `sale_id`, `sequence`, `label`, `due_on`?, `milestone`?, `amount`, `paid_amount` |
| `payments` | `lead_id`, `customer_id`, `sale_id`?, `reservation_id`?, `amount`, `currency`, `method` (`bank_transfer`, `cash`, `mobile_money`, `cheque`), `bank`, `reference`, `paid_on`, `status`, `note`, `rejected_reason`, `reverses_payment_id`?, `uploaded_by_id`, `checked_by_id`, `checked_at` |
| `payment_receipts` | `company_id`, `payment_id`, `storage_key`, `file_name`, `mime_type`, `size_bytes`, `sha256`, `uploaded_by_id`, `uploaded_at` |

Enforced in PostgreSQL:

- One active reservation per home and per lead; one live sale per home and per lead (partial unique indexes).
- The same bank and reference once among waiting and confirmed payments (`UQ_payments_reference`); a payment is undone at most once.
- An installment's paid amount stays between 0 and its amount. A payment is positive, or negative when it undoes another. A rejected payment has a reason.

Changes to one deal wait for each other: the lead's row is locked first, then the sale or reservation, then the payment. `refreshBalance()` in `balance.ts` is the only place that writes paid amounts and the sale's status.

## API

Lists are paged (`{ data, meta }`) and only return records in the caller's reach.

| Method | Path | Permission | Notes |
| --- | --- | --- | --- |
| GET | `/payment-plans` | `sales.read` | With how many sales use each plan |
| POST | `/payment-plans` | `payment_plans.manage` | `name`, `stages`, `description?`, `siteId?`, `isActive?` |
| PATCH, DELETE | `/payment-plans/:id` | `payment_plans.manage` | |
| POST | `/payment-plans/preview` | `sales.read` | `stages`, `price`, `signedOn` → the schedule, nothing saved |
| GET | `/reservations`, `/reservations/:id` | `sales.read` | Filters: `status`, `siteId`, `ownerUserId`, `customerId`, `leadId`, `q` |
| POST | `/reservations` | `leads.update`, `sales.read` | `leadId`, `unitId`, `notes?`; `expiresAt?` and `feeAmount?` need `sales.update` |
| PATCH | `/reservations/:id` | `sales.update` | `expiresAt` (null for no limit), `feeAmount`, `notes` |
| POST | `/reservations/:id/cancel` | `leads.update`, `sales.read` | `reason`, `lostReason?` |
| GET | `/sales`, `/sales/:id` | `sales.read` | `view`: `running`, `overdue`, `completed`, `cancelled`, `all`. One sale comes with its installments. |
| GET | `/sales/summary` | `sales.read` | Sold, received, waiting for finance, left, overdue and due in 30 days |
| POST | `/sales` | `sales.create`, `leads.update` | `leadId`, `unitId?`, `paymentPlanId` or `stages`, `finalPrice?`, `signedOn?`, `contractNumber?`, `notes?` |
| PATCH | `/sales/:id` | `sales.update` | `contractNumber`, `notes` |
| PATCH | `/sales/:id/schedule` | `sales.change_terms` | `installments`, `reason` |
| POST | `/sales/:id/hand-over` | `sales.update` | `handedOverOn` (null takes it back) |
| POST | `/sales/:id/cancel` | `sales.cancel` | `reason`, `lostReason?` |
| GET | `/installments` | `sales.read` | Unpaid ones. `view`: `overdue`, `soon` (30 days), `waiting`, `unpaid` |
| GET | `/milestones` | `payment_plans.manage` | Building stages buyers wait for, by building |
| POST | `/milestones/reached` | `payment_plans.manage` | `siteId`, `buildingId?`, `milestone`, `dueOn` |
| GET | `/payments`, `/payments/:id` | `payments.read` | Filters: `status`, `method`, `saleId`, `reservationId`, `customerId`, `siteId`, `from`, `to`, `q` |
| GET | `/payments/summary` | `payments.read` | Waiting, sent back and received |
| POST | `/payments` | `payments.record`, `payments.read` | Form with the file in `receipt`, and `saleId` or `reservationId`, `amount`, `method`, `paidOn`, `bank?`, `reference?`, `note?` |
| POST | `/payments/:id/resubmit` | `payments.record`, `payments.read` | Same form; only what changed |
| POST | `/payments/:id/confirm` | `payments.confirm`, `payments.read` | |
| POST | `/payments/:id/reject`, `/payments/:id/reverse` | `payments.confirm`, `payments.read` | `reason` |
| GET | `/payments/:id/receipts/:receiptId` | `payments.read` | The file itself |

## Error codes

| Code | When |
| --- | --- |
| `PLAN_NOT_100`, `STAGE_INCOMPLETE`, `INSTALLMENT_TOO_SMALL` | The stages don't make a usable schedule |
| `PLAN_NAME_TAKEN`, `PLAN_INACTIVE`, `PLAN_OTHER_SITE`, `PLAN_REQUIRED` | The plan can't be saved or picked |
| `HOME_REQUIRED`, `PRICE_REQUIRED`, `HOME_NOT_AVAILABLE` | The home can't be sold as it is |
| `TERMS_NEED_MANAGER` | Another price or schedule needs `sales.change_terms` |
| `SALE_REQUIRED`, `LEAD_HAS_SALE`, `LEAD_LOST`, `LEAD_HAS_MONEY` | The lead's stage and its sale don't fit |
| `RESERVATION_ENDED`, `SALE_CANCELLED`, `ALREADY_HANDED_OVER` | The deal is past that step |
| `RECEIPTS_WAITING` | Finance has to check a receipt first |
| `SCHEDULE_NOT_PRICE` | New installments don't add up to the price |
| `RECEIPT_REQUIRED`, `FILE_TYPE`, `FILE_TOO_LARGE`, `REFERENCE_REQUIRED`, `IN_FUTURE` | The upload is incomplete |
| `RECEIPT_ALREADY_USED`, `MORE_THAN_LEFT` | The payment can't count |
| `ALREADY_CHECKED`, `NOT_SENT_BACK`, `IS_REVERSAL` | Someone was faster, or the payment is in another state |
| `NOTHING_WAITING` | No buyer waits for that building stage |

## Screens

| Path | What it does |
| --- | --- |
| `/sales` | Totals, then sales being paid, overdue, reserved homes, fully paid and cancelled |
| `/sales/:id` | One buyer's account: what is paid, waiting and left, the schedule, receipts, and the actions the person may take |
| `/payments` | Receipts to check, sent back and confirmed, and installments overdue or due in 30 days |
| `/payment-plans` | The company's plans with an editor, building stages buyers wait for, and reservation terms |
| `/leads/:id` | The reservation or sale of that lead, with receipts |
| `/customers/:id` | The customer's sales |
| `/` | Receipts waiting for finance, or sent back to the salesperson |

## Running the tests

```bash
cd backend
npm test                   # schedules, rounding, spreading money, file types
npm run test:e2e           # needs the realsky_test database, which it wipes
npm run test:e2e -- sales  # sales and payments only
```

`test/sales.e2e-spec.ts` runs against a real PostgreSQL database. It covers plans, reservations and their time running out, sales, schedules, receipts sent back and corrected, a receipt used twice, who can open a receipt, undoing, building stages, handing over, cancelling and handing work to someone else. One test sells the same home to two buyers at the same moment.

To run test files side by side, give each its own database with `POSTGRES_TEST_DB`.

## Defaults chosen and what is not built

Samuel decided that companies build their own plans, that payments are tracked from uploaded receipts, and that finance checks them. These were picked to get it working and are easy to change:

- Each company sets its own reservation time and fee, starting at 7 days and no fee.
- The fee counts towards the price.
- A wrong receipt goes back to the salesperson with a reason.
- A reservation with money on it never ends by itself.
- Money goes to the installment that is due first.
- Only the Owner, Company admin and Finance officer check receipts.
- Only the Owner, Company admin and Branch manager give another price or schedule.

Not built yet:

- Reminders to buyers by SMS or Telegram before a payment is due or when it is late.
- Penalties for paying late.
- Tracking money given back when a sale is cancelled.
- Contracts and statements as PDF.
- Prices and payments in US dollars.
- Online payment, commissions and a collections report.

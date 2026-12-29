# Customer tracking

**Built.** How a salesperson brings a customer in and follows them until they buy: a lead pipeline, follow-ups and visit history, with managers seeing their team's.

Code: `backend/src/modules/leads` and `frontend/src/{views/leads,components/tracking}`. The places people buy are in [sites](sites.md).

## Contents

- [Concepts](#concepts)
- [The pipeline](#the-pipeline)
- [One buyer per home](#one-buyer-per-home)
- [Who brought the customer in](#who-brought-the-customer-in)
- [Follow-ups](#follow-ups)
- [Visits](#visits)
- [Leads that need attention](#leads-that-need-attention)
- [Phone numbers and duplicates](#phone-numbers-and-duplicates)
- [Handing work over](#handing-work-over)
- [Permissions](#permissions)
- [Data model](#data-model)
- [API](#api)
- [Screens](#screens)
- [Running the tests](#running-the-tests)
- [Defaults chosen and what is not built](#defaults-chosen-and-what-is-not-built)

## Concepts

| Thing | What it is |
| --- | --- |
| **Customer** | A person, once per company, known by their phone number. |
| **Lead** | One thing that customer wants to buy, moving through the pipeline. It can point to a site, a building or one home. A customer can have several leads. |
| **Salesperson** | The lead's owner: the person working it now. |
| **Brought in by** | The salesperson who found the customer. It stays the same when the lead changes hands. |
| **History** | Every call, message, meeting, note, stage change, hand-over, follow-up, visit, reservation, sale and payment, in order. Entries are never edited. |
| **Follow-up** | Something a person has to do for a customer by a given time. |
| **Visit** | A meeting at a site, at the office, at the customer's place or by video, with what the customer thought of it. |

## The pipeline

```mermaid
stateDiagram-v2
  [*] --> new: came through the company
  [*] --> contacted: found by a salesperson
  new --> contacted: first call or message that reaches them
  contacted --> site_visit: site visit booked or done
  site_visit --> reserved: a home is picked
  reserved --> contract_signed: sale recorded
  contract_signed --> paying: first payment confirmed
  paying --> handed_over: home handed over
  handed_over --> [*]
```

A lead can also move to `lost` from any stage up to `reserved`, and back. Once it has a sale, cancelling the sale does that.

- Real Estate Sky moves a lead forward by itself in two cases: an answered call, message or meeting takes `new` to `contacted`, and booking or recording a site visit takes `new` or `contacted` to `site_visit`. A missed call doesn't count as contact.
- From `reserved` on, a lead needs a home (`HOME_REQUIRED`).
- `lost` needs a reason: price, financing, location, bought elsewhere, not ready, unreachable, duplicate or other. It also cancels the lead's open follow-ups and booked visits.
- Moving backwards and reopening are allowed, because deals slip and people correct mistakes. Every move is kept in the history with who did it.
- A signed contract counts as won in reports.

Moving a lead to `reserved` makes a [reservation](sales-and-payments.md#reservations) on the company's own terms. From `contract_signed` on, the [sale](sales-and-payments.md#how-a-deal-moves) moves the lead, and the stage can't be set by hand (`SALE_REQUIRED`, `LEAD_HAS_SALE`).

## One buyer per home

From `reserved` on, the lead holds its home:

| Lead stage | Home status |
| --- | --- |
| `reserved` | `reserved` |
| `contract_signed`, `paying`, `handed_over` | `sold` |
| moved back before `reserved`, or `lost` | `available` |

The home's row is locked while this happens, and a partial unique index (`UQ_leads_home_holder`) lets only one lead hold a home. When two salespeople reserve the same home at once, one gets 409 `HOME_NOT_AVAILABLE`.

## Who brought the customer in

`broughtInById` is the salesperson credited with the customer. It is set to the lead's owner when the source is `field` (found by a salesperson) or `referral`. For customers who came through the company (phone, walk-in, Telegram, Facebook, TikTok, website, billboard, expo) it stays empty. Only people who can assign leads can change it.

Handing a lead to someone else changes the owner, never the credit. The report counts both.

## Follow-ups

- Types: call, message, meeting, send info, paperwork, other. Each has an owner, a due time and an optional "important" mark.
- Finishing one asks what came of it and can plan the next one in the same step, so a lead always has a next step.
- The result goes into the customer's history.
- Reminders show inside Real Estate Sky (the dashboard and the Follow-ups page). SMS, Telegram and email reminders wait for a sender.

## Visits

- A visit is `scheduled`, then `completed`, `no_show` or `cancelled`.
- Completing one records how many people came, their interest from 1 to 5, and what they said. It can plan the next follow-up too.
- A visit that already happened can be recorded directly (`happened: true`).
- Booking two visits for the same salesperson at the same time gives 409 `VISIT_CLASH`. Sending `allowClash: true` books it anyway. A lock makes this hold when two people book at the same moment.
- Moving a visit counts how often it was rescheduled.
- Visits whose time has passed without a result are listed under "Needs a result".

## Leads that need attention

The pipeline marks open leads up to `reserved` that need work:

| Mark | Meaning |
| --- | --- |
| `overdue` | A follow-up is past its time (any open stage) |
| `no_next_step` | No follow-up or visit is planned |
| `uncontacted` | No one has reached the customer yet |
| `quiet` | Nothing happened for `staleLeadDays` days (company setting, 7 by default) |

## Phone numbers and duplicates

Phone numbers are stored as `+251911234567`, whichever way they are typed (`0911 23 45 67`, `251911234567`). Numbers from other countries need their `+` and country code.

| Situation | What happens |
| --- | --- |
| New lead with a phone number the person can already see | Uses the existing customer |
| The customer belongs to a colleague | 409 `CUSTOMER_WITH_SOMEONE_ELSE`, without showing who the customer is |
| The customer already has an open lead for that site (or that home) | 409 `LEAD_ALREADY_OPEN` with the lead's id. Two different homes at one site are two leads. |
| Deleting a customer with leads, visits or follow-ups | 409 `CUSTOMER_HAS_HISTORY` |

## Handing work over

- **Assigning a lead** moves its open follow-ups, booked visits, reservation, and running sale with its payments, and the customer too unless the previous owner has another open lead with them.
- **Assigning a customer** moves their open leads and plans.
- **Transferring or deactivating a person** moves their customers, open leads, plans, reservations and running sales to someone else. `soldById` on a sale never changes.
- What already happened stays with the person who did it.

## Permissions

| Permission | Owner, Company admin | Branch manager | Sales manager | Sales agent | Finance officer | Front desk |
| --- | --- | --- | --- | --- | --- | --- |
| `leads.read` | Company | Branch | Team | Own | Company | Own |
| `leads.create` | Yes | Yes | Yes | Yes | — | Yes |
| `leads.update` | Company | Branch | Team | Own | — | Own |
| `leads.assign` | Company | Branch | Branch | — | — | Branch |
| `leads.delete` | Company | Branch | — | — | — | — |
| `follow_ups.read` | Company | Branch | Team | Own | Own | — |
| `follow_ups.manage` | Company | Branch | Team | Own | Own | — |
| `visits.read` | Company | Branch | Branch | Own | — | Branch |
| `visits.manage` | Company | Branch | Team | Own | — | — |

The front desk adds walk-ins and hands them to a salesperson in the branch. After that they can no longer open the lead, but they see the branch's visits so they know who to expect.

## Data model

```mermaid
erDiagram
  customers ||--o{ leads : has
  sites |o--o{ leads : "interested in"
  units |o--o{ leads : "home"
  users ||--o{ leads : works
  users |o--o{ leads : "brought in"
  leads |o--o{ follow_ups : plans
  leads |o--o{ visits : books
  leads |o--o{ customer_activities : logs
  customers ||--o{ follow_ups : for
  customers ||--o{ visits : with
  customers ||--o{ customer_activities : "history of"
```

`leads`, `follow_ups` and `visits` also have `company_id`, `owner_user_id`, `team_id` and `branch_id`, like every owned record.

| Table | Key columns |
| --- | --- |
| `leads` | `customer_id`, `site_id`?, `building_id`?, `unit_id`?, `stage`, `source`, `priority` (`hot`, `warm`, `cold`), `budget`, `bedrooms`, `preferred_area`, `requirements`, `referred_by`, `brought_in_by_id`?, `expected_close_on`, `lost_reason`, `stage_changed_at`, `first_contacted_at`, `last_contacted_at`, `last_activity_at`, `won_at`, `closed_at` |
| `customer_activities` | `customer_id`, `lead_id`?, `user_id`, `type`, `direction` (`outbound`, `inbound`), `outcome` (`reached`, `no_answer`, `call_back`, `wrong_number`), `body`, `meta` jsonb, `occurred_at` |
| `follow_ups` | `customer_id`, `lead_id`?, `type`, `title`, `notes`, `due_at`, `important`, `status` (`open`, `done`, `cancelled`), `result`, `closed_at`, `closed_by_id`, `created_by_id` |
| `visits` | `customer_id`, `lead_id`?, `site_id`?, `building_id`?, `unit_id`?, `kind` (`site`, `office`, `customer`, `virtual`), `status`, `scheduled_at`, `duration_minutes`, `meeting_point`, `notes`, `party_size`, `interest` 1 to 5, `feedback`, `rescheduled_count`, `closed_at`, `created_by_id` |

## API

Lists are paged (`{ data, meta }`) and only return records in the caller's reach.

| Method | Path | Permission | Notes |
| --- | --- | --- | --- |
| GET | `/leads` | `leads.read` | Filters: `stage` (comma list), `state` (`open`, `closed`, `all`), `attention`, `source`, `priority`, `ownerUserId`, `broughtInById`, `teamId`, `branchId`, `siteId`, `customerId`, `q`, `sort` |
| GET | `/leads/board` | `leads.read` | Open leads by stage, with counts and total value |
| GET | `/leads/summary` | `leads.read` | Counts per stage and per attention mark |
| GET | `/leads/:id` | `leads.read` | With its follow-ups and visits |
| POST | `/leads` | `leads.create` | `customerId`, or `customer` with `fullName` and `phone`; place, needs, `ownerUserId` (needs `leads.assign`), `nextFollowUp` |
| PATCH | `/leads/:id` | `leads.update` | |
| PATCH | `/leads/:id/stage` | `leads.update` | `stage` up to `reserved`, or `lost`; `unitId?`, `lostReason?`, `note?` |
| POST | `/leads/:id/assign` | `leads.assign` | `userId` |
| DELETE | `/leads/:id` | `leads.delete` | Not while it holds a home (`LEAD_HOLDS_HOME`) or has a sale or payments (`LEAD_HAS_MONEY`) |
| GET, POST | `/leads/:id/activities` | `leads.read`, `leads.update` | Log a note, call, SMS, Telegram, WhatsApp, email or meeting, with `nextFollowUp?` |
| GET | `/reports/leads` | `leads.read` | `from`, `to`, `siteId`, `branchId`, `teamId`: funnel, salespeople, sites, sources, lost reasons, time to first contact |
| GET | `/customers/:id/overview`, `/customers/:id/timeline` | `customers.read` | Leads, plans, visits and the full history |
| GET | `/follow-ups`, `/follow-ups/summary`, `/follow-ups/:id` | `follow_ups.read` | `view`: `overdue`, `today`, `upcoming`, `open`, `done`, `all` |
| POST, PATCH | `/follow-ups`, `/follow-ups/:id` | `follow_ups.manage` | |
| POST | `/follow-ups/:id/complete`, `/follow-ups/:id/cancel` | `follow_ups.manage` | `result?`, `outcome?`, `nextFollowUp?`; `reason?` |
| GET | `/visits`, `/visits/summary`, `/visits/:id` | `visits.read` | `view`: `today`, `upcoming`, `unreported`, `past`, `all` |
| POST, PATCH | `/visits`, `/visits/:id` | `visits.manage` | |
| POST | `/visits/:id/complete`, `/visits/:id/no-show`, `/visits/:id/cancel` | `visits.manage` | `interest?`, `feedback?`, `partySize?`, `nextFollowUp?`; `reason?` |

## Screens

| Path | What it does |
| --- | --- |
| `/leads` | Pipeline board (drag a card, or use "Move") and list, with filters and attention marks |
| `/leads/:id` | One lead: stage, needs, home, next steps, visits, history, log a call or note, hand over |
| `/follow-ups` | Overdue, today, later and done |
| `/visits` | Today, coming up, needs a result and history |
| `/customers/:id` | One customer: leads, plans, visits and the whole history |
| `/reports/leads` | How far leads get, results by salesperson, site and source, and why leads are lost |
| `/` | The dashboard shows what needs attention, today's follow-ups and today's visits |

## Running the tests

```bash
cd backend
npm test                      # pipeline rules, phone numbers, home codes, permissions
npm run test:e2e              # needs the realsky_test database, which it wipes
npm run test:e2e -- customer  # customer tracking and sites only
```

`test/customer-tracking.e2e-spec.ts` runs against a real PostgreSQL database. It covers adding buildings, compounds and homes, people at several sites, the pipeline, follow-ups, visits, hand-overs, the report, and that a second company sees none of it. Two tests send requests at the same moment: two salespeople reserving one home, and two visits booked for one salesperson.

## Defaults chosen and what is not built

Easy to change:

- The 8 stages, in this order, for every company.
- A lead is quiet after 7 days (`PATCH /company` with `settings.staleLeadDays`).
- A signed contract counts as won.
- Only the Owner and Company admin add sites and homes. A company can give `sites.manage` to other roles.
- A lead found by a salesperson starts as `contacted`.

Not built yet: reminders by SMS, Telegram or email; importing leads from a file; merging two customers; and sharing leads out automatically.

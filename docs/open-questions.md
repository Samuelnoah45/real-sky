# Open questions

These come from the product documentation. Each one changes part of the technical design, so the docs mark the affected parts as **Open** instead of deciding them.

| # | Question | What it changes |
| --- | --- | --- |
| 1 | Who pays for Real Estate Sky: the company only, or do buyers also sign in? | Whether the buyer portal and `buyer` role are in the MVP; auth flows for customers (phone OTP vs email); public vs signed-in document access. |
| 4 | How fancy should the visuals be in the MVP: simple colored floor maps, or 3D from day one? | The inventory endpoint payload, the floor plan editor and the media pipeline. [Visualization](visualization.md) proposes pre-rendered spins and SVG plans first, real-time 3D in phase 3. |
| 6 | Public marketplace across all companies, or only a page per company? | The `/public` API shape, search indexing and cross-tenant reads. |
| 7 | Is there a first pilot company? | Seed data, the first deployment region and the default settings. |
| 8 | Stay on NestJS, or switch to Laravel or Django? | The whole backend section. The docs assume NestJS, which the starter already uses. |
| 9 | Which ad channels matter most (Facebook, TikTok, Telegram, YouTube, billboards, expos)? | Which tracked-link channels and integrations come first. |
| 11 | 360° tours: own viewer, or embed tours made elsewhere? | Media storage size and the tour viewer component. [Visualization](visualization.md) proposes Photo Sphere Viewer with external links allowed. |
| 12 | Which messaging apps does the unified inbox cover first? | Which messaging adapters ship first. |
| 13 | Is the AI assistant in the first paid version, or later? | Whether an LLM provider, prompt storage and usage metering are in early phases. |
| 14 | Who makes the renders: each company's architect, or a Real Estate Sky rendering service? | Onboarding cost, and whether ID-pass renders can be required for automatic unit mapping. |
| 15 | Should the listings on the old Properties page move into Sites, and the page go? | Whether `properties` and its page, routes and permissions are removed. Leads and visits already point to sites and homes. |
| 18 | Does the buyer get the reservation fee back when they cancel? | Whether a refund is recorded, and by whom. Today a cancelled deal keeps its payments on record and money given back is not tracked. |
| 19 | Is there a penalty for paying late? | Whether installments grow after their due date, by how much, and who can waive it. |
| 20 | Which SMS provider sends reminders to buyers? | The first adapter in [messaging](architecture.md#messaging-planned), and reminders before a payment is due or when it is late. |

## Answered

Answers from Samuel on December 29, 2026. The numbers are the ones the questions had.

| # | Question | Answer |
| --- | --- | --- |
| 2 | What is "equipment"? | There are no equipment sales. "Sales" means the salesperson who goes out and brings in customers. The equipment page, API and table are removed. |
| 3 | Off-plan sales, rentals, or both? | Selling only. The `rented` status and the `tenant` and `landlord` customer types are removed. |
| 5 | Which payment providers first? | Online payment waits. A buyer who has paid brings the receipt, the company uploads it, and payments are tracked from those receipts. |
| 10 | Do developers work with outside brokers? | No. Every salesperson works for the real estate company. Each company has its own salespeople, grouped by branch and by site, and one person can sell at several sites. |
| 16 | Who checks an uploaded receipt before the payment counts? | Finance. A payment counts once a finance officer has confirmed its receipt. |
| 17 | What happens to a receipt that is wrong, unreadable or used twice? | Not confirmed by Samuel yet; built as a default. Finance sends a wrong one back to the salesperson with a reason. One that was already used is refused when it is uploaded. |

Samuel also decided that every company builds its own payment plans. How it works is in [sales and payments](sales-and-payments.md).

A site is either a single apartment building or a compound. How each is set up is in [sites](sites.md).

## Technical choices that are assumed, not confirmed

These were picked to keep the work moving. Change them here if they are wrong.

- **ORM:** TypeORM (the starter uses it). The product doc listed Prisma as an alternative.
- **UI kit:** not chosen yet (PrimeVue or Naive UI are the candidates).
- **File storage:** S3-compatible object storage. Receipts are on the API's own disk until then.
- **Background jobs:** Redis + BullMQ.
- **Tenancy:** one database, `company_id` on every company-owned row, plus PostgreSQL row-level security.

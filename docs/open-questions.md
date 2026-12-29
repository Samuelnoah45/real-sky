# Open questions

These come from the product documentation. Each one changes part of the technical design, so the docs mark the affected parts as **Open** instead of deciding them.

| # | Question | What it changes |
| --- | --- | --- |
| 1 | Who pays for Real Estate Sky: the company only, or do buyers also sign in? | Whether the buyer portal and `buyer` role are in the MVP; auth flows for customers (phone OTP vs email); public vs signed-in document access. |
| 2 | Is "equipment" finishing materials and fixtures for buyers, or construction equipment the company rents or sells? | The Product/Order model. Finishing materials suggest a catalog sold as unit add-ons. Construction equipment suggests rentals with dates, deposits and availability. The starter's `EquipmentSale` stays as is until this is answered. |
| 3 | Off-plan sales, rentals, or both? | Whether `Lease`, rent invoices and a tenant portal exist. The starter's `rented` status and `tenant`/`landlord` customer types come from this. |
| 4 | How fancy should the visuals be in the MVP: simple colored floor maps, or 3D from day one? | The inventory endpoint payload, the floor plan editor and the media pipeline. [Visualization](visualization.md) proposes pre-rendered spins and SVG plans first, real-time 3D in phase 3. |
| 5 | Which payment providers first: Telebirr, Chapa, or both? | Which payment adapters ship first. The design supports both behind one interface. |
| 6 | Public marketplace across all companies, or only a page per company? | The `/public` API shape, search indexing and cross-tenant reads. |
| 7 | Is there a first pilot company? | Seed data, the first deployment region and the default settings. |
| 8 | Stay on NestJS, or switch to Laravel or Django? | The whole backend section. The docs assume NestJS, which the starter already uses. |
| 9 | Which ad channels matter most (Facebook, TikTok, Telegram, YouTube, billboards, expos)? | Which tracked-link channels and integrations come first. |
| 10 | Do developers work with outside brokers who need their own portal and commission? | `Broker`, `Allocation` and `Commission` entities and a `broker` role. |
| 11 | 360° tours: own viewer, or embed tours made elsewhere? | Media storage size and the tour viewer component. [Visualization](visualization.md) proposes Photo Sphere Viewer with external links allowed. |
| 12 | Which messaging apps does the unified inbox cover first? | Which messaging adapters ship first. |
| 13 | Is the AI assistant in the first paid version, or later? | Whether an LLM provider, prompt storage and usage metering are in early phases. |
| 14 | Who makes the renders: each company's architect, or a Real Estate Sky rendering service? | Onboarding cost, and whether ID-pass renders can be required for automatic unit mapping. |

## Technical choices that are assumed, not confirmed

These were picked to keep the work moving. Change them here if they are wrong.

- **ORM:** TypeORM (the starter uses it). The product doc listed Prisma as an alternative.
- **UI kit:** not chosen yet (PrimeVue or Naive UI are the candidates).
- **File storage:** S3-compatible object storage.
- **Background jobs:** Redis + BullMQ.
- **Tenancy:** one database, `company_id` on every company-owned row, plus PostgreSQL row-level security.

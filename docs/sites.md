# Sites, buildings and homes

**Built.** Where a real estate company builds and what it sells there. A company has many sites. Each site is either one apartment building or a compound, and its salespeople are grouped by site.

Code: `backend/src/modules/sites` and `frontend/src/views/sites`.

## How sites are set up in Ethiopia

The model follows how Addis Ababa developers describe their own projects (read on December 29, 2026):

| What developers sell | Example | How Real Estate Sky stores it |
| --- | --- | --- |
| One tower on its own plot, described by height such as "G+15 with 2 basements", with shops on the lower floors and shared parking, a playground, a lift and a garbage chute | [Temer Properties](https://addisfortune.news/temer-sites-building-the-future-across-addis-ababa) (sponsored article), [Ayat](https://ayatrealestate.com) | Site of kind `building` with one building, its floors, and `sharedAreas` |
| A compound of several blocks that are finished one after another | [Tsehay Real Estate](https://ethiosports.com/?p=35070): 13 twelve-floor buildings at different stages | Site of kind `compound`; every building has its own status, percent built and expected date |
| Villas, townhouses and row houses, listed as "G+1" or "G+2" with a plot size | Gift Real Estate, and listings on [betoch.et](https://betoch.et) | Homes that belong to the site directly, with `plotAreaM2`, and `storeys` on the type |
| The same layout sold many times: 1 to 4 bedrooms, a few sizes per floor | Temer Properties: 6 homes per floor | `unit_types`, copied into each home |

A company can start selling before a building is finished, so homes can be added while the building is still `planning`.

## The structure

```mermaid
flowchart TD
  C[Company] --> S[Site<br/>apartment building or compound]
  S --> B[Building<br/>G+N and basements]
  B --> F[Floor<br/>homes, shops, parking or shared]
  F --> A[Home on a floor<br/>apartment, duplex, shop, office]
  S --> V[House on its own plot<br/>villa, townhouse, row house]
  S --> T[Home type<br/>size, bedrooms, starting price]
  T -.-> A
  T -.-> V
  S --- P[Salespeople<br/>one person, several sites]
```

| Table | Key columns | Notes |
| --- | --- | --- |
| `sites` | `company_id`, `name`, `code` (unique per company), `kind` (`building`, `compound`), `status` (`planning`, `under_construction`, `completed`), `city`, `sub_city`, `address`, `land_area_m2`, `expected_completion_on`, `shared_areas` text[], `description`, `is_active` | Adding a site of kind `building` also adds its one building and floors. The kind can't change later. |
| `site_members` | `site_id`, `user_id` | Who sells there. Many to many. |
| `buildings` | `site_id`, `name`, `code` (unique per site), `floors_above`, `basements`, `status`, `completion_percent`, `expected_completion_on` | `floors_above` is 15 for G+15. |
| `floors` | `building_id`, `number` (0 is the ground floor, -1 the first basement), `label`, `use` (`homes`, `shops`, `parking`, `shared`) | Added and removed with the building's height. A floor with homes on it can't be removed. |
| `unit_types` | `site_id`, `name`, `kind`, `bedrooms`, `bathrooms`, `size_m2`, `plot_area_m2`, `storeys`, `price` | A layout sold many times. Its values are copied into new homes; changing it later doesn't change homes that already exist. |
| `units` | `site_id`, `building_id`?, `floor_id`?, `unit_type_id`?, `code` (unique per site), `kind`, `bedrooms`, `bathrooms`, `size_m2`, `plot_area_m2`, `price`, `status` (`available`, `reserved`, `sold`, `blocked`), `notes` | A villa, townhouse or row house has no building or floor. |

### How homes are numbered

| Where | Code | Meaning |
| --- | --- | --- |
| Single building | `0704` | floor 7, door 4 |
| Compound | `B-0704` | block B, floor 7, door 4 |
| House | `V-12` | villa 12; the prefix is chosen when the houses are added |

Codes are filled in when homes are added in bulk and can be edited afterwards.

### Home status

`available` and `blocked` (a show home, or a landowner's share) are set by hand. `reserved` and `sold` follow the lead that holds the home: see [one buyer per home](customer-tracking.md#one-buyer-per-home). While a lead holds a home, its status can't be changed on the site page and it can't be deleted. A home that was ever reserved or sold can't be deleted either (`UNIT_HAS_HISTORY`).

## Salespeople and sites

- Anyone in the company can be placed at a site, one by one or a whole team at once. One person can sell at several sites.
- Placing people needs `users.update` over them, so a sales manager can place their own team.
- Being at a site doesn't open other people's leads. What someone sees still follows their role's reach (see [user management](user-management.md#permissions-and-scopes)).
- A lead added by someone who sells at exactly one site starts at that site.
- When a home, building or site is picked for a lead or visit, the salesperson list shows people at that site first.

## Permissions

| Key | Who has it at first |
| --- | --- |
| `sites.read` | every role |
| `sites.manage` | Owner and Company admin |

## API

| Method | Path | Permission | Notes |
| --- | --- | --- | --- |
| GET | `/sites` | `sites.read` | With home counts per status, buildings and people |
| GET | `/sites/:id` | `sites.read` | Buildings, floors, home types, members |
| GET | `/sites/:id/inventory` | `sites.read` | Every home by building and floor |
| POST | `/sites` | `sites.manage` | `name`, `code`, `kind`; `floorsAbove` and `basements` for a single building |
| PATCH | `/sites/:id` | `sites.manage` | Details and `isActive` |
| POST | `/sites/:id/members` | `users.update` | `userIds` or `teamId` |
| DELETE | `/sites/:id/members/:userId` | `users.update` | |
| POST | `/sites/:id/buildings` | `sites.manage` | Compounds only (`SINGLE_BUILDING`) |
| PATCH, DELETE | `/buildings/:id` | `sites.manage` | |
| PATCH | `/floors/:id` | `sites.manage` | `label`, `use` |
| POST | `/sites/:id/unit-types` | `sites.manage` | |
| PATCH, DELETE | `/unit-types/:id` | `sites.manage` | |
| GET | `/units` | `sites.read` | Paged. Filters: `siteId`, `buildingId`, `unitTypeId`, `status`, `kind`, `bedrooms`, `minPrice`, `maxPrice`, `q` |
| GET | `/units/:id` | `sites.read` | |
| POST | `/sites/:id/units` | `sites.manage` | One home |
| POST | `/buildings/:id/units` | `sites.manage` | Same homes on a range of floors: `fromFloor`, `toFloor`, `unitTypeIds` (door 1 gets the first type, door 2 the second) |
| POST | `/sites/:id/houses` | `sites.manage` | A run of houses: `unitTypeId`, `prefix`, `from`, `count` |
| PATCH, DELETE | `/units/:id` | `sites.manage` | |

## Screens

| Path | What it does |
| --- | --- |
| `/sites` | Every site with how many homes are available, reserved and sold. Marks the sites the person sells at. |
| `/sites/:id` | Buildings floor by floor with each home colored by status, houses, home types, people, and the forms to add them |

## What is not built here

- Floor plans, 3D and the visual map ([visualization](visualization.md)).
- Price history and bulk price changes.
- Photos and documents of a site.
- The starter's flat **Properties** page still exists and isn't linked to sites. Whether to move its listings into sites and remove the page is [open question 15](open-questions.md).

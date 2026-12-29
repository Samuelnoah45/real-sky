# User management

**Built.** How Real Estate Sky manages the people who work in a real estate company's sales side: who they are, where they sit (branch, team, manager), what they may do (roles and permissions with a reach), and how their accounts live and end (invitations, sign-in, sessions, suspension, hand-over of records, audit log).

Code: `backend/src/modules/{access,auth,users,roles,org,companies,activity}` and `frontend/src/views/{auth,admin}`.

## Contents

- [Concepts](#concepts)
- [Permissions and scopes](#permissions-and-scopes)
- [Built-in roles and the permission matrix](#built-in-roles-and-the-permission-matrix)
- [Rules that stop privilege escalation](#rules-that-stop-privilege-escalation)
- [Account lifecycle](#account-lifecycle)
- [Sign-in, tokens and sessions](#sign-in-tokens-and-sessions)
- [Who owns a sales record](#who-owns-a-sales-record)
- [Activity log](#activity-log)
- [Data model](#data-model)
- [API](#api)
- [Screens](#screens)
- [Configuration](#configuration)
- [Running the tests](#running-the-tests)
- [Defaults chosen and what is still open](#defaults-chosen-and-what-is-still-open)

## Concepts

| Thing | What it is |
| --- | --- |
| **Company** | One real estate business. Every record belongs to exactly one company (`company_id`). A company is created by signing up; the person who signs up becomes its Owner. |
| **Branch** | An office of the company, with a unique short code (`BOLE`, `CMC`). Sign-up creates a "Head office" branch (`HQ`). A branch can have a manager. |
| **Team** | A sales team inside one branch, with an optional leader and a monthly target. |
| **User** | A staff member. Has one role, and optionally a branch, a team and a manager they report to. Also carries HR and sales fields: job title, employee code, hire date, commission rate, monthly sales target (amount and number of deals), language (`en`/`am`), calendar (`gregorian`/`ethiopian`), time zone. |
| **Role** | A named set of permissions, each with a scope. Every company gets 7 built-in roles and can add its own. |
| **Permission** | One thing a user can do, such as `customers.update`. Fixed in code (see the catalogue below). |
| **Scope** | How far a scoped permission reaches: `own`, `team`, `branch` or `company`. |

A user belongs to one company. Their email is unique across Real Estate Sky.

## Permissions and scopes

A role maps permission keys to scopes:

```json
{ "customers.read": "team", "customers.update": "own", "customers.create": "company" }
```

Scoped permissions apply to records that have an owner, team and branch (customers, properties, leads, follow-ups, visits, reservations, sales, payments, users and activity entries). Unscoped permissions are either held or not; they are stored with the value `company`.

| Scope | Covers records where |
| --- | --- |
| `own` | the user is the owner (for users: the user themself). |
| `team` | the record's team is the user's own team **or a team they lead**. Without a team, falls back to `own`. |
| `branch` | the record's branch is the user's branch. Without a branch, falls back to `team`. |
| `company` | anything in the company. |

A record a user owns is always inside their scope, whatever the scope says. Scopes never cross companies: every query also filters by `company_id`.

How it is enforced in code (`modules/access/scope.ts`):

- `@RequirePermission('customers.update')` on a route lets the request through only if the role holds the permission at any scope.
- Lists use `scopeWhere()` / `applyScope()` to add the scope to the database query, so an agent's `GET /customers` only returns their own customers.
- Single records are loaded, then checked with `assertInScope()`. A record outside the user's *read* scope returns 404; one they can read but not change returns 403 `OUT_OF_SCOPE`.

### Permission catalogue

`GET /api/roles/permissions` returns this list, so screens never hard-code it.

| Key | Scoped | What it allows |
| --- | --- | --- |
| `users.read` | Yes | See staff profiles, roles and status. |
| `users.invite` | Yes | Invite new staff and resend or revoke invitations. |
| `users.update` | Yes | Edit profile, branch, team, manager, targets and commission. |
| `users.assign_role` | Yes | Give users a role. Only roles within your own permissions. |
| `users.suspend` | Yes | Suspend, reactivate or deactivate accounts. |
| `users.reset_password` | Yes | Create a password reset link for a user. |
| `users.manage_sessions` | Yes | See and sign out other users' devices. |
| `users.transfer` | Yes | Move a user's customers, open leads, running sales and properties to another user. |
| `roles.read` | No | See roles and the permission matrix. |
| `roles.manage` | No | Create, edit and delete custom roles. |
| `branches.read` | No | See branches and offices. |
| `branches.manage` | No | Create, edit and close branches. |
| `teams.read` | Yes | See sales teams and their members. |
| `teams.manage` | Yes | Create and edit sales teams and their leaders. |
| `company.manage` | No | Edit company name and settings. |
| `activity.read` | Yes | See the audit log of user actions. |
| `customers.read` | Yes | See customer records. |
| `customers.create` | No | Add customers. New customers are owned by their creator. |
| `customers.update` | Yes | Edit customer records. |
| `customers.delete` | Yes | Delete customer records. |
| `customers.assign` | Yes | Give customers to another agent. |
| `leads.read` | Yes | See leads, their history and the pipeline report. |
| `leads.create` | No | Add leads, with a new or existing customer. |
| `leads.update` | Yes | Edit leads, move them between stages and log calls and notes. |
| `leads.assign` | Yes | Give leads to a salesperson. |
| `leads.delete` | Yes | Delete leads added by mistake. |
| `follow_ups.read` | Yes | See planned and finished follow-ups. |
| `follow_ups.manage` | Yes | Plan, change and finish follow-ups. |
| `visits.read` | Yes | See planned and past visits. |
| `visits.manage` | Yes | Book, change and close visits. |
| `sites.read` | No | See sites, buildings, homes and their prices. |
| `sites.manage` | No | Add and edit sites, buildings, home types and homes. |
| `sales.read` | Yes | See reservations, sales and their payment schedules. |
| `sales.create` | No | Turn a lead they work into a signed sale, at the list price and on a company payment plan. |
| `sales.update` | Yes | Extend reservations, edit contract details and hand homes over. |
| `sales.change_terms` | Yes | Sell at another price, or give one buyer their own payment schedule. |
| `sales.cancel` | Yes | Cancel a signed sale and free the home. |
| `payment_plans.manage` | No | Build payment plans and mark building stages as reached. |
| `payments.read` | Yes | See payments and open their receipts. |
| `payments.record` | Yes | Record a buyer's payment with its receipt, and correct one that was sent back. |
| `payments.confirm` | No | Confirm or reject receipts, and undo a payment confirmed by mistake. |
| `properties.read` | Yes | See property listings. |
| `properties.create` | No | Add property listings. |
| `properties.update` | Yes | Edit listings, prices and status. |
| `properties.delete` | Yes | Delete property listings. |
| `properties.assign` | Yes | Give a listing to another agent. |

New modules add their keys to `PERMISSIONS` in `modules/access/permissions.ts` and to the built-in roles in `modules/roles/system-roles.ts`. Existing companies need a migration that adds the new keys to their copies of the built-in roles, like `SalesAndPayments` does. It leaves custom roles alone.

## Built-in roles and the permission matrix

Every new company gets a copy of these roles. Apart from Owner, a company can edit them, copy them and add its own.

| Role | Key | Meant for |
| --- | --- | --- |
| Owner | `owner` | Full access to everything in the company. Cannot be changed. |
| Company admin | `company_admin` | Runs the company account: users, roles, branches, teams and all records. |
| Branch manager | `branch_manager` | Manages the staff, teams and records of one branch. |
| Sales manager | `sales_manager` | Leads a sales team: coaches agents, assigns customers and listings, follows the team pipeline. |
| Sales agent | `sales_agent` | Brings customers in and works their own leads, visits and listings. |
| Finance officer | `finance_officer` | Checks receipts, builds payment plans and follows up what buyers owe. Cannot change ownership. |
| Front desk | `front_desk` | Registers walk-in customers, hands them to a salesperson and sees visits in the branch. |

"Yes" means an unscoped permission is held; "—" means no access.

| Permission | Owner | Company admin | Branch manager | Sales manager | Sales agent | Finance officer | Front desk |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `users.read` | Company | Company | Branch | Branch | Team | Company | Branch |
| `users.invite` | Company | Company | Branch | Team | — | — | — |
| `users.update` | Company | Company | Branch | Team | — | — | — |
| `users.assign_role` | Company | Company | Branch | Team | — | — | — |
| `users.suspend` | Company | Company | Branch | Team | — | — | — |
| `users.reset_password` | Company | Company | Branch | Team | — | — | — |
| `users.manage_sessions` | Company | Company | Branch | Team | — | — | — |
| `users.transfer` | Company | Company | Branch | Team | — | — | — |
| `roles.read` | Yes | Yes | Yes | Yes | — | — | — |
| `roles.manage` | Yes | Yes | — | — | — | — | — |
| `branches.read` | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| `branches.manage` | Yes | Yes | — | — | — | — | — |
| `teams.read` | Company | Company | Branch | Branch | Team | Company | Branch |
| `teams.manage` | Company | Company | Branch | — | — | — | — |
| `company.manage` | Yes | Yes | — | — | — | — | — |
| `activity.read` | Company | Company | Branch | Team | Own | Own | — |
| `customers.read` | Company | Company | Branch | Team | Own | Company | Own |
| `customers.create` | Yes | Yes | Yes | Yes | Yes | — | Yes |
| `customers.update` | Company | Company | Branch | Team | Own | — | — |
| `customers.delete` | Company | Company | Branch | — | — | — | — |
| `customers.assign` | Company | Company | Branch | Team | — | — | — |
| `leads.read` | Company | Company | Branch | Team | Own | Company | Own |
| `leads.create` | Yes | Yes | Yes | Yes | Yes | — | Yes |
| `leads.update` | Company | Company | Branch | Team | Own | — | Own |
| `leads.assign` | Company | Company | Branch | Branch | — | — | Branch |
| `leads.delete` | Company | Company | Branch | — | — | — | — |
| `follow_ups.read` | Company | Company | Branch | Team | Own | Own | — |
| `follow_ups.manage` | Company | Company | Branch | Team | Own | Own | — |
| `visits.read` | Company | Company | Branch | Branch | Own | — | Branch |
| `visits.manage` | Company | Company | Branch | Team | Own | — | — |
| `sites.read` | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| `sites.manage` | Yes | Yes | — | — | — | — | — |
| `sales.read` | Company | Company | Branch | Team | Own | Company | — |
| `sales.create` | Yes | Yes | Yes | Yes | Yes | — | — |
| `sales.update` | Company | Company | Branch | Team | — | — | — |
| `sales.change_terms` | Company | Company | Branch | — | — | — | — |
| `sales.cancel` | Company | Company | Branch | — | — | — | — |
| `payment_plans.manage` | Yes | Yes | — | — | — | Yes | — |
| `payments.read` | Company | Company | Branch | Team | Own | Company | — |
| `payments.record` | Company | Company | Branch | Team | Own | Company | — |
| `payments.confirm` | Yes | Yes | — | — | — | Yes | — |
| `properties.read` | Company | Company | Company | Company | Company | Company | Company |
| `properties.create` | Yes | Yes | Yes | Yes | — | — | — |
| `properties.update` | Company | Company | Branch | Team | Own | — | — |
| `properties.delete` | Company | Company | Branch | — | — | — | — |
| `properties.assign` | Company | Company | Branch | Team | — | — | — |

Why these defaults: everyone can see every listing (agents sell from the whole stock), but customers are private to the agent who brings them until a manager reassigns them. Finance sees all customers and leads to chase payments but can't move them between agents. These are the product's working assumptions, not confirmed rules (see [open questions](#defaults-chosen-and-what-is-still-open)).

## Rules that stop privilege escalation

Enforced in services, so they hold for the API as well as the screens:

1. **You can only grant what you hold.** Creating or editing a role, or giving someone a role, fails with 403 `GRANT_EXCEEDS_OWN` if the role has any permission you don't hold, or at a wider scope than yours. `GET /roles` marks each role `assignable` for the caller.
2. **You can't act on someone above you.** Editing, suspending or changing the role of a user whose role holds permissions you don't fails with 403 `TARGET_OUTRANKS`.
3. **Only an Owner can make or manage an Owner.** The Owner role is locked (`isLocked`): it can't be edited or deleted.
4. **There is always an active Owner.** Suspending, deactivating or demoting the last active Owner fails with 409 `LAST_OWNER`.
5. **No changes to yourself through admin routes.** You can't change your own role or status (`SELF_CHANGE`, `OWN_ROLE`). Your profile and password go through `/me`.
6. **Placement stays inside your scope.** A team-scoped manager can only invite into or move people within their own team; a branch-scoped one within their branch (`OUT_OF_SCOPE`). A team always implies its branch.
7. **No reporting loops.** A user can't report to someone who reports to them, directly or further down (`MANAGER_LOOP`).
8. **Built-in roles can't be deleted**, and no role can be deleted while people hold it (`ROLE_SYSTEM`, `ROLE_IN_USE`).

## Account lifecycle

```mermaid
stateDiagram-v2
  [*] --> invited: admin invites
  invited --> active: person accepts the link and sets a password
  invited --> [*]: admin cancels the invitation (user row is removed)
  active --> suspended: suspend (signed out at once)
  suspended --> active: reactivate
  active --> deactivated: deactivate (optional hand-over of records)
  suspended --> deactivated: deactivate
  deactivated --> active: reactivate (if they had a password)
  deactivated --> invited: reactivate (if they never joined)
```

| Status | Can sign in | Shown in default user list |
| --- | --- | --- |
| `invited` | No, until they accept | Yes |
| `active` | Yes | Yes |
| `suspended` | No (`ACCOUNT_SUSPENDED`) | Yes |
| `deactivated` | No | No (filter "Deactivated") |

Every status change other than to `active` ends all the person's sessions at once, so a suspended agent's next request returns 401. Each change stores an optional reason and the time.

### Inviting

1. An admin calls `POST /users/invite` with name, email, role and optionally branch, team, manager, job title, targets.
2. Real Estate Sky creates the user as `invited` and returns a one-time link: `APP_URL/accept-invite?token=…`. The link expires after the company's `inviteExpiryDays` (7 by default). Only a SHA-256 hash of the token is stored.
3. **There is no email or SMS sender yet**, so the admin screen shows the link with a Copy button and the admin sends it (Telegram, SMS, email). When a sender is added, the same link goes out automatically.
4. The person opens the link, sees the company, role and team, sets a password, and is signed in.
5. A new link (`POST /users/:id/invitation`) makes the old one stop working. Cancelling (`DELETE /users/:id/invitation`) removes the invited user.

### Password resets

- **By an admin:** `POST /users/:id/password-reset` returns a one-time link valid for 24 hours, shown to the admin to pass on.
- **By the person:** `POST /auth/password/forgot` always answers `{ "sent": true }` (it never reveals whether an email exists). Until email exists, the link is written to the API log outside production, and returned as `devResetUrl` only when `EXPOSE_DEV_LINKS=true` (local development only).
- Using a reset link sets the new password and signs the person out everywhere.

### Deactivating and handing over

`POST /users/:id/deactivate` with `transferToUserId` moves the person's customers, open leads with their follow-ups, visits, reservations and running sales, and properties to the new owner first. What already happened stays under the person who did it. The records take the new owner's team and branch, so the new owner's manager sees them. Pending invitations are revoked. The same hand-over is available on its own (`POST /users/:id/transfer`), with switches per record type, for team changes or leave.

## Sign-in, tokens and sessions

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  B->>A: POST /auth/login {email, password}
  A-->>B: {accessToken} + Set-Cookie rs_refresh (httpOnly, path /api/auth)
  B->>A: GET /users  Authorization: Bearer accessToken
  Note over B,A: 15 minutes later the access token expires
  B->>A: GET /users → 401
  B->>A: POST /auth/refresh (cookie)
  A-->>B: new accessToken + new rs_refresh (old one retired)
  B->>A: GET /users (retry) → 200
```

- **Passwords:** argon2id. At least 10 characters with a letter and a number.
- **Access token:** a JWT signed with `JWT_SECRET`, valid `ACCESS_TOKEN_MINUTES` (15). It carries only the user, company and session ids. On every request the guard checks the session is still open, the user is active and the company is active, then loads the role's current permissions. A role change or suspension applies on the next request, not after the token expires.
- **Refresh token:** a random token in an `httpOnly`, `SameSite=Lax` cookie limited to `/api/auth` (`Secure` when `COOKIE_SECURE=true`), valid `REFRESH_TOKEN_DAYS` (30). Stored hashed, one row per session in `user_sessions`, and **rotated on every use**. If a retired token is used again, the session is ended (the token was probably stolen) and the event is logged as `auth.refresh_reused`.
- **Lockout:** after `maxFailedLogins` (5) wrong passwords in a row, the account is locked for `lockoutMinutes` (15). An admin can unlock early (`POST /users/:id/unlock`). Unknown emails take the same time to answer as known ones.
- **Sessions:** people see their signed-in devices on their profile and can sign out one or all others. Admins with `users.manage_sessions` can do the same for others. Changing a password signs out the other devices.
- **Frontend:** the access token lives in memory only. On page load the app calls `/auth/refresh` with the cookie to sign back in. The API client retries once after a refresh on 401.

## Who owns a sales record

Customers, properties, leads, follow-ups, visits, reservations, sales and payments carry `owner_user_id`, `team_id` and `branch_id` (`modules/access/ownership.ts`):

- A new record is owned by its creator and takes the creator's team and branch.
- `POST /customers/:id/assign` and `POST /properties/:id/assign` with `{ "userId": "…" }` give it to someone else, who must be active and inside the assigner's `*.assign` scope. The record takes the new owner's team and branch.
- `POST /leads/:id/assign` works the same way and takes the lead's open plans along: see [handing work over](customer-tracking.md#handing-work-over).
- These three columns are what `own`, `team` and `branch` scopes filter on.

## Activity log

Every change made through user management and the sales modules is written to `activity_logs`: who did it (and their branch and team at the time), what (`action`, such as `user.suspended`), on which record, a readable summary, the changed fields as `{ field: { from, to } }`, IP and browser. Entries are never edited or deleted.

`GET /activity` is scoped with `activity.read`: an agent sees their own actions, a sales manager their team's, a branch manager their branch's. Filters: person, record type, record id, action, date range.

Actions logged today: `company.registered`, `company.updated`, `user.invited`, `user.invitation_resent`, `user.invitation_cancelled`, `user.joined`, `user.updated`, `user.profile_updated`, `user.role_changed`, `user.suspended`, `user.reactivated`, `user.deactivated`, `user.unlocked`, `user.password_changed`, `user.password_reset`, `user.password_reset_created`, `user.sessions_revoked`, `user.records_transferred`, `auth.refresh_reused`, `role.created`, `role.updated`, `role.deleted`, `branch.created`, `branch.updated`, `team.created`, `team.updated`, `created`, `updated`, `deleted` and `assigned` for customers and properties, `lead.created`, `lead.updated`, `lead.stage_changed`, `lead.assigned`, `lead.deleted`, `site.created`, `site.updated`, `site.members_added`, `site.member_removed`, and `created`, `updated` and `deleted` for buildings, home types and homes (`unit.generated` when many are added at once), `payment_plan.created`, `payment_plan.updated`, `payment_plan.deleted`, `milestone.reached`, `reservation.created`, `reservation.updated`, `reservation.cancelled`, `sale.created`, `sale.updated`, `sale.schedule_changed`, `sale.handed_over`, `sale.hand_over_undone`, `sale.cancelled`, `payment.recorded`, `payment.resubmitted`, `payment.confirmed`, `payment.sent_back` and `payment.reversed`. Calls, follow-ups and visits are in the [customer's history](customer-tracking.md#concepts) instead.

## Data model

All tables use snake_case columns, `uuid` keys and `timestamptz` times. Created by the migration `backend/src/database/migrations/*-InitialSchema.ts`.

```mermaid
erDiagram
  companies ||--o{ branches : has
  companies ||--o{ roles : has
  companies ||--o{ users : employs
  branches ||--o{ teams : has
  roles ||--o{ users : "given to"
  branches |o--o{ users : "works at"
  teams |o--o{ users : "member of"
  users |o--o{ users : "reports to"
  users ||--o{ user_sessions : "signed in on"
  users ||--o{ invitations : "invited by link"
  users ||--o{ password_resets : "reset links"
  users ||--o{ activity_logs : "did"
  users |o--o{ customers : owns
  users |o--o{ properties : owns
  users |o--o{ leads : works
  users }o--o{ sites : "sells at"
```

| Table | Key columns | Notes |
| --- | --- | --- |
| `companies` | `name`, `slug` unique, `phone`, `city`, `status` (`active`, `suspended`), `settings` jsonb | Settings: `defaultLanguage`, `calendar`, `currency` (ETB), `inviteExpiryDays`, `maxFailedLogins`, `lockoutMinutes`, `staleLeadDays`, `reservationDays`, `reservationFee`. |
| `branches` | `company_id`, `name`, `code` (unique per company), `city`, `address`, `phone`, `manager_user_id`, `is_active` | A branch with active staff can't be closed (`BRANCH_HAS_STAFF`). |
| `teams` | `company_id`, `branch_id`, `name` (unique per company), `description`, `leader_user_id`, `monthly_target_amount` numeric(14,2), `is_active` | The leader gets their role's `team` scope over the team even if they aren't a member. |
| `roles` | `company_id`, `key` (unique per company), `name`, `description`, `is_system`, `is_locked`, `permissions` jsonb | `permissions` maps keys to scopes. |
| `users` | `company_id`, `role_id` → roles (RESTRICT), `branch_id` → branches (SET NULL), `team_id` → teams (SET NULL), `manager_id` → users (SET NULL), `full_name`, `email` unique, `phone`, `job_title`, `employee_code`, `hired_on`, `language`, `calendar`, `time_zone`, `commission_rate` numeric(5,2), `monthly_target_amount` numeric(14,2), `monthly_target_units`, `status`, `status_reason`, `status_changed_at`, `password_hash` (never returned), `password_changed_at`, `failed_login_count`, `locked_until`, `last_login_at` | |
| `invitations` | `company_id`, `user_id`, `invited_by_id`, `token_hash` unique, `expires_at`, `accepted_at`, `revoked_at` | |
| `user_sessions` | `user_id`, `company_id`, `token_hash` unique, `previous_token_hash`, `user_agent`, `ip`, `last_used_at`, `expires_at`, `revoked_at`, `revoked_reason` | One row per signed-in device. |
| `password_resets` | `user_id`, `token_hash` unique, `created_by_id`, `expires_at`, `used_at` | |
| `activity_logs` | `company_id`, `actor_user_id`, `actor_branch_id`, `actor_team_id`, `action`, `entity_type`, `entity_id`, `summary`, `changes` jsonb, `ip`, `user_agent`, `created_at` | Append only. |
| `customers`, `properties`, `leads`, `follow_ups`, `visits` | also `company_id`, `owner_user_id`, `team_id`, `branch_id` | Customer email is unique per company (it was unique across the whole table). |

## API

Base URL `http://localhost:3000/api`. Every route needs `Authorization: Bearer <accessToken>` except the ones marked public. Lists return `{ data, meta: { page, pageSize, total } }` with `page`, `pageSize` (max 100) and `q`. Errors look like `{ "code": "TARGET_OUTRANKS", "message": "…" }` with the HTTP status.

### Auth (public)

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| POST | `/auth/register` | `companyName`, `fullName`, `email`, `password`, `phone?` | `{ accessToken, expiresIn, user }` + refresh cookie. Off when `ALLOW_SIGNUP=false`. |
| POST | `/auth/login` | `email`, `password` | same |
| POST | `/auth/refresh` | refresh cookie | same, with a new cookie |
| POST | `/auth/logout` | refresh cookie | 204 |
| POST | `/auth/password/forgot` | `email` | 202 `{ sent: true }` |
| POST | `/auth/password/reset` | `token`, `password` | `{ reset: true }`; 410 `LINK_EXPIRED` |
| GET | `/auth/invitation?token=` | | `{ email, fullName, company, role, branch, team, expiresAt }` |
| POST | `/auth/invitation/accept` | `token`, `password`, `fullName?`, `phone?` | signs in |

### Me

| Method | Path | Body / notes |
| --- | --- | --- |
| GET | `/me` | Profile with `role`, `branch`, `team`, `manager`, `permissions` (the role's grants), `ledTeamIds`, `company`. |
| PATCH | `/me` | `fullName`, `phone`, `language`, `calendar`, `timeZone` |
| POST | `/me/password` | `currentPassword`, `newPassword`; signs out other devices |
| GET | `/me/sessions` | devices, with `current` |
| DELETE | `/me/sessions` | sign out every other device |
| DELETE | `/me/sessions/:sessionId` | sign out one device |

### Users

| Method | Path | Permission | Body / notes |
| --- | --- | --- | --- |
| GET | `/users` | `users.read` | Filters: `q` (name, email, phone, employee code), `status` (comma list; default hides `deactivated`), `roleId`, `branchId`, `teamId`, `managerId`, `sort` (`fullName`, `createdAt`, `lastLoginAt`, `status`, `-` for descending) |
| GET | `/users/summary` | `users.read` | Count per status within your scope |
| GET | `/users/:id` | `users.read` | Adds `invitation`, `owned` record counts, `openSessions`, `directReports`, `sites` |
| GET | `/users/:id/activity` | `users.read` + `activity.read` | What they did and what was done to them |
| POST | `/users/invite` | `users.invite` | `fullName`, `email`, `roleId`, plus any profile field → `{ user, inviteUrl, expiresAt }` |
| POST | `/users/:id/invitation` | `users.invite` | New link → `{ inviteUrl, expiresAt }` |
| DELETE | `/users/:id/invitation` | `users.invite` | Cancel, removes the invited user |
| PATCH | `/users/:id` | `users.update` | `fullName`, `phone`, `jobTitle`, `employeeCode`, `hiredOn`, `branchId`, `teamId`, `managerId`, `commissionRate`, `monthlyTargetAmount`, `monthlyTargetUnits`, `language`, `calendar`, `timeZone` |
| PATCH | `/users/:id/role` | `users.assign_role` | `roleId` |
| POST | `/users/:id/suspend` | `users.suspend` | `reason?` |
| POST | `/users/:id/reactivate` | `users.suspend` | |
| POST | `/users/:id/deactivate` | `users.suspend` | `reason?`, `transferToUserId?` → `{ user, transferred }` |
| POST | `/users/:id/unlock` | `users.suspend` | Clears a lockout |
| POST | `/users/:id/password-reset` | `users.reset_password` | → `{ resetUrl, expiresAt }` |
| GET | `/users/:id/sessions` | `users.manage_sessions` | |
| DELETE | `/users/:id/sessions` | `users.manage_sessions` | Sign out everywhere |
| DELETE | `/users/:id/sessions/:sessionId` | `users.manage_sessions` | |
| POST | `/users/:id/transfer` | `users.transfer` | `toUserId`, `customers?`, `leads?`, `properties?` (all true by default) → `{ customers, leads, followUps, visits, reservations, sales, payments, properties }` counts |

### Roles, branches, teams, company, activity

| Method | Path | Permission | Notes |
| --- | --- | --- | --- |
| GET | `/roles/permissions` | `roles.read` | `{ scopes, permissions }` catalogue |
| GET | `/roles` | `roles.read` | With `userCount` and `assignable` |
| GET | `/roles/:id` | `roles.read` | |
| POST | `/roles` | `roles.manage` | `name`, `description?`, `permissions?`, `copyFromRoleId?`. Unknown keys are dropped. |
| PATCH | `/roles/:id` | `roles.manage` | `name`, `description`, `permissions` |
| DELETE | `/roles/:id` | `roles.manage` | Custom roles nobody holds |
| GET | `/branches`, `/branches/:id` | `branches.read` | With `userCount` |
| POST | `/branches` | `branches.manage` | `name`, `code`, `city?`, `address?`, `phone?`, `managerUserId?` |
| PATCH | `/branches/:id` | `branches.manage` | same, plus `isActive` |
| GET | `/teams`, `/teams/:id` | `teams.read` | Scoped. With `memberCount`, `leaderName` |
| GET | `/teams/:id/members` | `teams.read` | |
| POST | `/teams` | `teams.manage` (branch or company) | `name`, `branchId`, `description?`, `leaderUserId?`, `monthlyTargetAmount?` |
| PATCH | `/teams/:id` | `teams.manage` | same, plus `isActive` |
| GET, PATCH | `/company` | `company.manage` | `name`, `phone`, `city`, `settings` |
| GET | `/activity` | `activity.read` | Scoped. `actorUserId`, `entityType`, `entityId`, `action`, `from`, `to` |

### Sales records

The routes for `/customers` and `/properties` need a token, check the `customers.*` and `properties.*` permissions, return only records in scope, and set the owner on create. Also: `POST /customers/:id/assign` and `POST /properties/:id/assign` with `{ userId }`. Leads, follow-ups and visits are in [customer tracking](customer-tracking.md#api), sites and homes in [sites](sites.md#api), and reservations, sales and payments in [sales and payments](sales-and-payments.md#api).

## Screens

| Path | Who sees it | What it does |
| --- | --- | --- |
| `/login`, `/register`, `/forgot-password`, `/reset-password`, `/accept-invite` | anyone | Sign in, set up a company, reset a password, join from an invitation |
| `/profile` | everyone | Own details, language and calendar, password, signed-in devices |
| `/users` | `users.read` | Search; status chips with counts; filters by role, branch, team; sort; invite with the link shown to copy |
| `/users/:id` | `users.read` | Profile, placement and targets; role; suspend, reactivate, deactivate with hand-over; unlock; reset link; invitations; devices; record counts and transfer; activity |
| `/roles` | `roles.read` | Roles with people counts; permission matrix editor with a scope per permission (scopes above your own are disabled); copy a role |
| `/branches` | `branches.read` | Add, edit, close and reopen branches; set a manager |
| `/teams` | `teams.read` | Add and edit teams, leaders and monthly targets; see members |
| `/activity` | `activity.read` | Audit log with filters and the changed fields |

The sidebar hides links the person can't use, and the router sends them home if they open one anyway. The API enforces the same rules; the screens only make them visible.

## Configuration

Add to `backend/.env` (see `.env.example`):

| Variable | Default | Description |
| --- | --- | --- |
| `JWT_SECRET` | none, **required** | At least 32 random characters. The API won't start without it. Generate with `openssl rand -base64 48`. |
| `ACCESS_TOKEN_MINUTES` | `15` | Access token lifetime |
| `REFRESH_TOKEN_DAYS` | `30` | Refresh token and session lifetime |
| `COOKIE_SECURE` | unset | `true` in production (HTTPS) |
| `APP_URL` | `http://localhost:5173` | Frontend URL used in invitation and reset links |
| `ALLOW_SIGNUP` | `true` | `false` turns off `POST /auth/register` once companies are onboarded by hand |
| `EXPOSE_DEV_LINKS` | unset | `true` returns the forgot-password link in the API response. Local development only. |
| `TRUST_PROXY` | unset | `true` behind a reverse proxy so IPs in sessions and the log are the client's |
| `DB_MIGRATE_ON_START` | unset | `true` runs pending migrations when the API starts |
| `CORS_ORIGIN` | `http://localhost:5173` | Comma-separated list. Must be exact, since the browser sends the refresh cookie. |

## Running the tests

```bash
cd backend
npm test                     # unit tests (permission and scope rules)

# End-to-end tests need an empty PostgreSQL database. They drop and rebuild it.
docker compose exec db psql -U realsky -c "CREATE DATABASE realsky_test"
npm run test:e2e
```

`test/user-management.e2e-spec.ts` signs up a company, sets up a branch and two teams, invites a manager and two agents, and checks: agents see only their own customers and the manager only their team's; a manager can't create roles or invite an Owner; the Owner role can't be edited; the last Owner can't be suspended; suspension signs out at once; refresh tokens rotate and a reused one ends the session; lockout after 5 wrong passwords and unlock; admin reset links; deactivation with hand-over; and the activity log.

## Defaults chosen and what is still open

These were decided to get a working module and are easy to change:

- **Sign-in is by email and password.** Phone sign-in and SMS codes wait for an SMS provider ([open questions](open-questions.md)).
- **Invitation and reset links are shown to the admin** until an email or SMS sender exists. Adding one means calling it where `inviteUrl` and `resetUrl` are created in `users.service.ts` and `auth.service.ts`.
- **One company per user**, email unique across Real Estate Sky. A person who works for two companies needs two emails for now.
- **Customers are private to their owner** for agents (see the matrix). Some agencies share leads across a branch; a company can change that in its own roles.
- **Commission is one percentage per person.** Tiered or per-site commission belongs with the sales module.
- **Super admin** (Real Estate Sky staff across all companies) is not built. Companies are isolated by `company_id` in every query; PostgreSQL row-level security, described in [architecture](architecture.md#multi-tenancy-partly-built), is still planned as a backstop.
- **Two-factor sign-in and rate limiting** (`@nestjs/throttler`) are not built yet. Lockout covers password guessing per account.

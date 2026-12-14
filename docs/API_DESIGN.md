# ParcelPro - API Design

## 1. API Conventions

### 1.1 Base URLs
- Better Auth: `/api/auth/*` (Express, handled by Better Auth)
- App API: `/api/v1`
- Health: `/health`

### 1.2 Auth & Access
- Authentication: Better Auth session (cookie-based).
- Session check: server validates session on protected requests using Better Auth server API (`getSession`).
- Authorization: server-side role checks on every protected endpoint.
- Roles: `CUSTOMER`, `OPERATOR`, `ADMIN`.
- Suspended users cannot access protected resources.
- No email verification for MVP.

### 1.3 Common Rules
- Validate request body/params/query with Zod.
- Use shared TypeScript types/validation where practical.
- Return safe DTOs (do not expose raw DB docs for public endpoints).
- Pagination for list endpoints (`page`, `limit`).
- Basic rate limiting for auth, public tracking, and payment endpoints.

### 1.4 Standard Response
```json
{ "success": true, "message": "...", "data": {} }
```
Errors:
```json
{ "success": false, "message": "...", "error": { "code": "..." } }
```

## 2. Better Auth Endpoints (Built-in)

| Endpoint | Method | Access | Purpose |
|---|---|---:|---|
| `/api/auth/sign-up/email` | POST | Public | Customer signup (must force role CUSTOMER) |
| `/api/auth/sign-in/email` | POST | Public | Email/password login |
| `/api/auth/sign-out` | POST | Authenticated | Logout |
| `/api/auth/get-session` | GET | Authenticated | Current session |
| `/api/auth/request-password-reset` | POST | Public | Request email-based password reset |
| `/api/auth/reset-password` | POST | Public | Complete password reset |

**Note:** Public signup must not allow role/branchId/status override. Admin/operator accounts are created by admin (or seed script for first admin).

### 2.1 Implemented Auth & User Management Foundation (Current)

| Method | Path | Access | Description |
|---|---|---:|---|
| GET | `/api/v1/users/me` | Any active session | Current user profile |
| GET | `/api/v1/users` | ADMIN | Paginated user listing (`role`, `status`, `search`, `page`, `limit`) |
| POST | `/api/v1/users/staff` | ADMIN | Create OPERATOR account only (`name`, `email`, `password`, `phone`, `employeeId`, active `branchId`) |
| PATCH | `/api/v1/users/:id/status` | ADMIN | Suspend/activate a user |
| PATCH | `/api/v1/users/:id/branch` | ADMIN | Reassign an OPERATOR to another active branch (revokes existing sessions on change) |

Implementation notes:
- Better Auth user collection is extended with `role`, `phone`, `employeeId`, `branchId`, `status`.
- `role`, `status`, `employeeId`, `branchId` are server-owned (`input: false`).
- Public signup is forced to `CUSTOMER` + `ACTIVE`; privileged fields are rejected.
- Initial `ADMIN` is created exclusively via `seed-admin.ts`; `POST /api/v1/users/staff` rejects `ADMIN` and `CUSTOMER` roles and creates `OPERATOR` accounts only, enforcing `phone`, `employeeId`, active `branchId`, and unique operator phone.
- `PATCH /api/v1/users/:id/branch` validates `OPERATOR` role and active target branch; if `branchId` changes, existing Better Auth sessions for that operator are revoked so they must sign in again.
- Suspended users are rejected on protected routes and session creation.
- Password reset email is configurable through `RESEND_API_KEY` and `EMAIL_FROM` (not operational until configured).

### 2.2 Implemented Branch Management (Current)

| Method | Path | Access | Description |
|---|---|---:|---|
| GET | `/api/v1/branches` | Public | List active branches only |
| GET | `/api/v1/branches/:id` | Public | Get active branch details |
| GET | `/api/v1/branches/admin` | ADMIN | List all branches (including inactive, paginated `page`/`limit`) |
| GET | `/api/v1/branches/admin/:id` | ADMIN | Get any branch by id |
| POST | `/api/v1/branches` | ADMIN | Create branch |
| PATCH | `/api/v1/branches/:id` | ADMIN | Update branch information |
| PATCH | `/api/v1/branches/:id/status` | ADMIN | Activate/deactivate branch (`{ "isActive": boolean }`) |
| GET | `/api/v1/branches/my-assigned` | OPERATOR | Get operator's assigned branch (from session `branchId`) |

Implementation notes:
- Public endpoints never return inactive branches.
- `branchCode` is trimmed/normalized to uppercase and must be unique.
- Invalid MongoDB IDs return `400`; missing branches return `404`.
- Branches are never deleted (activate/deactivate only).
- Operator assigned-branch lookup uses server-side session `branchId`; client-supplied branch IDs are not trusted for operator scope.

## 3. Public Endpoints

### 3.1 Branches (implemented)
| Method | Path | Access | Description |
|---|---|---:|---|
| GET | `/api/v1/branches` | Public | List active branches only (public branch information) |
| GET | `/api/v1/branches/:id` | Public | Get active branch details (inactive/not found returns 404) |

> Note: implemented under `/api/v1/branches` (existing scaffold path). `/api/v1/public/branches` may be added later as an alias if needed.

### 3.2 Pricing Calculator
| Method | Path | Access | Description |
|---|---|---:|---|
| POST | `/api/v1/public/pricing/calculate` | Public | Calculate delivery charge |

**Request**
```json
{ "originBranchId": "...", "destinationBranchId": "...", "weightKg": 2.5 }
```
**Rules**
- Server loads active pricing config.
- Dhaka pricing applies when both districts are `Dhaka`.
- Same-branch booking is allowed.
- Returns server-calculated charge only.

### 3.3 Public Tracking
| Method | Path | Access | Description |
|---|---|---:|---|
| GET | `/api/v1/public/track/:trackingId` | Public | Track parcel by Tracking ID |

**Rules**
- Basic rate limiting.
- Safe response only: trackingId, parcel status, origin/destination branch info, booking/delivery/cancel timestamps as applicable, public timeline.
- Must not expose customer phone/email/street address, staff identities, or payment details.

## 4. Customer Endpoints (`/api/v1/customer`)

All `/api/v1/customer/*` endpoints require an active CUSTOMER session. Profile reads use the shared authenticated `/api/v1/users/me` endpoint.

### 4.1 Dashboard (implemented)
| Method | Path | Access | Description |
|---|---|---:|---|
| GET | `/api/v1/customer/dashboard` | CUSTOMER | Customer-scoped summary counts plus limited recent parcels/payments |

The customer is derived from the authenticated session. Counts are aggregated in MongoDB and only the five most recent parcels and payments are read, so the endpoint never loads a customer's full history into memory. Status buckets are non-overlapping:

- `inTransit`: `RECEIVED_AT_ORIGIN`, `DISPATCHED`
- `awaitingDelivery`: `RECEIVED_AT_DESTINATION`, `OUT_FOR_DELIVERY`, `DELIVERY_FAILED`
- `delivered`: `DELIVERED`
- `BOOKED` parcels count toward `totalParcels` but not toward either active bucket.

Recent parcels include a safe `id`, `trackingId`, `parcelStatus`, destination branch summary (`id`, `name`, `branchCode`, `district`, `area`), and `createdAt`. Recent payments include a safe `id`, `transactionId`, `amount`, `currency`, `status`, `paidAt`, and `createdAt`. No customer contact details, gateway secrets, or internal payment metadata are returned. The customer dashboard UI lives at `/customer`; the legacy `/customer/dashboard` path redirects to it.

### 4.2 Profile (implemented)
| Method | Path | Access | Description |
|---|---|---:|---|
| GET | `/api/v1/users/me` | Any active session | Get own safe profile (existing endpoint used by the customer profile page) |
| PATCH | `/api/v1/customer/me` | CUSTOMER | Update own name/phone |

`PATCH /api/v1/customer/me` accepts only `name` and `phone`. The customer is always derived from the authenticated session; the role is re-checked server-side. Requests containing any other key (`email`, `role`, `status`, `employeeId`, `branchId`, etc.) are rejected. Names are trimmed/normalized, phone numbers are normalized to `01XXXXXXXXX`, and empty or invalid values are rejected. Successful updates are recorded in Audit Logs with changed field names only. No customer account deletion.

### 4.3 Parcels (implemented - current paths)
| Method | Path | Access | Description |
|---|---|---:|---|
| POST | `/api/v1/parcels/quote` | Public (pricing estimate only) | Calculate delivery charge for active branches/weight (server-calculated) |
| POST | `/api/v1/parcels` | CUSTOMER | Book parcel (server validates, recalculates charge, generates tracking ID) |
| GET | `/api/v1/parcels/mine` | CUSTOMER | List own parcels (paginated `page`/`limit`) |
| GET | `/api/v1/parcels/:id` | CUSTOMER | Get own parcel details (ownership enforced) |
| PATCH | `/api/v1/parcels/:id` | CUSTOMER | Edit parcel before origin branch receipt (BOOKED only; recalculates charge) |
| POST | `/api/v1/parcels/:id/cancel` | CUSTOMER | Cancel before origin branch receipt (BOOKED only) |
| GET | `/api/v1/parcels/track/:trackingId` | Public | Public tracking lookup (safe DTO only; no private customer/staff/payment details) |

### 4.4 Operator Parcel Processing (implemented)
| Method | Path | Access | Description |
|---|---|---:|---|
| GET | `/api/v1/parcels/operator` | OPERATOR | List parcels relevant to operator's assigned branch (server session branchId). Supports `status`, `search`, `page`, `limit` query. |
| GET | `/api/v1/parcels/operator/:id` | OPERATOR | Get parcel detail + history for assigned-branch parcel only |
| POST | `/api/v1/parcels/operator/:id/receive-origin` | OPERATOR | Confirm origin receipt (BOOKED -> RECEIVED_AT_ORIGIN; prepaid must be PAID) |
| POST | `/api/v1/parcels/operator/:id/dispatch` | OPERATOR | Dispatch from origin/current branch (RECEIVED_AT_ORIGIN -> DISPATCHED; not for same-branch) |
| POST | `/api/v1/parcels/operator/:id/receive-destination` | OPERATOR | Confirm destination arrival (DISPATCHED -> RECEIVED_AT_DESTINATION) |
| POST | `/api/v1/parcels/operator/:id/out-for-delivery` | OPERATOR | Mark out for delivery (same-branch allows RECEIVED_AT_ORIGIN/DELIVERY_FAILED; interbranch allows RECEIVED_AT_DESTINATION/DELIVERY_FAILED; max 3 attempts) |
| POST | `/api/v1/parcels/operator/:id/deliver` | OPERATOR | Mark delivered (OUT_FOR_DELIVERY -> DELIVERED; COD requires sufficient collected amount) |
| POST | `/api/v1/parcels/operator/:id/fail-delivery` | OPERATOR | Record failed attempt (OUT_FOR_DELIVERY -> DELIVERY_FAILED; increments attempt count; max 3) |

### 4.5 Admin Failed-Delivery Handling (minimal, implemented)
| Method | Path | Access | Description |
|---|---|---:|---|
| GET | `/api/v1/parcels/admin/problems` | ADMIN | List failed-delivery/problem parcels for review (paginated `page`/`limit`) |
| GET | `/api/v1/parcels/admin/:id` | ADMIN | Get parcel + full tracking history for admin review |
| POST | `/api/v1/parcels/admin/:id/resolve` | ADMIN | Manual resolution: `action=CANCEL` or `action=RETURN_TO_BRANCH` (no automated return/refund) |

> Planned aliases/compatibility: `/api/v1/customer/parcels*` may be added during API consolidation.

**Booking request (example)**
```json
{
  "sender": { "name": "", "phone": "", "address": "", "district": "", "area": "" },
  "receiver": { "name": "", "phone": "", "address": "", "district": "", "area": "" },
  "originBranchId": "...",
  "destinationBranchId": "...",
  "category": "PARCEL",
  "description": "...",
  "weightKg": 1.5,
  "declaredValue": 0,
  "deliveryInstructions": "...",
  "paymentMode": "PREPAID",
  "codCollectionAmount": 0
}
```

**Server responsibilities**
- Validate active branches (same-branch allowed).
- Calculate delivery charge server-side and save it at booking.
- Generate unique Tracking ID immediately.
- Create initial tracking history record.
- For PREPAID: create pending payment state/deadline (24 hours). Prepaid must be paid before branch processing.
- For COD: set COD pending status; total collectible = delivery charge + applicable product collection amount.

### 4.3 Payments (implemented)
| Method | Path | Access | Description |
|---|---|---|---|
| POST | `/api/v1/payments/sslcommerz/initiate` | CUSTOMER | Start/retry prepaid payment for own parcel (rate-limited) |
| GET | `/api/v1/payments/mine` | CUSTOMER | View own payment history (paginated, optional `parcelId` filter) |
| GET | `/api/v1/payments/by-transaction/:transactionId` | CUSTOMER | Get verified payment + parcel status for a transaction |

**Payment history response**
- Scoped to the authenticated customer; a `parcelId` filter is validated and still scoped to that customer.
- Paginated with `page` (default `1`) and `limit` (default `20`, max `100`).
- Each payment includes a safe `id`, the `parcelId`, and the associated `trackingId` so the customer UI can link to the parcel detail page.
- Gateway secrets and internal metadata (`sessionKey`, `valId`, `gatewayResponse`, customer id) are never exposed.

**Initiate request**
```json
{ "parcelId": "..." }
```
**Server responsibilities**
- Owner check.
- Parcel must be PREPAID and not cancelled/delivered.
- Reject if pending payment expired (24 hours) unless a new pending payment flow is explicitly allowed by business rule (default: mark expired; customer/admin handles next step).
- Use server-calculated amount (integer BDT).
- Create unique `transactionId` and SSLCommerz session.
- Prevent duplicate active payments.

## 5. Payment Callback Endpoints (SSLCommerz)

| Method | Path | Access | Description |
|---|---|---:|---|
| POST | `/api/v1/payments/sslcommerz/success` | Gateway/Server | Success callback |
| POST | `/api/v1/payments/sslcommerz/fail` | Gateway/Server | Fail callback |
| POST | `/api/v1/payments/sslcommerz/cancel` | Gateway/Server | Cancel callback |
| POST | `/api/v1/payments/sslcommerz/ipn` | Gateway/Server | IPN callback |

**Server responsibilities**
- Verify payment on backend with SSLCommerz validation API.
- Match `transactionId`, amount, currency, parcel.
- Idempotent updates (safe for repeated callbacks).
- On valid payment: mark payment PAID and parcel prepaid status PAID.
- Do not mark paid from frontend redirect alone.

## 6. Operator Endpoints (`/api/v1/operator`)

All require active OPERATOR session. Operator must belong to one branch and can access only assigned-branch parcels.

### 6.1 Dashboard overview (implemented)

| Method | Path | Access | Description |
|---|---|---:|---|
| GET | `/api/v1/operator/dashboard` | OPERATOR | Branch-scoped operational overview: six summary counts, prioritized action queue, and recent branch tracking activity |

The operator and assigned branch are always derived from the authenticated server session (`user.branchId`); no branch id is accepted from the client. Operators without a valid assignment receive `200` with `hasAssignedBranch: false`, zero counts, and empty lists so the UI can render a clear "no branch assigned" state.

Counts are produced by one MongoDB aggregation over parcels related to the assigned branch. Buckets are mutually exclusive (each parcel has one current status):

- `awaitingOriginReceipt`: `BOOKED` at the assigned origin branch
- `readyForDispatch`: `RECEIVED_AT_ORIGIN` at origin/current, excluding same-branch parcels (no interbranch dispatch needed)
- `awaitingDestinationReceipt`: `DISPATCHED` toward the assigned destination
- `outForDelivery`: `OUT_FOR_DELIVERY` at the assigned destination
- `failedDeliveries`: `DELIVERY_FAILED` held at the assigned destination
- `deliveredToday`: `DELIVERED` at the assigned destination since the start of the server day

The response also includes:

- `actionQueue`: up to 8 parcels ordered by urgency (failed delivery, booked, incoming arrival, ready to dispatch, at destination, out for delivery), with tracking id, status, origin/destination branch references, booking date, attempt count, and the next operator action. Failed parcels at the 3-attempt limit are flagged `requiresAdminReview` with no operator action.
- `recentActivity`: the 10 newest tracking-history events recorded for the assigned branch, with tracking id, status, location, and timestamp.

All reads use explicit field projections. No sender/receiver contact details, customer identifiers, payment fields, internal tracking notes, or unrelated branch records are returned. The endpoint performs no status transitions and preserves the existing operator workflow and audit behavior.

### 6.2 Planned operator parcel aliases

The implemented parcel workflow currently lives under `/api/v1/parcels/operator` (see §4.4). The paths below remain planned compatibility aliases under `/api/v1/operator`; they are listed for target API shape only.

| Method | Path | Access | Description |
|---|---|---:|---|
| GET | `/api/v1/operator/me` | OPERATOR | Own profile + assigned branch |
| GET | `/api/v1/operator/parcels` | OPERATOR | List assigned-branch parcels |
| GET | `/api/v1/operator/parcels/:id` | OPERATOR | Get assigned-branch parcel detail |
| POST | `/api/v1/operator/parcels/:id/receive` | OPERATOR | Receive parcel at origin branch |
| POST | `/api/v1/operator/parcels/:id/dispatch` | OPERATOR | Dispatch parcel |
| POST | `/api/v1/operator/parcels/:id/deliver` | OPERATOR | Mark delivered |
| POST | `/api/v1/operator/parcels/:id/fail-delivery` | OPERATOR | Record failed delivery attempt |

**Action body (simple)**
```json
{ "note": "optional", "location": "optional" }
```
**Deliver (COD) body**
```json
{ "codCollectedAmount": 500, "note": "optional" }
```

**Server responsibilities**
- Enforce branch-scope and allowed status transitions.
- PREPAID must be paid before branch processing/receive/dispatch.
- Max 3 delivery attempts.
- COD delivery requires recorded sufficient collected amount (`deliveryCharge + applicable product collection amount`).
- Every action appends a tracking history record.

## 7. Admin Endpoints (`/api/v1/admin`)

All require active ADMIN session.

### 7.1 Users / Operators (implemented under `/api/v1/users`; `/api/v1/admin/*` aliases pending)
| Method | Path | Access | Description | Status |
|---|---|---:|---|---|
| GET | `/api/v1/users` | ADMIN | List users (paginated, filterable by `role`, `status`, `search`) | Implemented |
| GET | `/api/v1/users/export` | ADMIN | CSV export of the filtered user list (no pagination) | Implemented |
| POST | `/api/v1/users/staff` | ADMIN | Create operator (`employeeId`, `phone`, active `branchId` required; `OPERATOR` only) | Implemented |
| PATCH | `/api/v1/users/:id/status` | ADMIN | Suspend/activate user | Implemented |
| PATCH | `/api/v1/users/:id/branch` | ADMIN | Change operator branch assignment (revokes sessions on change) | Implemented |
| POST | `/api/v1/admin/admins` | ADMIN | Create admin | Not permitted (initial ADMIN via `seed-admin.ts` only) |

### 7.2 Branches (implemented; current paths)
| Method | Path | Access | Description |
|---|---|---:|---|
| GET | `/api/v1/branches/admin` | ADMIN | List all branches (including inactive, paginated `page`/`limit`) |
| GET | `/api/v1/branches/admin/:id` | ADMIN | Get branch details |
| POST | `/api/v1/branches` | ADMIN | Create branch |
| PATCH | `/api/v1/branches/:id` | ADMIN | Update branch |
| PATCH | `/api/v1/branches/:id/status` | ADMIN | Activate/deactivate branch |

> Planned alias: same capabilities may also be exposed under `/api/v1/admin/branches` during admin module consolidation.

### 7.3 Parcels / Payments / Stats
| Method | Path | Access | Description | Status |
|---|---|---:|---|---|
| GET | `/api/v1/admin/parcels` | ADMIN | List all parcels (paginated, newest first, filterable by `search`, `parcelStatus`, `paymentMode`, `paymentStatus`, `from`, `to`; safe DTOs without customer/receiver PII) | Implemented |
| GET | `/api/v1/admin/parcels/:id` | ADMIN | Complete safe parcel detail for administrative review: customer summary, sender/receiver contacts, branch routing, payment summary and sanitized gateway transactions, chronological tracking history, failure state, and allowed resolution actions | Implemented |
| GET | `/api/v1/admin/dashboard` | ADMIN | Aggregated parcel/payment/operations stats plus five safe recent parcels, payments, and audit events | Implemented |
| GET | `/api/v1/admin/stats` | ADMIN | Dashboard statistics via MongoDB aggregation (users, branches, parcels, parcel-level payment counts/COD sum; `gatewayPaymentsAvailable: false`) | Implemented |
| GET | `/api/v1/parcels/admin/problems` | ADMIN | List failed-delivery/problem parcels for review (paginated `page`/`limit`) | Implemented |
| GET | `/api/v1/parcels/admin/:id` | ADMIN | Get parcel + full tracking history for admin review | Implemented |
| POST | `/api/v1/parcels/admin/:id/resolve` | ADMIN | Manual resolution (`CANCEL` or `RETURN_TO_BRANCH`) | Implemented |
| GET | `/api/v1/admin/payments` | ADMIN | List gateway payments (safe DTOs, paginated) | Implemented |
| GET | `/api/v1/admin/parcels/export` | ADMIN | Streamed CSV export using the list filters (no pagination) | Implemented |
| GET | `/api/v1/admin/payments/export` | ADMIN | Streamed CSV export using the list filters (no pagination) | Implemented |

> CSV exports are generated in batches, include only the columns needed for reporting, and neutralize spreadsheet formula prefixes (`=`, `+`, `-`, `@`) before serialization.

`GET /api/v1/admin/dashboard` is the primary ADMIN overview. Users, branches, and payment totals are aggregated in MongoDB; only the five most recent parcels, payments, and audit events are read. Parcel buckets are exhaustive and non-overlapping:

- `booked`: `BOOKED`
- `inTransit`: `RECEIVED_AT_ORIGIN`, `DISPATCHED`
- `awaitingDelivery`: `RECEIVED_AT_DESTINATION`, `OUT_FOR_DELIVERY`
- `delivered`: `DELIVERED`
- `failed`: `DELIVERY_FAILED`
- `cancelled`: `CANCELLED`

`payments.successfulAmount` sums `amount` for `PAID` gateway payments, while `pending` counts `INITIATED`/`PENDING` and `failed` counts `FAILED`/`CANCELLED`/`EXPIRED`. `operations` reports non-suspended CUSTOMER/OPERATOR accounts and active branches. Recent parcels return safe `id`, `trackingId`, customer name, status, origin/destination branch summaries, and `createdAt`; recent payments return `id`, `transactionId`, `amount`, `currency`, `paymentMethod`, `status`, `paidAt`, and `createdAt`; recent audit events return actor name/role, action, entity, description, and `createdAt`. No passwords, sessions, contact details, gateway secrets, payment metadata, IP addresses, or audit metadata are exposed. The admin dashboard UI lives at `/admin`; the legacy `/admin/dashboard` path redirects to it.

`GET /api/v1/admin/parcels/:id` returns the admin parcel-detail view used by `/admin/parcels/[id]`. Every collection is read with an explicit projection. The response contains the parcel (tracking, status, category, weight, declared value, charges, COD amount, payer state, timestamps), sender/receiver contacts, customer account summary, origin/destination/current branch summaries, resolution metadata, a delivery-failure summary, a payment summary plus up to 20 sanitized gateway transactions, and the full chronological tracking history with branch and actor context. Payment `sessionKey`, `valId`, `gatewayResponse`, `gatewayTransactionId`, `parcelSyncedAt`, and all account password/session data are excluded. `actions.canCancel`/`actions.canReturnToBranch` mirror the existing resolution rules; the detail page calls the existing `POST /api/v1/parcels/admin/:id/resolve` endpoint and never introduces new status transitions.

### 7.4 Pricing
| Method | Path | Access | Description |
|---|---|---:|---|
| GET | `/api/v1/admin/pricing` | ADMIN | Get active pricing config |
| PATCH | `/api/v1/admin/pricing` | ADMIN | Update pricing config |

### 7.5 Audit Logs
| Method | Path | Access | Description |
|---|---|---:|---|
| GET | `/api/v1/admin/audit-logs` | ADMIN | List append-only audit records (paginated; filters: `search`, `actor`, `action`, `entityType`, `entityId`, `from`, `to`) |

> Audit logs are written only by the server for important mutations. There are no create, update, or delete endpoints. Metadata is flat and sanitized; secrets, tokens, session identifiers, raw request bodies, and gateway credentials are never stored.

## 8. Implementation Status Notes

Implemented:
- Branch public reads and admin management (`/api/v1/branches*`), including paginated `/api/v1/branches/admin`.
- Auth foundation (Better Auth `/api/auth/*`), role/status/branch management (`/api/v1/users*`), and customer self-service profile updates (`PATCH /api/v1/customer/me`).
- Parcel booking, quote, public tracking, customer/operator/admin workflows (`/api/v1/parcels*`), including paginated list endpoints (`mine`, `operator`, `admin/problems`).
- Admin stats, parcel oversight, payment oversight (`/api/v1/admin/payments`), pricing configuration (`/api/v1/admin/*`), and read-only audit logs (`/api/v1/admin/audit-logs`).
- SSLCommerz sandbox payment initiation, callback, IPN, and server-side validation (`/api/v1/payments/*`).
- Security middleware: Helmet headers, CORS with credentials, and rate limiting on `/api/auth/*`, `/api/v1/parcels/track/:trackingId`, and `/api/v1/payments/sslcommerz/initiate`.

### Sandbox Smoke-Test Procedure (Manual)
1. Configure `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`, `SSLCOMMERZ_IS_SANDBOX=true`, and `APP_URL` in `apps/api/.env`.
2. Start API (`pnpm dev:api`) and Web (`pnpm dev:web`).
3. Sign in as a `CUSTOMER`, book a `PREPAID` parcel, and click **Pay Now** on `/my-parcels` or `/my-parcels/[id]`.
4. Complete a test payment on the SSLCommerz sandbox page.
5. Confirm redirect to `/payment/success?tran_id=...` displays `Payment Verified` and `Parcel Payment Status: PAID`.
6. Confirm an `OPERATOR` at the origin branch can now receive the parcel (`receive-origin`), and `/admin/payments` lists the `PAID` transaction.

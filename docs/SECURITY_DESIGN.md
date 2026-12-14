# ParcelPro - Security Design

## 1. Security Goals

- Keep the system simple and safe.
- Enforce server-side authentication and authorization.
- Protect customer, parcel, and payment data.
- Verify payments on backend.
- Keep tracking history and audit logs trustworthy.

## 2. Authentication (Better Auth)

### 2.1 Confirmed Decisions
- Better Auth hosted in Express backend.
- Official Better Auth MongoDB adapter.
- Next.js uses Better Auth client.
- Email/password authentication.
- No email verification for MVP.
- Email-based password reset.
- Public signup creates CUSTOMER only.
- First ADMIN is created by seed script (`seed-admin.ts`).
- Admin creates OPERATOR accounts via `POST /api/v1/users/staff` (rejects `ADMIN` and `CUSTOMER` roles).
- No custom password/session system.

### 2.2 Implementation Rules
- Mount Better Auth handler in Express (`/api/auth/*`), before `express.json()`.
- Use Better Auth server-side session check on protected requests (`getSession` with request headers).
- Better Auth user IDs are strings; app stores them as `authUserId`.
- Extend Better Auth user with app fields: `role`, `phone`, `employeeId`, `branchId`, `status`.
- Public signup must reject role/branch/status overrides and always create CUSTOMER.

### 2.3 Implemented Auth Foundation
- Better Auth uses the official MongoDB adapter and reuses the existing Mongoose connection.
- The adapter runs without the transaction-enabled `client` option so the same configuration works on standalone local MongoDB and Atlas.
- `role`, `status`, `employeeId`, and `branchId` are server-owned Better Auth fields (`input: false`).
- A database hook forces every public signup to `CUSTOMER` + `ACTIVE` and clears staff fields.
- A session-creation hook rejects suspended users.
- Protected middleware: `requireAuth` verifies the session and blocks `SUSPENDED`; `requireRole` checks the role from the database-backed session.
- Admin-only endpoints use the same middleware; no role is ever accepted from the client.
- The first ADMIN is created by a manual seed script reading environment variables.
- Password reset is wired to a configurable Resend integration (`RESEND_API_KEY`, `EMAIL_FROM`). Until configured, development logs the reset link instead of sending email.

### 2.4 Session / Access Rules
- Protected endpoints require valid session.
- Suspended users cannot access protected resources.
- Server checks user status on every protected request.
- Logout/session clearing uses Better Auth built-in flow.

## 3. Authorization (RBAC)

### 3.1 Roles
- `CUSTOMER`
- `OPERATOR`
- `ADMIN`

### 3.2 Core Rules
- Every permission is checked on the server.
- CUSTOMER can access only own profile/parcels/payments.
- OPERATOR belongs to exactly one branch and can access only assigned-branch parcels.
- ADMIN can manage users/operators/branches/parcels/payments/pricing/stats.
- Deny by default for protected routes.

### 3.3 Permission Summary

| Action | CUSTOMER | OPERATOR | ADMIN | Public |
|---|---:|---:|---:|---:|
| Public signup/login | Yes | No (admin-created) | No (admin-created/seed) | Yes |
| View active branches | Yes | Yes | Yes | Yes |
| Create/update/activate/deactivate branches | No | No | Yes | No |
| View assigned branch only | No | Yes (own assignment) | Yes (admin endpoints) | No |
| Manage own profile | Yes | Own only | Yes | No |
| Book/view own parcels | Yes | No | View all | No |
| Pay own prepaid parcel | Yes | No | No | No |
| Cancel before origin receipt (own parcel) | Yes | No | Yes (eligible parcels before delivery) | No |
| Receive/dispatch/deliver/fail (branch-scoped) | No | Yes (future parcel module) | Yes | No |
| Manage users/pricing | No | No | Yes | No |
| View all payments/stats/exports | No | No | Yes | No |

## 4. Branch Access Control

- Operator must have `branchId`.
- Admin can list users (`GET /api/v1/users`) and reassign an operator to another active branch (`PATCH /api/v1/users/:id/branch`).
- Reassigning an operator's branch revokes all existing Better Auth sessions for that operator when `branchId` changes, forcing re-authentication with the updated branch context.
- Public branch reads expose **active branches only**.
- Admin branch management endpoints require active ADMIN session.
- Operator assigned-branch endpoint (`GET /api/v1/branches/my-assigned`) reads `branchId` from the server-side session and returns only that branch.
- Operator dashboard (`GET /api/v1/operator/dashboard`) also derives the branch exclusively from the server session. It returns only branch-scoped aggregate counts, a limited action queue, and recent branch tracking activity. Parcel queries use explicit projections and never expose sender/receiver contacts, customer identifiers, payment data, or internal tracking notes. The dashboard page reads branch details from the existing assigned-branch endpoint rather than accepting a client branch id.
- Do not trust branchId from operator client input (no client branch selector/parameter is used for operator branch access).
- Future operator parcel queries/actions must be filtered by assigned branch.
- Action-level checks (planned for parcel module):
  - Origin receive/dispatch: origin branch operator.
  - Destination receive/out-for-delivery/deliver/fail: destination branch operator.

## 5. Data Privacy

### 5.1 Public Tracking
Public tracking shows safe parcel status and branch information only.

Public timeline notes are generated from a fixed status allowlist. Raw `tracking_histories.note` values are never returned, because they may contain operator failure reasons or admin resolution notes.

Public tracking must never expose:
- Customer phone numbers
- Customer email addresses
- Street addresses
- Staff identities
- Payment details

### 5.2 Internal Data & Admin Views
- Internal operator notes remain private.
- Staff identity fields (`actorUserId`, role details) are internal only.
- Use separate response DTOs for public/customer/operator/admin views.
- `GET /api/v1/admin/stats` returns aggregate counts and COD totals only (no customer personal information).
- `GET /api/v1/admin/dashboard` returns MongoDB-aggregated parcel, payment, and operations counts plus five recent parcels/payments/audit events. Recent queries use explicit safe projections and never expose passwords, sessions, contact details, gateway secrets, payment internals, IP addresses, or audit metadata.
- `GET /api/v1/admin/parcels` returns safe operational parcel DTOs only (no sender/receiver phone, email, or street address, and no internal cancellation/instruction notes).
- `GET /api/v1/admin/parcels/:id` is ADMIN-only and uses explicit projections. It may show sender/receiver contacts and the booking customer's name/email/phone for operational review, but never exposes passwords, sessions, gateway session keys, validation IDs, raw gateway responses, gateway-internal transaction IDs, or payment-sync internals. The admin detail UI calls the existing failed-parcel resolution endpoint; those actions remain audit-logged.
- CSV exports are ADMIN-only, use the same filters as their list endpoints, exclude passwords/tokens/session data, and prefix cells beginning with `=`, `+`, `-`, or `@` to prevent spreadsheet formula injection.

## 6. Payment Security (SSLCommerz)

### 6.1 Confirmed Decisions
- SSLCommerz sandbox initially.
- PREPAID and COD.
- No partial payments.
- Manual refunds only.
- No additional COD surcharge.
- Verify payment on backend.

### 6.2 Prepaid Rules
- Server calculates delivery charge and saves it at booking.
- Prepaid must be paid before branch processing.
- Pending payment expires after 24 hours.
- Payment initiation uses server-calculated amount (integer BDT).
- Create unique `transactionId` for each payment attempt.

### 6.3 Backend Verification
- Do not trust frontend success redirect.
- Verify SSLCommerz payment on backend (validation API).
- Match transactionId, amount, currency, and parcel.
- Mark paid only after successful backend verification.
- Make callbacks/IPN idempotent to prevent duplicate processing/repeated callbacks.

### 6.4 COD Rules
- COD collection includes delivery charge and applicable product collection amount.
- COD delivery cannot be completed unless collected amount is recorded and sufficient.
- Store collected amount in parcel/payment record as applicable.

## 7. Input Validation & Basic Hardening

- Zod validation for body/params/query.
- Validate ObjectIds, enums, phone, weight (max 30 kg), and amounts (integer BDT).
- Do not pass raw user query objects directly to MongoDB.
- Use explicit field mapping to prevent mass assignment (role/status/branchId cannot be set by public users).
- Customer profile updates (`PATCH /api/v1/customer/me`) accept only `name` and `phone`. The user id comes from the authenticated session, the role is re-checked in the database, and any other key (including `email`, `role`, `status`, `employeeId`, or `branchId`) is rejected. Email changes use a separate flow and are read-only on the profile page.
- Customer profile updates are audited with changed field names only; updated name/phone values are not written to audit metadata.
- Basic rate limiting (implemented with `express-rate-limit`):
  - auth endpoints (`/api/auth/*`, skipping passive `GET /get-session`, configurable via `AUTH_RATE_LIMIT_*`)
  - public tracking endpoint (`/api/v1/parcels/track/:trackingId`, configurable via `TRACK_RATE_LIMIT_*`)
  - payment initiation/callback endpoints (pending SSLCommerz phase)
- CORS allowlist for frontend origin (implemented).
- Helmet security headers (implemented in `app.ts`, CSP disabled for JSON API, `crossOriginResourcePolicy: "cross-origin"`).
- Proxy support configurable via `TRUST_PROXY`.
- Centralized error handling (no stack traces in production).

## 8. Audit & Tracking Integrity

- `tracking_histories` are append-only (never edited/deleted).
- Every parcel movement creates a tracking history record.
- `audit_logs` are append-only and written only by the server for important administrative and operational actions.
- There are no public create/update/delete audit endpoints; only ADMIN can list audit records via `GET /api/v1/admin/audit-logs`.
- Audit metadata is flat and allow-listed. Passwords, tokens, cookies, session IDs, gateway secrets, payment credentials, raw request bodies, and nested objects are never stored.
- IP addresses are stored only when Express reports a syntactically valid IP.
- **Audit-write failure policy:** critical mutations write their audit record before returning success. If the audit write fails, the API returns `500` instead of a silent success. The business change may already have been applied, so the error message asks the caller to verify current state before retrying. Payment gateway callbacks remain idempotent and use an internal `eventKey` so retries do not create duplicate audit rows.

## 9. Data & Environment

- MongoDB Atlas in production.
- Local MongoDB in development.
- Store secrets in environment variables (`.env` not committed).
- `BETTER_AUTH_SECRET` must be at least 32 characters.
- CORS uses an explicit `CLIENT_ORIGIN` allowlist with credentials enabled; Better Auth uses the same values as trusted origins.
- UTC storage; Asia/Dhaka display.
- No file uploads.
- No SMS/email notifications except the configured password reset email.

## 10. Booking/Pricing Security Notes (Implemented)

- Customer booking endpoints require authenticated CUSTOMER session (`/api/v1/parcels`, `/mine`, `/:id`, `/:id/cancel`).
- `customerId` is taken from server session; frontend-supplied customerId/role is ignored.
- Delivery charge is recalculated on backend from active branches + weight; frontend quote is informational only.
- Customers can only read/update/cancel their own parcels (ownership checked by session user id).
- Customer dashboard summaries (`GET /api/v1/customer/dashboard`) are scoped by the session `customerId`; only aggregated counts and a limited safe slice of recent records are returned, with no other-customer data, contact details, or gateway/payment internals.
- Edit/cancel allowed only when parcel status is `BOOKED`.
- Branches must be active at booking/edit time; invalid IDs rejected.
- Tracking IDs are unique and generated server-side.

## 10.1 Processing/Tracking Security Notes (Implemented)

- Operator parcel endpoints require authenticated OPERATOR session; admin resolution endpoints require ADMIN.
- Operator branch scope is derived only from server session `user.branchId`; frontend/query/body branch IDs are never trusted.
- Operator list/detail/transition queries are constrained to parcels related to assigned branch (origin/destination/current as applicable) and each transition validates branch ownership.
- State transitions are validated server-side against approved workflow; invalid transitions return 400/409.
- PREPAID parcels cannot be received/processed at origin unless `paymentStatus === PAID`. Unpaid PREPAID bookings past `paymentDeadlineAt` are blocked; server marks them `EXPIRED` on access (lazy check, no background job).
- COD delivery completion requires `codCollectedAmount` integer >= `totalPayable`; server stores collected amount and marks `COD_COLLECTED`.
- Failed delivery increments `deliveryAttemptCount` atomically and rejects attempts beyond 3.
- Status-update/history-insert consistency: service uses atomic status guards and compensating rollback if history append fails (standalone MongoDB compatible; no transactions assumed).
- Public tracking endpoint returns a safe DTO only (trackingId/status/category/paymentMode/branch name+district+area/timestamps/public timeline). It never returns customer phone/email/full addresses, account IDs, staff details, internal notes, or payment transaction details.
- Public timeline events expose only `status`, a status-derived safe `note` label, `location`, and `timestamp`. The stored `note` field is internal-only and is never serialized publicly.
- Tracking history is append-only in normal operations; only backend service actions create entries.

## 11. Simple Testing Checklist

- Auth: public signup creates CUSTOMER only; suspended user blocked.
- RBAC: customer/operator/admin access boundaries.
- Branch scope: operator cannot access other branch parcels.
- Pricing: Dhaka/other route and partial-kg calculation.
- Workflow: no branch processing before prepaid paid; max 3 delivery attempts.
- Payments: backend verification required; duplicate callback does not double-mark paid.
- Tracking: public response has no customer contact/staff/payment data.

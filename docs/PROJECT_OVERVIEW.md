# ParcelPro - Project Overview

## 1. Project Summary

**Project:** ParcelPro  
**Client (fictional):** Bangla Express Courier Ltd.  
**Purpose:** Production-quality full-stack courier management platform for booking, routing, tracking, collecting payment for, and administering parcel deliveries across branches.

This document reflects the requirements provided by the product brief and the current repository state (planning complete; pnpm workspaces and the Better Auth authentication foundation implemented).

## 2. Current Repository State (Observed)

- Workspace is **not a git repository**.
- pnpm workspace layout exists:
  - `apps/web/` - Next.js 16.5.0 (App Router) + React 19 + TypeScript + Tailwind CSS 4.
  - `apps/api/` - Express 5 + TypeScript (ESM) + Mongoose 9 + Better Auth.
  - `packages/shared-types/` and `packages/shared-validation/` - minimal shared packages.
- Implemented frontend (current):
  - shadcn/ui configured in `apps/web` (Tailwind v4 CSS variables, `components.json`, `src/lib/utils.ts`, reusable UI primitives).
  - Public landing page (`/`) with navbar, hero tracking input, Why Choose ParcelPro, How It Works, Our Services, call-to-action, and footer.
  - Auth pages: `/register`, `/login`, `/forgot-password`, `/reset-password`.
  - Tracking ID input has basic empty-field validation; parcel tracking lookup/API integration is pending (no fake tracking results).
- Implemented authentication foundation:
  - Better Auth email/password with official MongoDB adapter.
  - Roles `CUSTOMER`, `OPERATOR`, `ADMIN`; status `ACTIVE`, `SUSPENDED`.
  - Public signup always creates an ACTIVE CUSTOMER.
  - First ADMIN created by an idempotent seed script.
  - Admin-only staff creation and suspend/activate endpoints.
  - Protected route middleware rejects unauthenticated and suspended users.
  - Configurable password-reset email (Resend) with console fallback in development.
- Branch API exists (`GET /api/v1/branches`, `GET /api/v1/branches/:id` public; `POST /api/v1/branches` ADMIN-only).
- Parcel, payment, tracking, and full dashboard features are not implemented yet.

## 3. Project Objectives

### Confirmed Objectives
- Deliver a production-quality platform for Bangla Express Courier Ltd. covering public, customer, operator, and admin workflows.
- Support end-to-end parcel lifecycle management: booking, branch handoff, delivery attempts, completion/failure/cancellation, and tracking.
- Support prepaid (online) and cash-on-delivery (COD) payment flows.
- Enforce strict role-based and branch-scoped access control on the server.
- Provide a maintainable, secure, auditable foundation (immutable tracking history, verified payments, validated inputs).

### Recommended Objectives (Non-binding)
- Design for operational correctness first (idempotency, auditability, race-condition safety) over feature breadth.
- Keep the architecture simple and modular so new branch/parcel/payment rules can be added without rewrites.
- Make business rules (pricing, cancellable statuses) configurable and testable.

## 4. User Roles and Access Model

| Role | Account Creation | Scope | Primary Capabilities |
|---|---|---|---|
| Public Visitor (unauthenticated) | N/A | Public data only | View landing page, view branches, calculate delivery fee, track parcel by Tracking ID |
| CUSTOMER | Public self-registration only | Own profile and own parcels/payments only | Register/login, manage profile, book parcels, choose origin/destination branch, choose prepaid/COD, view own parcels, track own parcels, pay pending prepaid bookings, view payment history, cancel eligible bookings |
| OPERATOR | Created by Admin | Exactly one assigned branch; parcels related to that branch only | Login, receive/dispatch/deliver parcels for assigned branch, record failed delivery and retry attempts, record COD collection |
| ADMIN | Created by Admin (bootstrap strategy required; see Open Questions) | System-wide | Manage users, manage operators and branch assignments, manage branches, view all parcels, view all payments, view business statistics |

### Role Rules (Confirmed)
- Only customers can register publicly.
- Operators and Admin accounts are created by Admin.
- Each operator belongs to exactly one branch.
- Operators cannot access another branch's parcels.
- Customers cannot access another customer's parcels.
- Suspended users must immediately lose access.
- Every permission must be checked on the server.

## 5. Core Features

### 5.1 Public Features
- Landing page (company/service overview, CTA to track/book/login). **Implemented (static UI):** hero, tracking ID input (UI validation only), Why Choose ParcelPro, How It Works, Our Services, CTA, footer.
- Public branch listing (safe fields only). **Planned.**
- Delivery fee calculator (origin/destination/weight/category inputs as needed by pricing rules). **Planned.**
- Public parcel tracking by Tracking ID (safe tracking timeline only). **Planned** (tracking backend/route integration pending).

### 5.2 Customer Features
- Registration and login (Better Auth).
- Profile management (name, phone, address defaults as allowed).
- Parcel booking:
  - Sender/receiver contact + address details.
  - Origin and destination branch selection.
  - Parcel details (category, description, weight, declared value, delivery instructions).
  - Payment mode: Prepaid or COD.
  - Delivery charge/total payable calculated server-side.
- Parcel list/detail (own parcels only) with status and tracking history.
- Pay pending prepaid bookings (initiate SSLCommerz session, return to app, verify status).
- Payment history (own payments only).
- Cancel eligible booking (only before origin branch receives parcel).

### 5.3 Operator Features
- Operator dashboard scoped to assigned branch.
- Parcel queue views for branch-related parcels (incoming/origin/destination/current-branch contexts as defined in workflow).
- Status actions permitted by workflow (receive, dispatch, out-for-delivery, deliver, fail attempt, return-to-branch, etc. - exact set defined in workflow doc).
- Record delivery failure reason/notes and retry attempts.
- Record COD collection (amount collected, time, collector) before/at delivery completion per rule.

### 5.4 Admin Features
- User management (list/search/filter, view, suspend/activate, role management rules).
- Operator management (create operator, assign/change branch, suspend).
- Branch management (create/update/list/disable branches).
- Global parcel visibility and operational oversight.
- Payment visibility (including gateway verification state).
- Business statistics (bookings, deliveries, failures, COD collected, prepaid revenue, branch throughput; exact KPIs to be finalized).

## 6. Functional Requirements

### 6.1 Authentication & Account Management
- **FR-AUTH-01 (Confirmed):** Better Auth is used for authentication, hosted in the Express backend.
- **FR-AUTH-02 (Confirmed):** MongoDB adapter is used for Better Auth storage.
- **FR-AUTH-03 (Confirmed):** Next.js uses Better Auth client.
- **FR-AUTH-04 (Confirmed):** Application profile data is associated with Better Auth user IDs.
- **FR-AUTH-05 (Confirmed):** Role-based authorization is enforced by Express.
- **FR-AUTH-06 (Confirmed):** Session validation happens on protected requests.
- **FR-AUTH-07 (Confirmed):** Public signup creates CUSTOMER accounts only.
- **FR-AUTH-08 (Confirmed):** Admin creates OPERATOR and ADMIN accounts.
- **FR-AUTH-09 (Confirmed):** Suspended users must immediately lose access.
- **FR-AUTH-10 (Recommended):** Support session revocation/listing for admin security actions.
- **FR-AUTH-11 (Recommended):** Enforce password policy, email normalization, and optional email verification before sensitive actions (policy choice required).

### 6.2 Branch Management
- **FR-BR-01 (Confirmed):** Admin can manage branches.
- **FR-BR-02 (Confirmed):** Public can view branches.
- **FR-BR-03 (Recommended):** Branch has active/inactive status; inactive branches cannot be selected for new bookings but remain for historical parcels.
- **FR-BR-04 (Recommended):** `branchCode` is unique, immutable-ish, and human-readable.

### 6.3 Parcel Booking & Management
- **FR-PARCEL-01 (Confirmed):** Customer can book parcels.
- **FR-PARCEL-02 (Confirmed):** Customer chooses origin and destination branches.
- **FR-PARCEL-03 (Confirmed):** Customer chooses prepaid or COD.
- **FR-PARCEL-04 (Confirmed):** System stores sender/receiver contact+address, parcel details, pricing, statuses.
- **FR-PARCEL-05 (Confirmed):** Customer can view personal parcels.
- **FR-PARCEL-06 (Recommended):** Tracking ID is generated server-side, unique, and non-guessable enough for public lookup UX (but not a secret).
- **FR-PARCEL-07 (Recommended):** Delivery charge and total payable are calculated server-side from configurable pricing rules; client-provided amounts are ignored.
- **FR-PARCEL-08 (Recommended):** Booking creates initial tracking history entry atomically.

### 6.4 Parcel Workflow & Tracking
- **FR-TRACK-01 (Confirmed):** Every parcel movement must create a history record.
- **FR-TRACK-02 (Confirmed):** Tracking histories must never be edited or deleted.
- **FR-TRACK-03 (Confirmed):** Record date, time, location, and person performing the action.
- **FR-TRACK-04 (Confirmed):** Public tracking by Tracking ID is available.
- **FR-TRACK-05 (Recommended):** Tracking history records include status, branch/location, actor role/id (internal), note/failure reason, and timestamp.
- **FR-TRACK-06 (Recommended):** Parcel status updates and tracking-history inserts occur in a single transaction.

### 6.5 Pricing
- **FR-PRICE-01 (Confirmed):** Dhaka to Dhaka, up to 1 kg: ৳60.
- **FR-PRICE-02 (Confirmed):** Outside Dhaka on either end, up to 1 kg: ৳120.
- **FR-PRICE-03 (Confirmed):** Every additional kg or partial kg: +৳20.
- **FR-PRICE-04 (Confirmed):** Pricing rules must be configurable.
- **FR-PRICE-05 (Recommended):** Store pricing rule/version snapshot on parcel for auditability (so historical parcels keep original charge).

### 6.6 Payments (SSLCommerz)
- **FR-PAY-01 (Confirmed):** Prepaid: customer pays delivery charge online.
- **FR-PAY-02 (Confirmed):** COD: receiver pays at delivery.
- **FR-PAY-03 (Confirmed):** COD delivery cannot be completed unless collected amount is recorded and sufficient.
- **FR-PAY-04 (Confirmed):** SSLCommerz payment must be verified server-side.
- **FR-PAY-05 (Confirmed):** Prevent duplicate payments and repeated callbacks.
- **FR-PAY-06 (Confirmed):** Allow customers to complete pending payments later.
- **FR-PAY-07 (Recommended):** Use SSLCommerz sandbox first; store gateway transaction/validation IDs and raw verification response (sanitized).
- **FR-PAY-08 (Recommended):** Payment initiation and callback/IPN handlers must be idempotent and concurrency-safe.

### 6.7 Cancellation & Mutation Rules
- **FR-CANCEL-01 (Confirmed):** Customers can cancel only before the origin branch receives the parcel.
- **FR-CANCEL-02 (Confirmed):** Admin can cancel according to business rules.
- **FR-CANCEL-03 (Confirmed):** Delivered or cancelled parcels cannot be modified.
- **FR-CANCEL-04 (Recommended):** All status mutations are validated against an explicit transition matrix.

### 6.8 Administration & Reporting
- **FR-ADMIN-01 (Confirmed):** Admin manages users, operators, branch assignments.
- **FR-ADMIN-02 (Confirmed):** Admin views all parcels/payments and business statistics.
- **FR-ADMIN-03 (Recommended):** Statistics endpoints support date-range and branch filters; aggregates are computed server-side.

## 7. Non-Functional Requirements

### 7.1 Security
- **NFR-SEC-01 (Confirmed):** Server-side authorization for every protected action.
- **NFR-SEC-02 (Confirmed):** Public tracking must not expose customer phone numbers, emails, street addresses, staff identities, or payment details.
- **NFR-SEC-03 (Recommended):** Validate all inputs (Zod) at API boundaries; sanitize query/sort/filter inputs.
- **NFR-SEC-04 (Recommended):** Rate limit auth, public tracking, and payment endpoints.
- **NFR-SEC-05 (Recommended):** Secure cookies (`httpOnly`, `secure`, `sameSite` as deployment requires), CORS allowlist, helmet headers, audit logging for sensitive actions.

### 7.2 Reliability & Data Integrity
- **NFR-REL-01 (Recommended):** Use MongoDB transactions for multi-document state changes (parcel status + tracking history + payment state) where deployment supports them.
- **NFR-REL-02 (Recommended):** Idempotency keys/unique constraints for payment and tracking-event creation.
- **NFR-REL-03 (Recommended):** Optimistic concurrency/version checks for parcel status transitions.

### 7.3 Performance & Scalability
- **NFR-PERF-01 (Recommended):** Index high-cardinality lookup fields (`trackingId`, `customerId`, `currentBranchId`, `parcelStatus`, `createdAt`, payment `tran_id`).
- **NFR-PERF-02 (Recommended):** Paginate all list endpoints; never return unbounded collections.
- **NFR-PERF-03 (Recommended):** Use aggregate pipelines for admin statistics.

### 7.4 Maintainability
- **NFR-MAINT-01 (Recommended):** Controller-service-model layering in backend; no business logic in route handlers.
- **NFR-MAINT-02 (Recommended):** Shared TypeScript contracts (DTOs/enums) in a workspace package to avoid client/server drift.
- **NFR-MAINT-03 (Recommended):** Centralized error handling, typed API responses, consistent logging.

### 7.5 Observability & Operations
- **NFR-OPS-01 (Recommended):** Structured logs with request IDs; audit events for auth/admin/payment/status changes.
- **NFR-OPS-02 (Recommended):** Health/readiness endpoints; environment-based config validation on boot.
- **NFR-OPS-03 (Recommended):** Backup/restore and retention policy for operational data.

### 7.6 Accessibility & UX (Frontend)
- **NFR-UX-01 (Recommended):** Mobile-responsive UI, clear status labels, Bengali/English-friendly formatting for currency/date/phone.
- **NFR-UX-02 (Recommended):** Accessible forms (labels, errors, keyboard/focus states) using shadcn/ui + RHF.

## 8. Constraints & Assumptions

### Constraints (Confirmed)
- Stack is fixed as specified (Next.js App Router/TS/Tailwind/shadcn/RHF/Zod/Better Auth client; Node/Express/TS/MongoDB/Mongoose/Better Auth; SSLCommerz sandbox initially).
- No custom password/session auth system parallel to Better Auth.
- No implementation before analysis/approval.

### Assumptions (Require Confirmation)
- Currency is BDT (৳) and all charges are stored as integer paisa or integer BDT consistently (recommend integer minor unit).
- "Dhaka to Dhaka" means both origin and destination districts/areas are classified as Dhaka per a defined rule.
- A single active parcel delivery attempt flow is sufficient (no multi-piece consignments).
- Email is required for Better Auth accounts; phone is required for courier operations.
- Admin bootstrap will be handled via a secure seed/migration or first-run setup (not public signup).

## 9. Deliverables Produced in This Analysis

- `docs/PROJECT_OVERVIEW.md` (this document)
- `docs/DATABASE_DESIGN.md`
- `docs/API_DESIGN.md`
- `docs/PARCEL_WORKFLOW.md`
- `docs/SECURITY_DESIGN.md`
- `docs/DEVELOPMENT_ROADMAP.md`
- `docs/OPEN_QUESTIONS.md`

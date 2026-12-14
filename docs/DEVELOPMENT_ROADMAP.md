# ParcelPro - Development Roadmap

## 1. Goal

Build a simple, production-quality courier management system (ParcelPro) with the confirmed scope only. Keep implementation beginner-friendly and maintainable.

## 2. Confirmed Technical Decisions

- Monorepo: **pnpm workspaces** with `apps/web` (Next.js) and `apps/api` (Express).
- Frontend: Next.js App Router, TypeScript, Tailwind, shadcn/ui, Better Auth client, RHF, Zod.
- Backend: Node.js, Express, TypeScript, MongoDB, Mongoose, Better Auth.
- Auth: Better Auth + official MongoDB adapter, email/password, no email verification for MVP, email password reset.
- Payments: SSLCommerz sandbox initially, backend verification, prepaid + COD.
- DB: Local MongoDB in development, MongoDB Atlas in production.
- Time/money: UTC storage, Asia/Dhaka display, integer BDT.
- Shared: shared TypeScript types and validation.
- No file uploads, no SMS/email notifications, no unnecessary modules.

## 3. Simple Project Structure

```text
Parcel-Pro/
  apps/
    web/                    # Next.js frontend
    api/                    # Express backend
  packages/
    shared-types/           # shared TypeScript types
    shared-validation/      # shared Zod schemas
  docs/
  pnpm-workspace.yaml
  package.json
  tsconfig.base.json
```

Keep server modules simple:
- `auth/` (Better Auth config/middleware)
- `users/`
- `branches/`
- `pricing/`
- `parcels/`
- `payments/`
- `tracking/`
- `stats/` (admin dashboard/export)

## 4. Development Phases

### Phase 0 - Planning (Done)
- Requirements analyzed.
- Decisions recorded in docs.
- Wait for approval before implementation.

### Phase 1 - Foundation
**Tasks**
- Setup pnpm workspace and shared package. (Done)
- Add env validation, error handler, response helper, Zod validation middleware. (Partial)
- Add basic security middleware (CORS, helmet, rate limit). (Done — CORS, Helmet, and auth/tracking rate limiters implemented; Zod validation middleware pending)
- Configure shadcn/ui in `apps/web` for the existing Next.js + Tailwind v4 setup. (Done)
- Build public landing page (navbar, hero tracking input, feature/how-it-works/services/CTA/footer sections). (Done)

**Exit**
- Client and server run locally. (Done)
- Shared types/validation usable. (Done)
- Landing page available at `/`. (Done)
- Tracking input validates empty input and navigates to `/track?trackingId=...` for automatic public tracking lookup. (Done)

### Phase 2 - Auth & Users (Auth Foundation Done)
**Tasks**
- Configure Better Auth in Express with official MongoDB adapter. (Done)
- Setup Next.js Better Auth client. (Done)
- Add role/branch/status fields to Better Auth user. (Done)
- Seed first ADMIN. (Done)
- Server middleware: requireAuth, requireRole. (Done)
- Admin APIs for staff creation (OPERATOR-only), user listing (`GET /api/v1/users`), suspend/activate (`PATCH /api/v1/users/:id/status`), and operator branch reassignment (`PATCH /api/v1/users/:id/branch` with session revocation). (Done)

**Exit**
- Email/password login works. (Done)
- Public signup creates CUSTOMER only. (Done)
- Suspended users blocked. (Done)
- Operator/admin created by admin/seed. (Done)

### Phase 3 - Branches & Pricing
**Tasks**
- Branch CRUD/status (admin) + public active branch list. (Branches: Done)
- Pricing config (single active config is enough). (Done)
- Public pricing calculator endpoint. (Done via `POST /api/v1/parcels/quote`)
- Basic admin pricing update UI/API. (Done: `/admin/pricing`, `/api/v1/admin/pricing`)

**Exit (branch management part)**
- Active branches visible publicly. (Done)
- Admin can create/update/activate/deactivate branches. (Done)
- Inactive branches hidden from public list/details. (Done)
- Operator can view only assigned branch (session-scoped). (Done)
- Pricing rules and booking charge calculation are implemented; admin pricing update is available at `/admin/pricing`.

### Phase 4 - Parcel Booking & Customer Features
**Tasks**
- Parcel booking API/UI.
- Generate Tracking ID immediately.
- Create initial tracking history.
- Customer profile view/update (`/customer/profile`, `PATCH /api/v1/customer/me`). (Done)
- Customer dashboard overview with summary counts and recent records (`/customer`, `GET /api/v1/customer/dashboard`). (Done)
- Customer parcel list/detail.
- Customer edit before origin branch receipt.
- Customer cancel before origin branch receipt.
- Pending prepaid payment record/state (24-hour expiry).

**Exit**
- Customer can book/edit/cancel eligible parcels.
- Tracking ID exists immediately.

### Phase 5 - Operator Workflow & Tracking
**Tasks**
- Operator branch-scoped parcel list/detail.
- Operator dashboard overview (`/operator`, `GET /api/v1/operator/dashboard`) with branch-scoped counts, prioritized action queue, recent branch activity, and assigned-branch summary. (Done)
- Actions: receive, dispatch, deliver, fail delivery.
- Max 3 delivery attempts.
- Append tracking history for every movement.
- Public tracking endpoint/UI (safe data only).

**Exit**
- End-to-end parcel status flow works.
- Public tracking hides private data.

### Phase 6 - Payments
**Tasks**
- SSLCommerz sandbox initiation for prepaid parcels.
- Success/fail/cancel/IPN handlers.
- Backend verification before marking paid.
- Idempotent payment updates.
- Customer pending payment/pay-now flow.
- Customer payment history page (`/customer/payments`, `GET /api/v1/payments/mine`). (Done)
- COD collection recording at delivery.

**Exit**
- Prepaid verified on backend.
- Duplicate callbacks do not double-process.
- COD requires sufficient collected amount.

### Phase 7 - Admin Dashboard, Export, Audit
**Tasks**
- Basic dashboard stats (`GET /api/v1/admin/stats`). (Done)
- Admin overview dashboard (`GET /api/v1/admin/dashboard` + `/admin`, legacy `/admin/dashboard` redirects) with parcel/payment/operations aggregates and recent activity. (Done)
- Admin parcel/user/branch views (`/admin/parcels`, `/admin/users`, `/admin/branches`, `/admin/failed-parcels`). (Done)
- Admin parcel detail review (`GET /api/v1/admin/parcels/:id` + `/admin/parcels/[id]`) with sanitized payments, chronological tracking history, and existing failed-parcel resolution actions. (Done)
- Admin payment views (Pending SSLCommerz).
- CSV export. (Done)
- Simple backend audit logs for important actions + read-only `/admin/audit-logs` view. (Done)

**Exit**
- Admin can manage and monitor system.

### Phase 8 - Testing & Deployment
**Tasks**
- Run typecheck/lint/build.
- Test critical flows manually and with basic automated tests.
- Prepare env/setup docs.
- Deploy frontend/backend and connect MongoDB Atlas.

**Exit**
- MVP ready for demo/production sandbox use.

## 5. Testing Strategy (Simple)

### Backend
- Unit tests for pricing calculation and status transition rules.
- Integration tests for:
  - auth/RBAC
  - branch-scope access
  - booking and cancellation rules
  - prepaid verification/idempotency
  - public tracking safe response

### Frontend
- Basic component/form validation checks.
- Manual E2E flow tests:
  - customer signup/login/book/pay/track
  - operator receive/dispatch/deliver/fail
  - admin manage users/branches/pricing and view stats

### Minimum Manual Checklist
- Public signup creates CUSTOMER only.
- Suspended user cannot access protected resources.
- Operator cannot access other branch parcels.
- Same-branch booking allowed.
- Prepaid cannot be processed before payment.
- Pending payment expires after 24 hours.
- Max 3 delivery attempts enforced.
- Public tracking does not expose private data.

## 6. Deployment Strategy

### Development
- Local MongoDB.
- SSLCommerz sandbox.
- Separate `.env` files for client/server.

### Production
- MongoDB Atlas.
- Backend hosted as Node/Express service.
- Frontend hosted as Next.js app.
- SSLCommerz sandbox first, then live credentials when ready.
- Set backend CORS/trusted origins to frontend URL.

### Basic Env Vars
Server:
- `PORT`, `NODE_ENV`, `MONGODB_URI`
- `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `CLIENT_ORIGIN`
- `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWD`, `SSLCOMMERZ_IS_SANDBOX`
- `APP_URL` / callback URLs

Client:
- `NEXT_PUBLIC_API_URL`

## 7. Scope Guardrails

Do not implement:
- Home pickup / scheduled pickup / separate drop-off service
- Complicated return management
- File uploads
- SMS/email notifications
- Unnecessary collections/modules/dependencies
- Overengineered abstractions

Keep code simple, readable, and easy for beginners to maintain.

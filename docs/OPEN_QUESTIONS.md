# ParcelPro - Open Questions (Resolved)

This document records the original client requirements and the decisions made during analysis.  
**Status:** Reviewed and resolved by product owner (simple courier management system).

## Original Client Requirements (Kept)

- Platform: ParcelPro for Bangla Express Courier Ltd.
- Stack: Next.js (App Router, TS, Tailwind, shadcn/ui, Better Auth client, RHF, Zod) + Node/Express/TS/MongoDB/Mongoose/Better Auth + SSLCommerz (sandbox initially).
- Roles: CUSTOMER, OPERATOR, ADMIN.
- Public: landing page, view branches, calculate delivery fees, track parcels by Tracking ID.
- Customer: register/login, manage profile, book parcels, choose origin/destination branches, choose prepaid/COD, view personal parcels, track parcels, pay pending prepaid bookings, view payment history, cancel eligible bookings.
- Operator: login (admin-created), belongs to exactly one branch, access only assigned-branch parcels, receive/dispatch/deliver parcels, record delivery failures and retry attempts, record COD collection.
- Admin: manage users/operators/branch assignments, manage branches, view all parcels, view payments, view business statistics.
- Initial collections (kept): `users`, `branches`, `parcels`, `payments`, `tracking_histories`.
- Pricing rules: Dhaka-Dhaka up to 1kg ৳60; outside Dhaka on either end up to 1kg ৳120; every additional kg or partial kg +৳20; configurable.
- Payment: prepaid online, COD at delivery; COD delivery requires recorded sufficient collected amount; SSLCommerz verified server-side; prevent duplicate payments/repeated callbacks; allow pending prepaid payment later.
- Cancellation: customer can cancel only before origin branch receives parcel; admin can cancel per business rules; delivered/cancelled parcels cannot be modified.
- Tracking: every movement creates history record; histories never edited/deleted; record date/time/location/person performing action.
- Security: public signup CUSTOMER only; admin creates operator/admin; operator one branch; branch-scope and ownership enforced server-side; suspended users lose access immediately; public tracking hides customer phone/email/street address, staff identities, payment details.

## Decisions (Resolved)

### 1. Authentication & Identity
| # | Question | Decision |
|---:|---|---|
| 1 | First admin bootstrap | Create first ADMIN via a seed script. |
| 2 | Email verification | No email verification for MVP. |
| 3 | Login identifier | Email/password authentication (Better Auth). |
| 4 | Password reset | Email-based password reset (Better Auth built-in flow). |
| 5 | Better Auth Mongo package/API | Use official Better Auth MongoDB adapter. Verify exact package name/API for the installed Better Auth version during implementation (no custom auth). |
| 6 | Better Auth user ID type | Better Auth string IDs; store as `authUserId` in app references where needed. |

### 2. Users & Operators
| # | Question | Decision |
|---:|---|---|
| 7 | Operator required fields | Operator requires `employeeId`, `phone`, and `branchId`. |
| 8 | Branch reassignment | Admin can change operator branch assignments. |
| 9 | Suspension behavior | Suspended users cannot access protected resources (immediate denial on server-side session/auth checks). |
| 10 | Customer deletion/deactivation | No customer account deletion. |
| 11 | Customer profile editing | Customers can update only `name` and `phone`. Email is read-only; `role`, `status`, `employeeId`, and `branchId` remain server-managed and are rejected on the customer endpoint. |
| 11 | Duplicate phone numbers | Operator phone must be unique. (Customer phone uniqueness not required.) |

### 3. Branches & Geography
| # | Question | Decision |
|---:|---|---|
| 12 | "Dhaka to Dhaka" definition | Dhaka pricing applies when **both** origin and destination districts are `Dhaka`. |
| 13 | Public branch info | Public branch information is visible. |
| 14 | Inactive branches | Admin can deactivate branches. |
| 15 | Same-branch booking | Same-branch booking is allowed. |
| 16 | Service coverage | Only active branches can be selected for new bookings. |

### 4. Pricing
| # | Question | Decision |
|---:|---|---|
| 17 | Weight rounding | Additional kg or partial kg: +৳20 (charge per extra kg or partial kg over first 1 kg). |
| 18 | Configurable pricing scope | Admin can configure pricing (base/route charges and per-kg charge). |
| 19 | COD surcharge | No additional COD surcharge. |
| 20 | Declared value | Declared value is informational. |
| 21 | Money precision | Store money as integer BDT. |
| 22 | Pricing snapshot | Save delivery charge when booking. |

### 5. Parcels & Lifecycle
| # | Question | Decision |
|---:|---|---|
| 23 | Parcel categories | `DOCUMENT`, `PARCEL`, `ELECTRONICS`, `FRAGILE`, `OTHER`. |
| 24 | Weight/size limits | Maximum weight: 30 kg. No volumetric weight. |
| 25 | Pickup model | No home pickup service. Customers submit parcels at the origin branch. |
| 26 | Tracking ID generation | Generate Tracking ID immediately after booking. |
| 27 | Booking edits | Customers can edit before branch receipt. |
| 28 | Prepaid unpaid parcels | Prepaid must be paid before branch processing. |
| 29 | Pending payment expiry | Pending payment expires after 24 hours. |
| 30 | Retry limit | Maximum 3 delivery attempts. |
| 31 | Return flow | No automated return management. |

### 6. Cancellation
| # | Question | Decision |
|---:|---|---|
| 32 | Cancel after prepaid payment | Customer can cancel before origin branch receipt; refunds are manual (if paid). |
| 33 | Admin cancellation scope | Admin can cancel eligible parcels before delivery. |
| 34 | Cancellation visibility | Show cancellation history (in tracking/history). |

### 7. Payments (SSLCommerz)
| # | Question | Decision |
|---:|---|---|
| 35 | Environment | SSLCommerz sandbox initially. |
| 36 | Payment methods | Use SSLCommerz-supported methods available in sandbox (no custom restriction). |
| 37 | Partial payments | No partial payments. |
| 38 | Refunds | Manual refunds only. |
| 39 | Callback/IPN URLs | Configure via backend environment variables (deployment-specific URLs). |
| 40 | Verification source of truth | Verify payment on the backend (server-side SSLCommerz validation) before marking paid. |

**COD amount rule (confirmed):** COD collection includes delivery charge and applicable product collection amount.

### 8. Public Tracking & Privacy
| # | Question | Decision |
|---:|---|---|
| 41 | Tracking ID abuse protection | Unique Tracking IDs + basic rate limiting. |
| 42 | Public timeline detail | Public tracking shows safe parcel status and branch information only. |
| 43 | Failure notes visibility | Internal operator notes remain private. |

### 9. Admin & Reporting
| # | Question | Decision |
|---:|---|---|
| 44 | Dashboard KPIs | Basic dashboard statistics. |
| 45 | Export | Admin-only filter-aware CSV exports for parcels, payments, and users. |
| 46 | Audit logs | Admin-only append-only backend audit logs with a read-only admin view. |

### 10. Technical / Deployment
| # | Question | Decision |
|---:|---|---|
| 47 | MongoDB | MongoDB Atlas in production. Local MongoDB in development. |
| 48 | Monorepo tooling | pnpm workspaces. |
| 49 | Shared types | Shared TypeScript types and validation. |
| 50 | File uploads | No file uploads. |
| 51 | Notifications | No SMS/email notifications. |
| 52 | Language | English only. |
| 53 | Time zone | UTC storage and Asia/Dhaka display. |

## Scope Restrictions (Must Follow)

- Do not add home pickup.
- Do not add scheduled pickup.
- Do not add a separate drop-off service.
- Do not add complicated return management.
- Do not add unnecessary collections or modules.
- Do not add unnecessary dependencies.
- Do not overengineer the application.
- Keep the code beginner-friendly, maintainable, and easy to understand.

## Implementation Notes (Non-blocking)

- Where Better Auth manages the `user` collection, treat it as the required `users` collection and extend it with app fields.
- Keep pricing configuration simple (single active pricing config/document is enough).
- Keep audit logs simple (backend-only append records for important actions).
- MongoDB transactions are preferred when available; local development may use standalone MongoDB, so code should handle non-transactional fallback carefully where practical.

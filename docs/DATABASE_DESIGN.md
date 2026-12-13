# ParcelPro - Database Design

## 1. Design Principles

- **Simple and beginner-friendly:** only the collections needed for the confirmed MVP.
- **Confirmed stack:** MongoDB + Mongoose for app data; Better Auth for authentication.
- **Auth source of truth:** Better Auth manages auth collections (including `user`). Do not create a parallel password/session system.
- **Required collections kept:** `users` (Better Auth `user` collection, extended), `branches`, `parcels`, `payments`, `tracking_histories`.
- **Additional collections (minimal, justified):** `pricing_configs` (pricing is configurable by admin) and `audit_logs` (backend audit logs only, as decided).
- **IDs:** Better Auth uses string IDs. Store user IDs as `authUserId` strings in app references.
- **Money:** integer BDT only.
- **Time:** store timestamps in UTC; display in Asia/Dhaka in UI.
- **No overengineering:** no file uploads, no notification collections, no separate return/pickup collections.

## 2. Better Auth Integration

### 2.1 Confirmed Decisions
- Better Auth hosted in Express backend.
- Official Better Auth MongoDB adapter.
- Next.js uses Better Auth client.
- Email/password authentication.
- No email verification for MVP.
- Email-based password reset.
- Public signup creates CUSTOMER only.
- First ADMIN created by seed script.
- Admin creates OPERATOR/ADMIN accounts.

### 2.2 Better Auth Collections (Managed by Better Auth)
Better Auth manages its own collections (names per adapter/version): `user`, `session`, `account`, `verification`.

We extend the Better Auth `user` collection with app fields. This satisfies the required `users` collection without duplicating users.

### 2.3 Implementation Notes (Current)
- Better Auth is configured with the official `@better-auth/mongo-adapter`, using the database from the existing Mongoose connection (no duplicate connection).
- The adapter is created without the transaction-enabled `client` option, so standalone local MongoDB works and Atlas remains supported.
- The user collection is extended in place; no parallel password/session collection is created.
- Better Auth creates the required indexes for unique/indexed fields.
- Public signup is forced to `CUSTOMER`/`ACTIVE` and staff fields are cleared.
- Sessions cannot be created for `SUSPENDED` users; suspension also deletes existing sessions.
- First ADMIN comes from `pnpm --filter api seed:admin` using environment variables.

## 3. Collection: `users` (Better Auth `user`, extended)

This is the required `USERS` collection.

| Field | Type | Required | Notes |
|---|---|---:|---|
| `id` / `_id` | String (Better Auth ID) | yes | Better Auth string ID. Stored/referenced as `authUserId`. |
| `name` | String | yes | Trimmed. |
| `email` | String | yes | Unique, lowercase. |
| `emailVerified` | Boolean | yes | Better Auth field; not used for MVP verification flow. |
| `image` | String | no | Optional (no uploads feature; URL only if ever used). |
| `role` | Enum string | yes | `CUSTOMER \| OPERATOR \| ADMIN`. Default `CUSTOMER` for public signup. |
| `phone` | String | conditional | Required for OPERATOR. Optional for CUSTOMER/ADMIN. |
| `employeeId` | String | conditional | Required for OPERATOR (and recommended for ADMIN). |
| `branchId` | String/ObjectId ref `branches` | conditional | Required for OPERATOR; null for CUSTOMER/ADMIN. |
| `status` | Enum string | yes | `ACTIVE \| SUSPENDED`. Default `ACTIVE`. |
| `createdAt` | Date | yes | |
| `updatedAt` | Date | yes | |

### Indexes / Constraints
- `email` unique (Better Auth).
- `employeeId` unique sparse (for operators/admins).
- `phone` unique sparse for operators (enforced in app logic; operator phone must be unique).
- `role`, `status`, `branchId` indexes for admin/operator queries.

### Rules
- Public signup can only create `CUSTOMER`.
- First ADMIN is created by seed script.
- OPERATOR must have `employeeId`, `phone`, `branchId`.
- Admin can change operator branch assignment.
- Suspended users cannot access protected resources.
- No customer account deletion.

## 4. Collection: `branches`

Required collection.

| Field | Type | Required | Notes |
|---|---|---:|---|
| `_id` | ObjectId | yes | |
| `branchCode` | String | yes | Unique, e.g. `DHK-MIR-01`. Trimmed and normalized to uppercase. |
| `name` | String | yes | Branch name. |
| `address` | String | yes | Public branch info. |
| `district` | String | yes | Used for pricing (Dhaka check). |
| `area` | String | yes | |
| `phone` | String | yes | Public branch contact. |
| `isActive` | Boolean | yes | Default `true`. Only active branches selectable for new bookings. |
| `createdAt` | Date | yes | |
| `updatedAt` | Date | yes | |

### Indexes
- `branchCode` unique.
- `isActive`.
- `district`.

### Rules
- Public branch information is visible (active branches only in public endpoints).
- Admin can create, update, activate, and deactivate branches.
- Branches are never permanently deleted.
- Deactivated branches are not selectable for new bookings.
- Deactivating a branch must not delete or modify existing parcel records.
- Operator branch access is based on the operator's server-side session `branchId` (never client-supplied).

## 5. Collection: `parcels`

Required collection.

| Field | Type | Required | Notes |
|---|---|---:|---|
| `_id` | ObjectId | yes | |
| `trackingId` | String | yes | Unique. Generated immediately after booking. |
| `customerId` | String | yes | `authUserId` of booking customer. |
| `sender` | ContactAddress | yes | Embedded object. |
| `receiver` | ContactAddress | yes | Embedded object. |
| `originBranchId` | ObjectId ref `branches` | yes | Selected at booking. |
| `destinationBranchId` | ObjectId ref `branches` | yes | Selected at booking. Same as origin is allowed. |
| `currentBranchId` | ObjectId ref `branches` | no | Current handling branch. |
| `category` | Enum string | yes | `DOCUMENT \| PARCEL \| ELECTRONICS \| FRAGILE \| OTHER`. |
| `description` | String | no | Optional. |
| `weightKg` | Number | yes | > 0 and <= 30. |
| `declaredValue` | Integer | no | BDT, informational only. Default 0. |
| `deliveryInstructions` | String | no | Optional. |
| `paymentMode` | Enum string | yes | `PREPAID \| COD`. |
| `deliveryCharge` | Integer | yes | BDT. Calculated by server and saved at booking. |
| `codCollectionAmount` | Integer | no | BDT. Product collection amount for COD (0 if none). |
| `totalCollectibleAmount` | Integer | yes | BDT. For COD: `deliveryCharge + codCollectionAmount`; for PREPAID: `deliveryCharge`. |
| `parcelStatus` | Enum string | yes | See workflow doc. |
| `paymentStatus` | Enum string | yes | `UNPAID \| PENDING \| PAID \| EXPIRED \| COD_PENDING \| COD_COLLECTED`. |
| `deliveryAttemptCount` | Integer | yes | Default 0. Max 3. |
| `lastFailureReason` | String | no | Internal/operator use. |
| `paymentDeadlineAt` | Date | no | For prepaid pending payments: booking time + 24 hours. |
| `paidAt` | Date | no | |
| `deliveredAt` | Date | no | |
| `cancelledAt` | Date | no | |
| `cancelledBy` | String | no | `authUserId` (customer/admin). |
| `cancelReason` | String | no | |
| `createdAt` | Date | yes | |
| `updatedAt` | Date | yes | |

### ContactAddress (embedded)

| Field | Type | Required | Notes |
|---|---|---:|---|
| `name` | String | yes | |
| `phone` | String | yes | |
| `address` | String | yes | |
| `district` | String | yes | |
| `area` | String | yes | |

### Indexes
- `trackingId` unique (field-level unique index).
- `customerId + createdAt` (implemented; no redundant single-field `customerId` index).
- `originBranchId + parcelStatus + createdAt` (implemented — supports operator origin queue + newest-first sort).
- `destinationBranchId + parcelStatus + createdAt` (implemented — supports operator destination queue + newest-first sort).
- `currentBranchId + parcelStatus + createdAt` (implemented — supports operator current-branch queue + newest-first sort).
- `parcelStatus + createdAt` (implemented — supports admin parcel/problem filtering + newest-first sort).
- Note: `GET /api/v1/admin/stats` uses MongoDB aggregation pipelines on `user`, `branches`, and `parcels` (no separate `payments` collection yet; `gatewayPaymentsAvailable` is `false` until SSLCommerz integration).

### Rules
- Tracking ID generated immediately after booking.
- Save delivery charge when booking.
- Customers can edit parcel details before branch receipt.
- Prepaid must be paid before branch processing.
- Pending prepaid payment expires after 24 hours.
- Max 3 delivery attempts.
- Same-branch booking is allowed.
- No home pickup/scheduled pickup fields.

## 6. Collection: `payments`

Required collection.

| Field | Type | Required | Notes |
|---|---|---:|---|
| `_id` | ObjectId | yes | |
| `parcelId` | ObjectId ref `parcels` | yes | |
| `customerId` | String | yes | `authUserId`. |
| `transactionId` | String | yes | Unique internal tran_id sent to SSLCommerz. |
| `gatewayTransactionId` | String | no | Gateway/bank transaction ID from SSLCommerz. |
| `valId` | String | no | SSLCommerz validation ID. |
| `amount` | Integer | yes | BDT. Server-calculated from parcel. |
| `currency` | String | yes | `BDT`. |
| `paymentMethod` | Enum string | yes | `SSLCOMMERZ \| COD` (COD record optional/simple). |
| `status` | Enum string | yes | `INITIATED \| PENDING \| PAID \| FAILED \| CANCELLED \| EXPIRED`. |
| `purpose` | Enum string | yes | `PREPAID_DELIVERY_CHARGE`. |
| `gatewayResponse` | Object | no | Sanitized gateway/validation payload subset. |
| `paidAt` | Date | no | |
| `expiresAt` | Date | no | 24 hours after initiation/booking as applicable. |
| `createdAt` | Date | yes | |
| `updatedAt` | Date | yes | |

### Indexes
- `transactionId` unique.
- `parcelId + createdAt`.
- `customerId + createdAt`.
- `valId` sparse index.

### Rules
- SSLCommerz sandbox initially.
- Prepaid and COD only.
- No partial payments.
- Manual refunds only.
- Verify payment on backend before marking paid.
- Prevent duplicate payments/repeated callbacks (idempotent by `transactionId`/status checks).
- No additional COD surcharge.

## 7. Collection: `tracking_histories`

Required collection. **Append-only**.

| Field | Type | Required | Notes |
|---|---|---:|---|
| `_id` | ObjectId | yes | |
| `parcelId` | ObjectId ref `parcels` | yes | |
| `trackingId` | String | yes | Denormalized for tracking lookup. |
| `status` | String | yes | Parcel status at event. |
| `note` | String | no | Internal-only note (operator/admin details). Public tracking never returns it; the public timeline uses a status-derived safe label instead. |
| `location` | String | yes | Branch/location label. |
| `branchId` | ObjectId ref `branches` | no | Related branch. |
| `actorUserId` | String | no | Internal only (`authUserId`). Never public. |
| `actorRole` | Enum string | no | `CUSTOMER \| OPERATOR \| ADMIN \| SYSTEM`. Internal only. |
| `isPublic` | Boolean | yes | Default `true` for normal status events. |
| `createdAt` | Date | yes | Event timestamp (UTC). |

### Indexes
- `parcelId + createdAt`.
- `trackingId + createdAt`.

### Rules
- Every parcel movement creates a history record.
- Histories are never edited or deleted.
- Record date/time, location, and person performing action.
- Public tracking shows safe parcel status and branch information only.
- Internal operator notes remain private.

## 8. Collection: `pricing_configs` (Minimal, Justified)

Needed because admin can configure pricing.

| Field | Type | Required | Notes |
|---|---|---:|---|
| `_id` | ObjectId | yes | |
| `name` | String | yes | e.g. "Default Pricing". |
| `isActive` | Boolean | yes | Only one active config used. |
| `dhakaSameCityBaseCharge` | Integer | yes | Default 60. |
| `outsideDhakaBaseCharge` | Integer | yes | Default 120. |
| `baseWeightKg` | Integer | yes | Default 1. |
| `extraPerKgOrPartial` | Integer | yes | Default 20. |
| `maxWeightKg` | Integer | yes | Default 30. |
| `currency` | String | yes | `BDT`. |
| `updatedBy` | String | no | Admin `authUserId`. |
| `createdAt` | Date | yes | |
| `updatedAt` | Date | yes | |

### Notes
- Keep one active pricing config for MVP.
- Dhaka-to-Dhaka applies when both origin and destination districts are `Dhaka`.
- Save calculated delivery charge on parcel when booking.

## 9. Collection: `audit_logs` (Append-Only, Backend Only)

| Field | Type | Required | Notes |
|---|---|---:|---|
| `_id` | ObjectId | yes | |
| `actorUserId` | String | no | Authenticated actor id; `null` for system events. |
| `actorName` | String | no | Resolved actor name or system source. |
| `actorRole` | String | yes | `CUSTOMER`, `OPERATOR`, `ADMIN`, or `SYSTEM`. |
| `action` | String | yes | e.g. `USER_SUSPENDED`, `USER_PROFILE_UPDATED`, `BRANCH_UPDATED`, `PARCEL_CANCELLED`, `PAYMENT_COMPLETED`. |
| `entityType` | String | yes | `USER`, `BRANCH`, `PRICING`, `PARCEL`, or `PAYMENT`. |
| `entityId` | String | yes | Target identifier. |
| `description` | String | yes | Short safe summary. |
| `metadata` | Object | no | Flat, sanitized metadata (no secrets, no nested request bodies). |
| `ipAddress` | String | no | Validated IP when reliably available. |
| `eventKey` | String | no | Internal idempotency key for retried gateway callbacks; never exposed. |
| `createdAt` | Date | yes | Append-only. |

### Indexes
- `createdAt + _id` (chronological listing).
- `actorUserId + createdAt`.
- `action + createdAt`.
- `entityType + entityId + createdAt`.
- Unique sparse `eventKey` (duplicate callback suppression).

### Notes
- Records are created only through `audit.service.ts`; there are no update or delete endpoints.
- Metadata is allow-listed and secret-looking keys are dropped.


## 10. Relationships (Simple)

- `users (Better Auth user) 1 -> many parcels` by `parcels.customerId = authUserId`.
- `branches 1 -> many parcels` as origin/destination/current branch.
- `users (operator) belongs to one branch` by `users.branchId`.
- `parcels 1 -> many tracking_histories`.
- `parcels 1 -> many payments` (pending/retry history possible).
- `users 1 -> many payments` by `payments.customerId`.

## 11. Integrity Rules

- Unique: `trackingId`, payment `transactionId`, branch `branchCode`, user `email`.
- Server calculates delivery charge; client amount is ignored.
- Prepaid payments are verified on backend before marking paid.
- Tracking histories are append-only.
- Delivered/cancelled parcels cannot be modified.
- Use transactions where available for multi-document updates (booking + history, status + history, payment verify + parcel update). For local standalone MongoDB dev, keep operations simple and safe.

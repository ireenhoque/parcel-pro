# ParcelPro - Parcel Workflow

## 1. Purpose

Simple, clear workflow for ParcelPro. This follows the confirmed client requirements and owner decisions.

## 2. Confirmed Rules

- Every parcel movement creates a tracking history record.
- Tracking histories are never edited or deleted.
- Tracking history records date/time, location, and person performing the action.
- Customer can cancel only before origin branch receives the parcel.
- Admin can cancel eligible parcels before delivery.
- Delivered or cancelled parcels cannot be modified.
- COD delivery cannot be completed unless collected amount is recorded and sufficient.
- Prepaid must be paid before branch processing.
- Pending prepaid payment expires after 24 hours.
- Maximum 3 delivery attempts.
- No automated return management.

## 3. Parcel Statuses (Simple)

| Status | Meaning |
|---|---|
| `BOOKED` | Booking created. Customer should submit parcel at origin branch. |
| `RECEIVED_AT_ORIGIN` | Origin branch received parcel. |
| `DISPATCHED` | Parcel dispatched from current branch toward destination. |
| `RECEIVED_AT_DESTINATION` | Destination branch received parcel. |
| `OUT_FOR_DELIVERY` | Delivery attempt started. |
| `DELIVERED` | Parcel delivered successfully. |
| `DELIVERY_FAILED` | Delivery attempt failed. |
| `CANCELLED` | Parcel cancelled. |

**Terminal statuses:** `DELIVERED`, `CANCELLED`.

## 4. Payment Statuses

| Payment Mode | Statuses | Rule |
|---|---|---|
| PREPAID | `UNPAID` / `PENDING` / `PAID` / `EXPIRED` | Must be `PAID` before branch processing. |
| COD | `COD_PENDING` / `COD_COLLECTED` | Collect at delivery; amount must be sufficient. |

## 5. Main Flow

### 5.1 Booking (implemented for customer booking MVP)
1. Customer logs in and books parcel.
2. Customer selects origin and destination branch (same-branch allowed, active branches only).
3. Server calculates delivery charge (integer BDT) and saves it (frontend quote is informational only).
4. System generates unique Tracking ID immediately.
5. Parcel is created as `BOOKED`.
6. Tracking history record is created (`BOOKED`).
7. Customer can view own bookings and edit/cancel only while status is `BOOKED` (before origin receipt).

### 5.2 Prepaid
1. Customer initiates SSLCommerz payment.
2. Pending payment expires after 24 hours if not completed.
3. Backend verifies payment with SSLCommerz before marking paid.
4. After payment is verified as PAID, origin branch can process parcel.
5. If an unpaid PREPAID booking is past `paymentDeadlineAt`, origin receive/processing is blocked; server marks payment as `EXPIRED` when this is detected (no background job).

#### Prepaid Payment State Transition & Recovery Strategy (Standalone-MongoDB-Safe)
Because local/standalone MongoDB deployments may not support multi-document transactions, payment state transitions use atomic conditional `findOneAndUpdate` operations and idempotent recovery:

1. **Initiation**:
   - Server creates a `Payment` record with `status: "INITIATED"` and a unique `transactionId` *before* calling SSLCommerz.
   - On gateway session success, `Payment` transitions `INITIATED` -> `PENDING` (storing `sessionKey`), and `Parcel.paymentStatus` transitions `UNPAID` -> `PENDING` (never overwriting `PAID`).
   - On gateway session failure, `Payment` transitions `INITIATED` -> `FAILED` so the customer can retry.
2. **Multiple & Abandoned Attempts**:
   - Customers may initiate multiple attempts while `Parcel.parcelStatus === "BOOKED"`, `Parcel.paymentStatus` is not `PAID`/`EXPIRED`, and `paymentDeadlineAt` has not passed.
   - Abandoned sessions remain `PENDING` until `paymentDeadlineAt`, after which lazy expiry marks both `Parcel.paymentStatus` and open `Payment` attempts as `EXPIRED`.
   - Only **one** verified transaction can pay a parcel (`Parcel.paidTransactionId` + atomic `paymentStatus: { $ne: "PAID" }` guard). If a late callback arrives for an attempt after another transaction already paid the parcel, or after the parcel was cancelled/expired, the parcel is not modified and the late payment attempt is marked `FAILED`.
3. **Server-Side Verification & Recovery**:
   - Redirect/IPN parameters never mark a payment `PAID`. The backend calls SSLCommerz `validationserverAPI.php` and validates `status` (`VALID`/`VALIDATED`), `tran_id`, `amount`, `currency_type`, and merchant `store_id` (if provided).
   - **Step A**: Atomically transition `Payment` from `INITIATED | PENDING` -> `PAID` with `parcelSyncedAt: null`. Concurrent callbacks/IPNs lose this atomic lock and cannot double-process.
   - **Step B**: Atomically transition `Parcel` from `paymentStatus: { $ne: "PAID" }` (and `parcelStatus: "BOOKED"`) -> `paymentStatus: "PAID"`, `paidAt`, `paidTransactionId`.
   - **Step C**: Set `Payment.parcelSyncedAt = now` and append an idempotent `TrackingHistory` entry (`PAYMENT_PAID`).
   - **Recovery**: If a failure interrupts processing between Step A and Step B/C (`Payment.status === "PAID"` with `parcelSyncedAt === null`), any subsequent callback, IPN, status lookup, or initiation check detects the unsynced `PAID` payment and idempotently completes Step B and Step C.

### 5.3 COD
1. Parcel is booked as COD.
2. Delivery charge + applicable product collection amount is recorded as collectible amount.
3. At delivery, operator records collected amount.
4. Delivery completes only if collected amount is sufficient.

### 5.4 Processing & Tracking (implemented MVP)
1. Origin operator confirms physical receipt: `BOOKED` -> `RECEIVED_AT_ORIGIN` (prepaid must be PAID).
2. Origin operator dispatches interbranch parcel: `RECEIVED_AT_ORIGIN` -> `DISPATCHED` (skipped for same-branch).
3. Destination operator confirms arrival: `DISPATCHED` -> `RECEIVED_AT_DESTINATION` (skipped for same-branch).
4. Destination operator marks out for delivery: `RECEIVED_AT_DESTINATION` -> `OUT_FOR_DELIVERY` (or `RECEIVED_AT_ORIGIN` -> `OUT_FOR_DELIVERY` for same-branch; retry allowed from `DELIVERY_FAILED` when attempts < 3).
5. Destination operator marks delivered: `OUT_FOR_DELIVERY` -> `DELIVERED` (COD requires server-validated integer `codCollectedAmount >= totalPayable`, where `totalPayable = deliveryCharge + codCollectionAmount`).
6. Destination operator records failed delivery: `OUT_FOR_DELIVERY` -> `DELIVERY_FAILED` with reason; increments `deliveryAttemptCount` atomically; max 3 attempts.
7. After 3 failed attempts, admin manually reviews and resolves (cancel or return/hold at destination). No automated return.

## 6. Allowed Status Transitions

| Current | Next | Who | Conditions |
|---|---|---|---|
| `BOOKED` | `RECEIVED_AT_ORIGIN` | OPERATOR (origin branch) / ADMIN | PREPAID must be PAID. Parcel not cancelled. |
| `BOOKED` | `CANCELLED` | CUSTOMER (owner) / ADMIN | Customer only before origin branch receipt. |
| `RECEIVED_AT_ORIGIN` | `DISPATCHED` | OPERATOR (origin/current branch) / ADMIN | PREPAID already paid if prepaid. |
| `DISPATCHED` | `RECEIVED_AT_DESTINATION` | OPERATOR (destination branch) / ADMIN | Branch-scope check. |
| `RECEIVED_AT_DESTINATION` | `OUT_FOR_DELIVERY` | OPERATOR (destination branch) / ADMIN | Branch-scope check. |
| `OUT_FOR_DELIVERY` | `DELIVERED` | OPERATOR (destination branch) / ADMIN | COD amount sufficient when COD. |
| `OUT_FOR_DELIVERY` | `DELIVERY_FAILED` | OPERATOR (destination branch) / ADMIN | Record failure reason/note. Attempt count increases. |
| `DELIVERY_FAILED` | `OUT_FOR_DELIVERY` | OPERATOR (destination branch) / ADMIN | Only if attempt count < 3. |
| `DELIVERY_FAILED` | `CANCELLED` | ADMIN | Eligible before delivery; use when attempts exhausted or business decides. |
| `RECEIVED_AT_DESTINATION` | `CANCELLED` | ADMIN | Eligible before delivery (manual business decision). |
| `RECEIVED_AT_ORIGIN` | `CANCELLED` | ADMIN | Eligible before delivery (manual business decision). |
| `DISPATCHED` | `CANCELLED` | ADMIN | Eligible before delivery (manual business decision). |

### Not Allowed
- No transitions from `DELIVERED` or `CANCELLED`.
- No customer cancel after origin branch receipt.
- No branch processing for unpaid PREPAID parcels.
- No more than 3 delivery attempts.
- No operator access outside assigned branch.

## 7. Branch Rules

- Operator belongs to exactly one branch.
- Operator can access only assigned-branch parcels.
- Action checks:
  - Receive at origin: operator branch = origin branch.
  - Dispatch from origin: operator branch = origin/current origin branch.
  - Receive at destination / out for delivery / deliver / fail: operator branch = destination branch.
- Admin can act across branches.

## 8. Delivery Failure & Retry

- When delivery fails, operator records reason and note.
- System increments `deliveryAttemptCount`.
- Max 3 attempts total.
- After failure:
  - if attempts < 3: parcel can go to `OUT_FOR_DELIVERY` again (retry).
  - if attempts >= 3: no more retries; admin may cancel/handle manually.
- No automated return management.

## 9. COD Collection Rule

For COD parcels, before marking `DELIVERED`:
- `codCollectedAmount` must be provided.
- `codCollectedAmount` must be >= `totalCollectibleAmount`.
- `totalCollectibleAmount = deliveryCharge + codCollectionAmount` (product collection amount, if any).
- Save collected amount and mark payment as `COD_COLLECTED`.

No additional COD surcharge.

## 10. Cancellation Rules

- Customer can cancel before origin branch receipt (`BOOKED` only).
- Admin can cancel eligible parcels before delivery.
- Delivered/cancelled parcels cannot be modified.
- Refunds are manual.
- Cancellation creates tracking history entry and is visible in history.

## 11. Tracking History (Append-Only)

For every movement/action, create a history record with:
- parcelId / trackingId
- status/action
- location
- branchId (if applicable)
- actor user (internal) and role (internal)
- timestamp

Public tracking shows safe parcel status and branch information only. Internal operator notes remain private. Public timeline notes are generated from the event status; raw tracking-history notes are never returned.

import mongoose from "mongoose";
import { ObjectId, type Db } from "mongodb";
import type { CsvExportPlan } from "../../lib/csv.js";
import { Branch } from "../branch/branch.model.js";
import { Parcel } from "../parcel/parcel.model.js";
import { Payment } from "../payment/payment.model.js";
import {
  ADMIN_PARCEL_CSV_HEADERS,
  ADMIN_PAYMENT_CSV_HEADERS,
  toAdminParcelCsvRow,
  toAdminPaymentCsvRow,
} from "./admin-csv.js";

type HttpError = Error & { statusCode: number };

const httpError = (statusCode: number, message: string): HttpError => {
  const err = new Error(message) as HttpError;
  err.statusCode = statusCode;
  return err;
};

const VALID_PARCEL_STATUSES = new Set([
  "BOOKED",
  "RECEIVED_AT_ORIGIN",
  "DISPATCHED",
  "RECEIVED_AT_DESTINATION",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "DELIVERY_FAILED",
  "CANCELLED",
]);

const VALID_PAYMENT_MODES = new Set(["PREPAID", "COD"]);

const VALID_PAYMENT_STATUSES = new Set([
  "UNPAID",
  "PENDING",
  "PAID",
  "EXPIRED",
  "COD_PENDING",
  "COD_COLLECTED",
]);

const VALID_GATEWAY_STATUSES = new Set([
  "INITIATED",
  "PENDING",
  "PAID",
  "FAILED",
  "CANCELLED",
  "EXPIRED",
]);

const EXPORT_BATCH_SIZE = 500;

const usersCollection = () => mongoose.connection.getClient().db().collection("user");

const branchLabel = (
  branch: { name?: string; branchCode?: string } | undefined
): string =>
  branch?.name
    ? `${branch.name}${branch.branchCode ? ` (${branch.branchCode})` : ""}`
    : "";

const loadBranchMap = async (
  ids: Iterable<string>
): Promise<Map<string, { name: string; branchCode: string }>> => {
  const unique = Array.from(new Set(Array.from(ids).filter((id) => ObjectId.isValid(id))));
  if (unique.length === 0) return new Map();

  const docs = await Branch.find({ _id: { $in: unique } })
    .select("name branchCode")
    .lean();

  return new Map(
    docs.map((branch) => [
      String(branch._id),
      { name: branch.name, branchCode: branch.branchCode },
    ])
  );
};

const loadCustomerMap = async (
  ids: Iterable<string>
): Promise<Map<string, { name: string; email: string; phone: string }>> => {
  const unique = Array.from(new Set(Array.from(ids).filter((id) => ObjectId.isValid(id))));
  if (unique.length === 0) return new Map();

  const docs = await usersCollection()
    .find(
      { _id: { $in: unique.map((id) => new ObjectId(id)) } },
      { projection: { _id: 1, name: 1, email: 1, phone: 1 } }
    )
    .toArray();

  return new Map(
    docs.map((user) => [
      String(user._id),
      {
        name: String(user.name ?? ""),
        email: String(user.email ?? ""),
        phone: String(user.phone ?? ""),
      },
    ])
  );
};

const RECENT_DASHBOARD_LIMIT = 5;

const DASHBOARD_IN_TRANSIT_STATUSES = ["RECEIVED_AT_ORIGIN", "DISPATCHED"] as const;
const DASHBOARD_AWAITING_DELIVERY_STATUSES = [
  "RECEIVED_AT_DESTINATION",
  "OUT_FOR_DELIVERY",
] as const;

const toObjectIdList = (ids: Iterable<string>): ObjectId[] => {
  const unique = Array.from(new Set(ids)).filter((id) => ObjectId.isValid(id));
  return unique.map((id) => new ObjectId(id));
};

export interface AdminDashboardStats {
  parcels: {
    total: number;
    booked: number;
    inTransit: number;
    awaitingDelivery: number;
    delivered: number;
    failed: number;
    cancelled: number;
  };
  payments: {
    successfulAmount: number;
    pending: number;
    failed: number;
  };
  operations: {
    activeCustomers: number;
    activeOperators: number;
    activeBranches: number;
  };
}

export interface AdminDashboardBranchRef {
  id: string;
  name: string;
  branchCode: string;
}

export interface AdminDashboardRecentParcel {
  id: string;
  trackingId: string;
  customerName: string | null;
  parcelStatus: string;
  originBranch: AdminDashboardBranchRef | null;
  destinationBranch: AdminDashboardBranchRef | null;
  createdAt: Date | null;
}

export interface AdminDashboardRecentPayment {
  id: string;
  transactionId: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  status: string;
  paidAt: Date | null;
  createdAt: Date | null;
}

export interface AdminDashboardRecentAudit {
  id: string;
  actorUserId: string | null;
  actorName: string | null;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  description: string;
  createdAt: Date | null;
}

export interface AdminDashboardOverview {
  stats: AdminDashboardStats;
  recentParcels: AdminDashboardRecentParcel[];
  recentPayments: AdminDashboardRecentPayment[];
  recentAudit: AdminDashboardRecentAudit[];
}

interface DashboardParcelDoc {
  trackingId?: string;
  customerId?: string;
  parcelStatus?: string;
  originBranchId?: unknown;
  destinationBranchId?: unknown;
  createdAt?: Date;
}

interface DashboardPaymentDoc {
  transactionId?: string;
  amount?: number;
  currency?: string;
  paymentMethod?: string;
  status?: string;
  paidAt?: Date | null;
  createdAt?: Date;
}

interface DashboardAuditDoc {
  actorUserId?: string | null;
  actorName?: string | null;
  actorRole?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  description?: string;
  createdAt?: Date;
}

interface DashboardUserDoc {
  name?: string;
}

interface DashboardBranchDoc {
  name?: string;
  branchCode?: string;
}

const parsePositiveInt = (value: unknown, fallback: number, field: string): number => {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw httpError(400, `${field} must be a positive integer`);
  }
  return parsed;
};

const parseDateInput = (value: unknown, field: string, endOfDay = false): Date | null => {
  if (typeof value !== "string" || !value.trim()) return null;
  const raw = value.trim();
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    throw httpError(400, `${field} must be a valid date`);
  }
  if (endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    date.setUTCHours(23, 59, 59, 999);
  }
  return date;
};

export interface AdminParcelsQuery {
  search?: unknown;
  parcelStatus?: unknown;
  status?: unknown;
  paymentMode?: unknown;
  paymentStatus?: unknown;
  from?: unknown;
  to?: unknown;
  page?: unknown;
  limit?: unknown;
}

export interface AdminPaymentsQuery {
  status?: unknown;
  search?: unknown;
  page?: unknown;
  limit?: unknown;
}

export interface BranchSummary {
  id: string;
  name: string;
  branchCode: string;
  district: string;
}export interface SafeAdminParcelDto {
  id: string;
  trackingId: string;
  category: string;
  weightKg: number;
  paymentMode: "PREPAID" | "COD";
  parcelStatus: string;
  paymentStatus: string;
  deliveryCharge: number;
  totalPayable: number;
  codCollectedAmount: number | null;
  deliveryAttemptCount: number;
  originBranch: BranchSummary | null;
  destinationBranch: BranchSummary | null;
  currentBranch: BranchSummary | null;
  createdAt?: Date;
  updatedAt?: Date;
  deliveredAt: Date | null;
  cancelledAt: Date | null;
}

export const buildAdminParcelFilter = (
  query: AdminParcelsQuery
): Record<string, unknown> => {
  const filter: Record<string, unknown> = {};

  const rawStatus =
    typeof query.parcelStatus === "string" && query.parcelStatus.trim()
      ? query.parcelStatus.trim()
      : typeof query.status === "string" && query.status.trim()
        ? query.status.trim()
        : "";

  if (rawStatus) {
    if (!VALID_PARCEL_STATUSES.has(rawStatus)) {
      throw httpError(400, "Invalid parcelStatus filter");
    }
    filter.parcelStatus = rawStatus;
  }

  if (typeof query.paymentMode === "string" && query.paymentMode.trim()) {
    const mode = query.paymentMode.trim();
    if (!VALID_PAYMENT_MODES.has(mode)) {
      throw httpError(400, "Invalid paymentMode filter");
    }
    filter.paymentMode = mode;
  }

  if (typeof query.paymentStatus === "string" && query.paymentStatus.trim()) {
    const pStatus = query.paymentStatus.trim();
    if (!VALID_PAYMENT_STATUSES.has(pStatus)) {
      throw httpError(400, "Invalid paymentStatus filter");
    }
    filter.paymentStatus = pStatus;
  }

  if (typeof query.search === "string" && query.search.trim()) {
    const escaped = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.trackingId = { $regex: escaped, $options: "i" };
  }

  const fromDate = parseDateInput(query.from, "from");
  const toDate = parseDateInput(query.to, "to", true);
  if (fromDate && toDate && fromDate > toDate) {
    throw httpError(400, "from date cannot be after to date");
  }
  if (fromDate || toDate) {
    filter.createdAt = {
      ...(fromDate ? { $gte: fromDate } : {}),
      ...(toDate ? { $lte: toDate } : {}),
    };
  }

  return filter;
};

export const buildAdminPaymentFilter = async (
  query: AdminPaymentsQuery
): Promise<Record<string, unknown>> => {
  const filter: Record<string, unknown> = {};

  if (typeof query.status === "string" && query.status.trim()) {
    const status = query.status.trim();
    if (!VALID_GATEWAY_STATUSES.has(status)) {
      throw httpError(400, "Invalid payment status filter");
    }
    filter.status = status;
  }

  if (typeof query.search === "string" && query.search.trim()) {
    const escaped = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matchingParcels = await Parcel.find({
      trackingId: { $regex: escaped, $options: "i" },
    })
      .select("_id")
      .limit(50)
      .lean();
    const parcelIds = matchingParcels.map((parcel) => parcel._id);
    filter.$or = [
      { transactionId: { $regex: escaped, $options: "i" } },
      ...(parcelIds.length > 0 ? [{ parcelId: { $in: parcelIds } }] : []),
    ];
  }

  return filter;
};

async function* buildParcelCsvBatches(
  filter: Record<string, unknown>
): AsyncGenerator<readonly (readonly unknown[])[]> {
  let lastId: unknown = null;

  for (;;) {
    const query = lastId ? { ...filter, _id: { $lt: lastId } } : filter;
    const docs = await Parcel.find(query)
      .select(
        "_id trackingId customerId sender.name originBranchId destinationBranchId weightKg deliveryCharge paymentMode paymentStatus parcelStatus createdAt"
      )
      .sort({ _id: -1 })
      .limit(EXPORT_BATCH_SIZE)
      .lean();

    if (docs.length === 0) return;

    lastId = docs[docs.length - 1]._id;

    const branchMap = await loadBranchMap(
      docs
        .flatMap((doc) => [doc.originBranchId, doc.destinationBranchId])
        .filter(Boolean)
        .map(String)
    );
    const customerMap = await loadCustomerMap(
      docs.map((doc) => String(doc.customerId ?? ""))
    );

    yield docs.map((doc) => {
      const customer = customerMap.get(String(doc.customerId ?? ""));

      return toAdminParcelCsvRow({
        trackingId: doc.trackingId,
        senderName: doc.sender?.name || customer?.name || "",
        customerEmail: customer?.email ?? "",
        originBranch: branchLabel(branchMap.get(String(doc.originBranchId))),
        destinationBranch: branchLabel(
          branchMap.get(String(doc.destinationBranchId))
        ),
        weightKg: doc.weightKg,
        deliveryCharge: doc.deliveryCharge,
        paymentMode: doc.paymentMode,
        paymentStatus: doc.paymentStatus,
        parcelStatus: doc.parcelStatus,
        createdAt: doc.createdAt ?? null,
      });
    });

    if (docs.length < EXPORT_BATCH_SIZE) return;
  }
}

async function* buildPaymentCsvBatches(
  filter: Record<string, unknown>
): AsyncGenerator<readonly (readonly unknown[])[]> {
  let lastId: unknown = null;

  for (;;) {
    const query = lastId ? { ...filter, _id: { $lt: lastId } } : filter;
    const docs = await Payment.find(query)
      .select(
        "_id parcelId customerId transactionId amount currency paymentMethod status paidAt createdAt"
      )
      .sort({ _id: -1 })
      .limit(EXPORT_BATCH_SIZE)
      .lean();

    if (docs.length === 0) return;

    lastId = docs[docs.length - 1]._id;

    const parcelIds = Array.from(new Set(docs.map((doc) => String(doc.parcelId))));
    const parcels =
      parcelIds.length > 0
        ? await Parcel.find({ _id: { $in: parcelIds } })
            .select("_id trackingId customerId")
            .lean()
        : [];

    const parcelMap = new Map(
      parcels.map((parcel) => [
        String(parcel._id),
        {
          trackingId: parcel.trackingId,
          customerId: String(parcel.customerId ?? ""),
        },
      ])
    );

    const customerMap = await loadCustomerMap(
      docs.map((doc) => {
        const parcel = parcelMap.get(String(doc.parcelId));
        return String(doc.customerId ?? parcel?.customerId ?? "");
      })
    );

    yield docs.map((doc) => {
      const parcel = parcelMap.get(String(doc.parcelId));
      const customer = customerMap.get(
        String(doc.customerId ?? parcel?.customerId ?? "")
      );

      return toAdminPaymentCsvRow({
        id: String(doc._id),
        transactionId: doc.transactionId,
        trackingId: parcel?.trackingId ?? "",
        customerName: customer?.name ?? "",
        customerEmail: customer?.email ?? "",
        customerPhone: customer?.phone ?? "",
        paymentMethod: doc.paymentMethod,
        amount: doc.amount,
        currency: doc.currency,
        status: doc.status,
        paidAt: doc.paidAt ?? null,
        createdAt: doc.createdAt ?? null,
      });
    });

    if (docs.length < EXPORT_BATCH_SIZE) return;
  }
}

export const AdminService = {
  /**
   * Admin overview built with MongoDB aggregation. Only aggregate values and a
   * five-record slice per activity type are read, and every recent-record query
   * uses an explicit safe projection.
   */
  async getDashboardOverview(dbArg?: Db): Promise<AdminDashboardOverview> {
    const db = dbArg ?? mongoose.connection.getClient().db();

    const [
      parcelAgg,
      paymentAgg,
      userAgg,
      activeBranches,
      recentParcelDocs,
      recentPaymentDocs,
      recentAuditDocs,
    ] = await Promise.all([
      db
        .collection("parcels")
        .aggregate<{
          _id: null;
          total: number;
          booked: number;
          inTransit: number;
          awaitingDelivery: number;
          delivered: number;
          failed: number;
          cancelled: number;
        }>([
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              booked: {
                $sum: {
                  $cond: [{ $eq: ["$parcelStatus", "BOOKED"] }, 1, 0],
                },
              },
              inTransit: {
                $sum: {
                  $cond: [
                    {
                      $in: [
                        "$parcelStatus",
                        DASHBOARD_IN_TRANSIT_STATUSES,
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              awaitingDelivery: {
                $sum: {
                  $cond: [
                    {
                      $in: [
                        "$parcelStatus",
                        DASHBOARD_AWAITING_DELIVERY_STATUSES,
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              delivered: {
                $sum: {
                  $cond: [{ $eq: ["$parcelStatus", "DELIVERED"] }, 1, 0],
                },
              },
              failed: {
                $sum: {
                  $cond: [
                    { $eq: ["$parcelStatus", "DELIVERY_FAILED"] },
                    1,
                    0,
                  ],
                },
              },
              cancelled: {
                $sum: {
                  $cond: [{ $eq: ["$parcelStatus", "CANCELLED"] }, 1, 0],
                },
              },
            },
          },
        ])
        .toArray(),

      db
        .collection("payments")
        .aggregate<{
          _id: null;
          successfulAmount: number;
          pending: number;
          failed: number;
        }>([
          {
            $group: {
              _id: null,
              successfulAmount: {
                $sum: {
                  $cond: [
                    { $eq: ["$status", "PAID"] },
                    { $ifNull: ["$amount", 0] },
                    0,
                  ],
                },
              },
              pending: {
                $sum: {
                  $cond: [
                    { $in: ["$status", ["INITIATED", "PENDING"]] },
                    1,
                    0,
                  ],
                },
              },
              failed: {
                $sum: {
                  $cond: [
                    {
                      $in: [
                        "$status",
                        ["FAILED", "CANCELLED", "EXPIRED"],
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ])
        .toArray(),

      db
        .collection("user")
        .aggregate<{
          _id: null;
          activeCustomers: number;
          activeOperators: number;
        }>([
          {
            $group: {
              _id: null,
              activeCustomers: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ["$role", "CUSTOMER"] },
                        { $ne: ["$status", "SUSPENDED"] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              activeOperators: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ["$role", "OPERATOR"] },
                        { $ne: ["$status", "SUSPENDED"] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ])
        .toArray(),

      db.collection("branches").countDocuments({ isActive: true }),

      db
        .collection<DashboardParcelDoc>("parcels")
        .find(
          {},
          {
            projection: {
              trackingId: 1,
              customerId: 1,
              parcelStatus: 1,
              originBranchId: 1,
              destinationBranchId: 1,
              createdAt: 1,
            },
          }
        )
        .sort({ createdAt: -1 })
        .limit(RECENT_DASHBOARD_LIMIT)
        .toArray(),

      db
        .collection<DashboardPaymentDoc>("payments")
        .find(
          {},
          {
            projection: {
              transactionId: 1,
              amount: 1,
              currency: 1,
              paymentMethod: 1,
              status: 1,
              paidAt: 1,
              createdAt: 1,
            },
          }
        )
        .sort({ createdAt: -1 })
        .limit(RECENT_DASHBOARD_LIMIT)
        .toArray(),

      db
        .collection<DashboardAuditDoc>("audit_logs")
        .find(
          {},
          {
            projection: {
              actorUserId: 1,
              actorName: 1,
              actorRole: 1,
              action: 1,
              entityType: 1,
              entityId: 1,
              description: 1,
              createdAt: 1,
            },
          }
        )
        .sort({ createdAt: -1, _id: -1 })
        .limit(RECENT_DASHBOARD_LIMIT)
        .toArray(),
    ]);

    const customerIds = toObjectIdList(
      recentParcelDocs.map((doc) => String(doc.customerId ?? ""))
    );
    const branchIds = toObjectIdList(
      recentParcelDocs.flatMap((doc) => [
        String(doc.originBranchId ?? ""),
        String(doc.destinationBranchId ?? ""),
      ])
    );

    const customerDocs =
      customerIds.length > 0
        ? await db
            .collection<DashboardUserDoc>("user")
            .find(
              { _id: { $in: customerIds } },
              { projection: { name: 1 } }
            )
            .toArray()
        : [];
    const branchDocs =
      branchIds.length > 0
        ? await db
            .collection<DashboardBranchDoc>("branches")
            .find(
              { _id: { $in: branchIds } },
              { projection: { name: 1, branchCode: 1 } }
            )
            .toArray()
        : [];

    const customerMap = new Map<string, string | null>(
      customerDocs.map((doc) => [String(doc._id), doc.name ?? null])
    );
    const branchMap = new Map<string, AdminDashboardBranchRef>(
      branchDocs.map((doc) => [
        String(doc._id),
        {
          id: String(doc._id),
          name: doc.name ?? "",
          branchCode: doc.branchCode ?? "",
        },
      ])
    );

    const parcelStats = parcelAgg[0];
    const paymentStats = paymentAgg[0];
    const userStats = userAgg[0];

    return {
      stats: {
        parcels: {
          total: parcelStats?.total ?? 0,
          booked: parcelStats?.booked ?? 0,
          inTransit: parcelStats?.inTransit ?? 0,
          awaitingDelivery: parcelStats?.awaitingDelivery ?? 0,
          delivered: parcelStats?.delivered ?? 0,
          failed: parcelStats?.failed ?? 0,
          cancelled: parcelStats?.cancelled ?? 0,
        },
        payments: {
          successfulAmount: paymentStats?.successfulAmount ?? 0,
          pending: paymentStats?.pending ?? 0,
          failed: paymentStats?.failed ?? 0,
        },
        operations: {
          activeCustomers: userStats?.activeCustomers ?? 0,
          activeOperators: userStats?.activeOperators ?? 0,
          activeBranches,
        },
      },
      recentParcels: recentParcelDocs.map((doc) => ({
        id: String(doc._id),
        trackingId: doc.trackingId ?? "",
        customerName: customerMap.get(String(doc.customerId ?? "")) ?? null,
        parcelStatus: doc.parcelStatus ?? "",
        originBranch:
          branchMap.get(String(doc.originBranchId ?? "")) ?? null,
        destinationBranch:
          branchMap.get(String(doc.destinationBranchId ?? "")) ?? null,
        createdAt: doc.createdAt ?? null,
      })),
      recentPayments: recentPaymentDocs.map((doc) => ({
        id: String(doc._id),
        transactionId: doc.transactionId ?? "",
        amount: doc.amount ?? 0,
        currency: doc.currency ?? "BDT",
        paymentMethod: doc.paymentMethod ?? "",
        status: doc.status ?? "",
        paidAt: doc.paidAt ?? null,
        createdAt: doc.createdAt ?? null,
      })),
      recentAudit: recentAuditDocs.map((doc) => ({
        id: String(doc._id),
        actorUserId: doc.actorUserId ?? null,
        actorName: doc.actorName ?? null,
        actorRole: doc.actorRole ?? "SYSTEM",
        action: doc.action ?? "",
        entityType: doc.entityType ?? "",
        entityId: doc.entityId ?? "",
        description: doc.description ?? "",
        createdAt: doc.createdAt ?? null,
      })),
    };
  },

  async getDashboardStats() {
    const db = mongoose.connection.getClient().db();

    const [userAgg, branchAgg, parcelAgg, paymentAgg] = await Promise.all([
      db
        .collection("user")
        .aggregate([
          {
            $group: {
              _id: null,
              totalUsers: { $sum: 1 },
              totalCustomers: {
                $sum: { $cond: [{ $eq: ["$role", "CUSTOMER"] }, 1, 0] },
              },
              totalOperators: {
                $sum: { $cond: [{ $eq: ["$role", "OPERATOR"] }, 1, 0] },
              },
              totalAdmins: {
                $sum: { $cond: [{ $eq: ["$role", "ADMIN"] }, 1, 0] },
              },
              activeUsers: {
                $sum: { $cond: [{ $ne: ["$status", "SUSPENDED"] }, 1, 0] },
              },
              suspendedUsers: {
                $sum: { $cond: [{ $eq: ["$status", "SUSPENDED"] }, 1, 0] },
              },
            },
          },
        ])
        .toArray(),

      Branch.aggregate([
        {
          $group: {
            _id: null,
            totalBranches: { $sum: 1 },
            activeBranches: {
              $sum: { $cond: [{ $eq: ["$isActive", true] }, 1, 0] },
            },
            inactiveBranches: {
              $sum: { $cond: [{ $ne: ["$isActive", true] }, 1, 0] },
            },
          },
        },
      ]),

      Parcel.aggregate([
        {
          $group: {
            _id: null,
            totalParcels: { $sum: 1 },
            deliveredParcels: {
              $sum: { $cond: [{ $eq: ["$parcelStatus", "DELIVERED"] }, 1, 0] },
            },
            pendingParcels: {
              $sum: { $cond: [{ $eq: ["$parcelStatus", "BOOKED"] }, 1, 0] },
            },
            inTransitParcels: {
              $sum: {
                $cond: [
                  {
                    $in: [
                      "$parcelStatus",
                      [
                        "RECEIVED_AT_ORIGIN",
                        "DISPATCHED",
                        "RECEIVED_AT_DESTINATION",
                        "OUT_FOR_DELIVERY",
                      ],
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            failedDeliveries: {
              $sum: { $cond: [{ $eq: ["$parcelStatus", "DELIVERY_FAILED"] }, 1, 0] },
            },
            cancelledParcels: {
              $sum: { $cond: [{ $eq: ["$parcelStatus", "CANCELLED"] }, 1, 0] },
            },
            paidPrepaidParcels: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$paymentMode", "PREPAID"] },
                      { $eq: ["$paymentStatus", "PAID"] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            unpaidPrepaidParcels: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$paymentMode", "PREPAID"] },
                      { $ne: ["$paymentStatus", "PAID"] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            codPendingParcels: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$paymentMode", "COD"] },
                      { $eq: ["$paymentStatus", "COD_PENDING"] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            codCollectedParcels: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$paymentMode", "COD"] },
                      { $eq: ["$paymentStatus", "COD_COLLECTED"] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            totalCollectedCodAmount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$paymentMode", "COD"] },
                      { $eq: ["$paymentStatus", "COD_COLLECTED"] },
                    ],
                  },
                  { $ifNull: ["$codCollectedAmount", 0] },
                  0,
                ],
              },
            },
          },
        },
      ]),

      Payment.aggregate([
        {
          $group: {
            _id: null,
            gatewayPaidCount: {
              $sum: { $cond: [{ $eq: ["$status", "PAID"] }, 1, 0] },
            },
            gatewayPendingCount: {
              $sum: {
                $cond: [{ $in: ["$status", ["INITIATED", "PENDING"]] }, 1, 0],
              },
            },
            gatewayFailedCount: {
              $sum: {
                $cond: [
                  { $in: ["$status", ["FAILED", "CANCELLED", "EXPIRED"]] },
                  1,
                  0,
                ],
              },
            },
            totalPaidPrepaidAmount: {
              $sum: {
                $cond: [{ $eq: ["$status", "PAID"] }, "$amount", 0],
              },
            },
          },
        },
      ]),
    ]);

    const u = userAgg[0] ?? {};
    const b = branchAgg[0] ?? {};
    const p = parcelAgg[0] ?? {};
    const pay = paymentAgg[0] ?? {};

    return {
      users: {
        total: u.totalUsers ?? 0,
        customers: u.totalCustomers ?? 0,
        operators: u.totalOperators ?? 0,
        admins: u.totalAdmins ?? 0,
        active: u.activeUsers ?? 0,
        suspended: u.suspendedUsers ?? 0,
      },
      branches: {
        total: b.totalBranches ?? 0,
        active: b.activeBranches ?? 0,
        inactive: b.inactiveBranches ?? 0,
      },
      parcels: {
        total: p.totalParcels ?? 0,
        delivered: p.deliveredParcels ?? 0,
        pending: p.pendingParcels ?? 0,
        inTransit: p.inTransitParcels ?? 0,
        failed: p.failedDeliveries ?? 0,
        cancelled: p.cancelledParcels ?? 0,
      },
      payments: {
        paidPrepaidParcels: p.paidPrepaidParcels ?? 0,
        unpaidPrepaidParcels: p.unpaidPrepaidParcels ?? 0,
        codPendingParcels: p.codPendingParcels ?? 0,
        codCollectedParcels: p.codCollectedParcels ?? 0,
        totalCollectedCodAmount: p.totalCollectedCodAmount ?? 0,
        gatewayPaymentsAvailable: true,
        gatewayPaidCount: pay.gatewayPaidCount ?? 0,
        gatewayPendingCount: pay.gatewayPendingCount ?? 0,
        gatewayFailedCount: pay.gatewayFailedCount ?? 0,
        totalPaidPrepaidAmount: pay.totalPaidPrepaidAmount ?? 0,
      },
    };
  },

  async listAdminParcels(query: AdminParcelsQuery) {
    const filter = buildAdminParcelFilter(query);

    const page = parsePositiveInt(query.page, 1, "page");
    const limit = Math.min(parsePositiveInt(query.limit, 20, "limit"), 100);
    const skip = (page - 1) * limit;

    const [total, docs] = await Promise.all([
      Parcel.countDocuments(filter),
      Parcel.find(filter)
        .select(
          "trackingId category weightKg paymentMode parcelStatus paymentStatus deliveryCharge totalPayable codCollectedAmount deliveryAttemptCount originBranchId destinationBranchId currentBranchId createdAt updatedAt deliveredAt cancelledAt"
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    const branchIds = new Set<string>();
    for (const doc of docs) {
      if (doc.originBranchId) branchIds.add(String(doc.originBranchId));
      if (doc.destinationBranchId) branchIds.add(String(doc.destinationBranchId));
      if (doc.currentBranchId) branchIds.add(String(doc.currentBranchId));
    }

    const branchDocs =
      branchIds.size > 0
        ? await Branch.find({ _id: { $in: Array.from(branchIds) } })
            .select("name branchCode district")
            .lean()
        : [];

    const branchMap = new Map<string, BranchSummary>();
    for (const b of branchDocs) {
      branchMap.set(String(b._id), {
        id: String(b._id),
        name: b.name,
        branchCode: b.branchCode,
        district: b.district,
      });
    }

    const parcels: SafeAdminParcelDto[] = docs.map((doc) => ({
      id: String(doc._id),
      trackingId: doc.trackingId,
      category: doc.category,
      weightKg: doc.weightKg,
      paymentMode: doc.paymentMode,
      parcelStatus: doc.parcelStatus,
      paymentStatus: doc.paymentStatus,
      deliveryCharge: doc.deliveryCharge,
      totalPayable: doc.totalPayable,
      codCollectedAmount: doc.codCollectedAmount ?? null,
      deliveryAttemptCount: doc.deliveryAttemptCount ?? 0,
      originBranch: branchMap.get(String(doc.originBranchId)) ?? null,
      destinationBranch: branchMap.get(String(doc.destinationBranchId)) ?? null,
      currentBranch: doc.currentBranchId
        ? (branchMap.get(String(doc.currentBranchId)) ?? null)
        : null,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
      deliveredAt: doc.deliveredAt ?? null,
      cancelledAt: doc.cancelledAt ?? null,
    }));

    return {
      parcels,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  },

  async listAdminPayments(query: AdminPaymentsQuery) {
    const filter = await buildAdminPaymentFilter(query);

    const page = parsePositiveInt(query.page, 1, "page");
    const limit = Math.min(parsePositiveInt(query.limit, 20, "limit"), 100);
    const skip = (page - 1) * limit;

    const [total, docs] = await Promise.all([
      Payment.countDocuments(filter),
      Payment.find(filter)
        .select(
          "parcelId transactionId amount currency paymentMethod gatewayName status purpose paidAt expiresAt createdAt updatedAt"
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    const parcelIds = Array.from(new Set(docs.map((d) => String(d.parcelId))));
    const parcels =
      parcelIds.length > 0
        ? await Parcel.find({ _id: { $in: parcelIds } })
            .select("trackingId parcelStatus paymentStatus")
            .lean()
        : [];

    const parcelMap = new Map(
      parcels.map((p) => [
        String(p._id),
        {
          id: String(p._id),
          trackingId: p.trackingId,
          parcelStatus: p.parcelStatus,
          paymentStatus: p.paymentStatus,
        },
      ])
    );

    const payments = docs.map((d) => ({
      id: String(d._id),
      transactionId: d.transactionId,
      amount: d.amount,
      currency: d.currency,
      paymentMethod: d.paymentMethod,
      gatewayName: d.gatewayName,
      status: d.status,
      purpose: d.purpose,
      paidAt: d.paidAt ?? null,
      expiresAt: d.expiresAt ?? null,
      createdAt: d.createdAt,
      parcel: parcelMap.get(String(d.parcelId)) ?? null,
    }));

    return {
      payments,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  },

  async prepareAdminParcelExport(
    query: AdminParcelsQuery
  ): Promise<CsvExportPlan> {
    return {
      headers: ADMIN_PARCEL_CSV_HEADERS,
      batches: buildParcelCsvBatches(buildAdminParcelFilter(query)),
    };
  },

  async prepareAdminPaymentExport(
    query: AdminPaymentsQuery
  ): Promise<CsvExportPlan> {
    return {
      headers: ADMIN_PAYMENT_CSV_HEADERS,
      batches: buildPaymentCsvBatches(await buildAdminPaymentFilter(query)),
    };
  },
};

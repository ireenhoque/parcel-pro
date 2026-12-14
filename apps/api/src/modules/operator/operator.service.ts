import mongoose from "mongoose";
import { ObjectId, type Db } from "mongodb";
import type { AuthUser } from "../user/user.types.js";

type HttpError = Error & { statusCode: number };

const httpError = (statusCode: number, message: string): HttpError => {
  const error = new Error(message) as HttpError;
  error.statusCode = statusCode;
  return error;
};

const idStr = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  if (value instanceof ObjectId) return value.toHexString();
  return String(value);
};

const ACTION_QUEUE_LIMIT = 8;
const RECENT_ACTIVITY_LIMIT = 10;

/**
 * Operator actions are derived from the same status/branch rules enforced by
 * ParcelService. The dashboard only labels the next step; it never performs a
 * transition itself and does not introduce new workflow states.
 */
export type OperatorNextAction =
  | "RECEIVE_AT_ORIGIN"
  | "DISPATCH"
  | "RECEIVE_AT_DESTINATION"
  | "OUT_FOR_DELIVERY"
  | "COMPLETE_DELIVERY";

export interface OperatorDashboardStats {
  awaitingOriginReceipt: number;
  readyForDispatch: number;
  awaitingDestinationReceipt: number;
  outForDelivery: number;
  failedDeliveries: number;
  deliveredToday: number;
}

export interface OperatorBranchRef {
  id: string;
  name: string;
  branchCode: string;
}

export interface OperatorActionItem {
  id: string;
  trackingId: string;
  parcelStatus: string;
  nextAction: OperatorNextAction | null;
  requiresAdminReview: boolean;
  deliveryAttemptCount: number;
  originBranch: OperatorBranchRef | null;
  destinationBranch: OperatorBranchRef | null;
  createdAt: Date | null;
}

export interface OperatorActivityItem {
  id: string;
  parcelId: string;
  trackingId: string;
  status: string;
  location: string;
  createdAt: Date | null;
}

export interface OperatorDashboardOverview {
  hasAssignedBranch: boolean;
  stats: OperatorDashboardStats;
  actionQueue: OperatorActionItem[];
  recentActivity: OperatorActivityItem[];
}

interface StatsAggregationResult {
  _id: null;
  awaitingOriginReceipt: number;
  readyForDispatch: number;
  awaitingDestinationReceipt: number;
  outForDelivery: number;
  failedDeliveries: number;
  deliveredToday: number;
}

interface ActionQueueDoc {
  _id: ObjectId;
  trackingId?: string;
  parcelStatus?: string;
  deliveryAttemptCount?: number;
  originBranchId?: ObjectId | null;
  destinationBranchId?: ObjectId | null;
  currentBranchId?: ObjectId | null;
  createdAt?: Date;
}

interface ActivityDoc {
  _id: ObjectId;
  parcelId?: ObjectId;
  trackingId?: string;
  status?: string;
  location?: string;
  createdAt?: Date;
}

interface BranchRefDoc {
  _id: ObjectId;
  name?: string;
  branchCode?: string;
}

const emptyStats = (): OperatorDashboardStats => ({
  awaitingOriginReceipt: 0,
  readyForDispatch: 0,
  awaitingDestinationReceipt: 0,
  outForDelivery: 0,
  failedDeliveries: 0,
  deliveredToday: 0,
});

const unassignedOverview = (): OperatorDashboardOverview => ({
  hasAssignedBranch: false,
  stats: emptyStats(),
  actionQueue: [],
  recentActivity: [],
});

const deriveNextAction = (
  doc: ActionQueueDoc,
  branchId: string
): { nextAction: OperatorNextAction | null; requiresAdminReview: boolean } => {
  const origin = idStr(doc.originBranchId);
  const destination = idStr(doc.destinationBranchId);
  const current = idStr(doc.currentBranchId);
  const attempts = doc.deliveryAttemptCount ?? 0;

  switch (doc.parcelStatus) {
    case "BOOKED":
      return {
        nextAction: origin === branchId ? "RECEIVE_AT_ORIGIN" : null,
        requiresAdminReview: false,
      };
    case "RECEIVED_AT_ORIGIN":
      if (origin !== branchId || current !== branchId) {
        return { nextAction: null, requiresAdminReview: false };
      }
      return {
        // Same-branch bookings skip interbranch dispatch and go straight out.
        nextAction:
          origin === destination ? "OUT_FOR_DELIVERY" : "DISPATCH",
        requiresAdminReview: false,
      };
    case "DISPATCHED":
      return {
        nextAction:
          destination === branchId ? "RECEIVE_AT_DESTINATION" : null,
        requiresAdminReview: false,
      };
    case "RECEIVED_AT_DESTINATION":
      return {
        nextAction:
          destination === branchId && current === branchId
            ? "OUT_FOR_DELIVERY"
            : null,
        requiresAdminReview: false,
      };
    case "OUT_FOR_DELIVERY":
      return {
        nextAction:
          destination === branchId ? "COMPLETE_DELIVERY" : null,
        requiresAdminReview: false,
      };
    case "DELIVERY_FAILED":
      if (destination !== branchId || current !== branchId) {
        return { nextAction: null, requiresAdminReview: false };
      }
      if (attempts >= 3) {
        return { nextAction: null, requiresAdminReview: true };
      }
      return { nextAction: "OUT_FOR_DELIVERY", requiresAdminReview: false };
    default:
      return { nextAction: null, requiresAdminReview: false };
  }
};

/**
 * Branch-scoped operator overview. The operator and branch are always derived
 * from the authenticated server session; no client-supplied branch id is read.
 *
 * Counts are computed with a single MongoDB aggregation over parcels related to
 * the assigned branch. Status buckets are mutually exclusive because each
 * parcel has exactly one current status:
 * - awaitingOriginReceipt: BOOKED at the assigned origin branch
 * - readyForDispatch: RECEIVED_AT_ORIGIN at origin/current, excluding same-branch
 * - awaitingDestinationReceipt: DISPATCHED toward the assigned destination
 * - outForDelivery: OUT_FOR_DELIVERY at the assigned destination
 * - failedDeliveries: DELIVERY_FAILED at the assigned destination
 * - deliveredToday: DELIVERED at the assigned destination during the server day
 *
 * Only a small action queue and a small activity slice are read, each with an
 * explicit safe projection (no sender/receiver/customer/payment fields).
 */
export const getOperatorDashboard = async (
  user: AuthUser,
  dbArg?: Db,
  now: Date = new Date()
): Promise<OperatorDashboardOverview> => {
  if (user.role !== "OPERATOR") {
    throw httpError(403, "Operator role required");
  }

  const branchId =
    typeof user.branchId === "string" ? user.branchId.trim() : "";
  if (!branchId || !ObjectId.isValid(branchId)) {
    return unassignedOverview();
  }

  const db = dbArg ?? mongoose.connection.getClient().db();
  const branchObjectId = new ObjectId(branchId);

  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfTomorrow = new Date(startOfToday);
  startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);

  const statsAgg = await db
    .collection("parcels")
    .aggregate<StatsAggregationResult>([
      {
        $match: {
          $or: [
            { originBranchId: branchObjectId },
            { destinationBranchId: branchObjectId },
            { currentBranchId: branchObjectId },
          ],
        },
      },
      {
        $group: {
          _id: null,
          awaitingOriginReceipt: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$parcelStatus", "BOOKED"] },
                    { $eq: ["$originBranchId", branchObjectId] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          readyForDispatch: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$parcelStatus", "RECEIVED_AT_ORIGIN"] },
                    { $eq: ["$originBranchId", branchObjectId] },
                    { $eq: ["$currentBranchId", branchObjectId] },
                    { $ne: ["$originBranchId", "$destinationBranchId"] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          awaitingDestinationReceipt: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$parcelStatus", "DISPATCHED"] },
                    { $eq: ["$destinationBranchId", branchObjectId] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          outForDelivery: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$parcelStatus", "OUT_FOR_DELIVERY"] },
                    { $eq: ["$destinationBranchId", branchObjectId] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          failedDeliveries: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$parcelStatus", "DELIVERY_FAILED"] },
                    { $eq: ["$destinationBranchId", branchObjectId] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          deliveredToday: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$parcelStatus", "DELIVERED"] },
                    { $eq: ["$destinationBranchId", branchObjectId] },
                    { $gte: ["$deliveredAt", startOfToday] },
                    { $lt: ["$deliveredAt", startOfTomorrow] },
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
    .toArray();

  const aggregation = statsAgg[0];

  const [actionDocs, activityDocs] = await Promise.all([
    db
      .collection<ActionQueueDoc>("parcels")
      .aggregate<ActionQueueDoc>([
        {
          $match: {
            $or: [
              { parcelStatus: "BOOKED", originBranchId: branchObjectId },
              {
                parcelStatus: "RECEIVED_AT_ORIGIN",
                originBranchId: branchObjectId,
                currentBranchId: branchObjectId,
              },
              { parcelStatus: "DISPATCHED", destinationBranchId: branchObjectId },
              {
                parcelStatus: "RECEIVED_AT_DESTINATION",
                destinationBranchId: branchObjectId,
                currentBranchId: branchObjectId,
              },
              {
                parcelStatus: "OUT_FOR_DELIVERY",
                destinationBranchId: branchObjectId,
              },
              {
                parcelStatus: "DELIVERY_FAILED",
                destinationBranchId: branchObjectId,
                currentBranchId: branchObjectId,
              },
            ],
          },
        },
        {
          $addFields: {
            _priority: {
              $switch: {
                branches: [
                  {
                    case: {
                      $and: [
                        { $eq: ["$parcelStatus", "DELIVERY_FAILED"] },
                        {
                          $lt: [
                            { $ifNull: ["$deliveryAttemptCount", 0] },
                            3,
                          ],
                        },
                      ],
                    },
                    then: 1,
                  },
                  {
                    case: { $eq: ["$parcelStatus", "DELIVERY_FAILED"] },
                    then: 2,
                  },
                  {
                    case: { $eq: ["$parcelStatus", "BOOKED"] },
                    then: 3,
                  },
                  {
                    case: { $eq: ["$parcelStatus", "DISPATCHED"] },
                    then: 4,
                  },
                  {
                    case: { $eq: ["$parcelStatus", "RECEIVED_AT_ORIGIN"] },
                    then: 5,
                  },
                  {
                    case: { $eq: ["$parcelStatus", "RECEIVED_AT_DESTINATION"] },
                    then: 6,
                  },
                  {
                    case: { $eq: ["$parcelStatus", "OUT_FOR_DELIVERY"] },
                    then: 7,
                  },
                ],
                default: 99,
              },
            },
          },
        },
        { $sort: { _priority: 1, createdAt: 1 } },
        { $limit: ACTION_QUEUE_LIMIT },
        {
          $project: {
            _id: 1,
            trackingId: 1,
            parcelStatus: 1,
            deliveryAttemptCount: 1,
            originBranchId: 1,
            destinationBranchId: 1,
            currentBranchId: 1,
            createdAt: 1,
          },
        },
      ])
      .toArray(),
    db
      .collection<ActivityDoc>("tracking_histories")
      .find(
        { branchId: branchObjectId },
        {
          projection: {
            _id: 1,
            parcelId: 1,
            trackingId: 1,
            status: 1,
            location: 1,
            createdAt: 1,
          },
        }
      )
      .sort({ createdAt: -1 })
      .limit(RECENT_ACTIVITY_LIMIT)
      .toArray(),
  ]);

  const branchIds = new Set<string>();
  for (const doc of actionDocs) {
    for (const value of [
      doc.originBranchId,
      doc.destinationBranchId,
    ]) {
      if (value instanceof ObjectId) branchIds.add(value.toHexString());
    }
  }

  const branchDocs =
    branchIds.size > 0
      ? await db
          .collection<BranchRefDoc>("branches")
          .find(
            { _id: { $in: Array.from(branchIds).map((id) => new ObjectId(id)) } },
            { projection: { _id: 1, name: 1, branchCode: 1 } }
          )
          .toArray()
      : [];

  const branchMap = new Map<string, OperatorBranchRef>(
    branchDocs.map((branch) => [
      branch._id.toHexString(),
      {
        id: branch._id.toHexString(),
        name: String(branch.name ?? ""),
        branchCode: String(branch.branchCode ?? ""),
      },
    ])
  );

  const actionQueue: OperatorActionItem[] = actionDocs.map((doc) => {
    const { nextAction, requiresAdminReview } = deriveNextAction(
      doc,
      branchId
    );
    const origin = doc.originBranchId
      ? branchMap.get(idStr(doc.originBranchId)) ?? null
      : null;
    const destination = doc.destinationBranchId
      ? branchMap.get(idStr(doc.destinationBranchId)) ?? null
      : null;

    return {
      id: doc._id.toHexString(),
      trackingId: String(doc.trackingId ?? ""),
      parcelStatus: String(doc.parcelStatus ?? ""),
      nextAction,
      requiresAdminReview,
      deliveryAttemptCount: doc.deliveryAttemptCount ?? 0,
      originBranch: origin,
      destinationBranch: destination,
      createdAt: doc.createdAt ?? null,
    };
  });

  return {
    hasAssignedBranch: true,
    stats: {
      awaitingOriginReceipt: aggregation?.awaitingOriginReceipt ?? 0,
      readyForDispatch: aggregation?.readyForDispatch ?? 0,
      awaitingDestinationReceipt:
        aggregation?.awaitingDestinationReceipt ?? 0,
      outForDelivery: aggregation?.outForDelivery ?? 0,
      failedDeliveries: aggregation?.failedDeliveries ?? 0,
      deliveredToday: aggregation?.deliveredToday ?? 0,
    },
    actionQueue,
    recentActivity: activityDocs.map((doc) => ({
      id: doc._id.toHexString(),
      parcelId: idStr(doc.parcelId),
      trackingId: String(doc.trackingId ?? ""),
      status: String(doc.status ?? ""),
      location: String(doc.location ?? ""),
      createdAt: doc.createdAt ?? null,
    })),
  };
};

export const OperatorService = { getOperatorDashboard };

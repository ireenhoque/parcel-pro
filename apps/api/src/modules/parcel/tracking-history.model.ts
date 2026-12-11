import mongoose, { Schema } from "mongoose";

export interface ITrackingHistory {
  parcelId: mongoose.Types.ObjectId;
  trackingId: string;
  status: string;
  note?: string;
  location: string;
  branchId?: mongoose.Types.ObjectId | null;
  actorUserId?: string | null;
  actorRole?: "CUSTOMER" | "OPERATOR" | "ADMIN" | "SYSTEM" | null;
  isPublic: boolean;
  createdAt?: Date;
}

const trackingHistorySchema = new Schema<ITrackingHistory>(
  {
    parcelId: { type: Schema.Types.ObjectId, ref: "Parcel", required: true, index: true },
    trackingId: { type: String, required: true, index: true },
    status: { type: String, required: true },
    note: { type: String, default: "" },
    location: { type: String, required: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", default: null },
    actorUserId: { type: String, default: null },
    actorRole: { type: String, enum: ["CUSTOMER", "OPERATOR", "ADMIN", "SYSTEM", null], default: null },
    isPublic: { type: Boolean, default: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

trackingHistorySchema.index({ parcelId: 1, createdAt: 1 });
trackingHistorySchema.index({ trackingId: 1, createdAt: 1 });

export const TrackingHistory = mongoose.model<ITrackingHistory>("TrackingHistory", trackingHistorySchema);

import mongoose, { Schema } from "mongoose";
import type { IParcel } from "./parcel.interface.js";

const contactSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    district: { type: String, required: true, trim: true },
    area: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const parcelSchema = new Schema<IParcel>(
  {
    trackingId: { type: String, required: true, unique: true },
    customerId: { type: String, required: true },
    sender: { type: contactSchema, required: true },
    receiver: { type: contactSchema, required: true },
    originBranchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true },
    destinationBranchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true },
    currentBranchId: { type: Schema.Types.ObjectId, ref: "Branch", default: null },
    category: {
      type: String,
      enum: ["DOCUMENT", "PARCEL", "ELECTRONICS", "FRAGILE", "OTHER"],
      required: true,
    },
    description: { type: String, trim: true, default: "" },
    weightKg: { type: Number, required: true, min: 0.1, max: 30 },
    declaredValue: { type: Number, default: 0, min: 0 },
    deliveryInstructions: { type: String, trim: true, default: "" },
    paymentMode: { type: String, enum: ["PREPAID", "COD"], required: true },
    parcelStatus: {
      type: String,
      enum: [
        "BOOKED",
        "RECEIVED_AT_ORIGIN",
        "DISPATCHED",
        "RECEIVED_AT_DESTINATION",
        "OUT_FOR_DELIVERY",
        "DELIVERED",
        "DELIVERY_FAILED",
        "CANCELLED",
      ],
      default: "BOOKED",
    },
    deliveryCharge: { type: Number, required: true, min: 0 },
    codCollectionAmount: { type: Number, default: 0, min: 0 },
    totalPayable: { type: Number, required: true, min: 0 },
    paymentStatus: {
      type: String,
      enum: ["UNPAID", "PENDING", "PAID", "EXPIRED", "COD_PENDING", "COD_COLLECTED"],
      required: true,
    },
    deliveryAttemptCount: { type: Number, default: 0, min: 0, max: 3 },
    codCollectedAmount: { type: Number, default: null, min: 0 },
    paymentDeadlineAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
    paidTransactionId: { type: String, default: null },
    deliveredAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    cancelledBy: { type: String, default: null },
    cancelReason: { type: String, default: null },
  },
  { timestamps: true }
);

parcelSchema.index({ customerId: 1, createdAt: -1 });
parcelSchema.index({ originBranchId: 1, parcelStatus: 1, createdAt: -1 });
parcelSchema.index({ destinationBranchId: 1, parcelStatus: 1, createdAt: -1 });
parcelSchema.index({ currentBranchId: 1, parcelStatus: 1, createdAt: -1 });
parcelSchema.index({ parcelStatus: 1, createdAt: -1 });

export const Parcel = mongoose.model<IParcel>("Parcel", parcelSchema);

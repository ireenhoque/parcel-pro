import mongoose, { Schema } from "mongoose";
import type { IPayment } from "./payment.interface.js";

const paymentSchema = new Schema<IPayment>(
  {
    parcelId: { type: Schema.Types.ObjectId, ref: "Parcel", required: true },
    customerId: { type: String, required: true },
    transactionId: { type: String, required: true, unique: true },
    gatewayTransactionId: { type: String, default: null },
    valId: { type: String, default: null },
    sessionKey: { type: String, default: null },
    amount: { type: Number, required: true, min: 1 },
    currency: { type: String, required: true, default: "BDT" },
    paymentMethod: {
      type: String,
      enum: ["SSLCOMMERZ", "COD"],
      required: true,
      default: "SSLCOMMERZ",
    },
    gatewayName: { type: String, required: true, default: "SSLCOMMERZ" },
    status: {
      type: String,
      enum: ["INITIATED", "PENDING", "PAID", "FAILED", "CANCELLED", "EXPIRED"],
      required: true,
      default: "INITIATED",
    },
    purpose: {
      type: String,
      enum: ["PREPAID_DELIVERY_CHARGE"],
      required: true,
      default: "PREPAID_DELIVERY_CHARGE",
    },
    gatewayResponse: { type: Schema.Types.Mixed, default: null },
    failureReason: { type: String, default: null },
    paidAt: { type: Date, default: null },
    parcelSyncedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

paymentSchema.index({ parcelId: 1, createdAt: -1 });
paymentSchema.index({ customerId: 1, createdAt: -1 });
paymentSchema.index({ valId: 1 }, { sparse: true });
paymentSchema.index({ status: 1, createdAt: -1 });

export const Payment = mongoose.model<IPayment>("Payment", paymentSchema);

export type ParcelCategory = "DOCUMENT" | "PARCEL" | "ELECTRONICS" | "FRAGILE" | "OTHER";
export type ParcelStatus =
  | "BOOKED"
  | "RECEIVED_AT_ORIGIN"
  | "DISPATCHED"
  | "RECEIVED_AT_DESTINATION"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "DELIVERY_FAILED"
  | "CANCELLED";
export type PaymentMode = "PREPAID" | "COD";
export type PaymentStatus = "UNPAID" | "PENDING" | "PAID" | "EXPIRED" | "COD_PENDING" | "COD_COLLECTED";

export interface ContactInfo {
  name: string;
  phone: string;
  address: string;
  district: string;
  area: string;
}

import type { Types } from "mongoose";

export interface IParcel {
  trackingId: string;
  customerId: string;
  sender: ContactInfo;
  receiver: ContactInfo;
  originBranchId: Types.ObjectId | string;
  destinationBranchId: Types.ObjectId | string;
  currentBranchId?: Types.ObjectId | string | null;
  category: ParcelCategory;
  description?: string;
  weightKg: number;
  declaredValue?: number;
  deliveryInstructions?: string;
  paymentMode: PaymentMode;
  parcelStatus: ParcelStatus;
  deliveryCharge: number;
  codCollectionAmount: number;
  totalPayable: number;
  paymentStatus: PaymentStatus;
  deliveryAttemptCount: number;
  codCollectedAmount?: number | null;
  paymentDeadlineAt?: Date | null;
  paidAt?: Date | null;
  paidTransactionId?: string | null;
  deliveredAt?: Date | null;
  cancelledAt?: Date | null;
  cancelledBy?: string | null;
  cancelReason?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

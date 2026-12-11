import type { Types } from "mongoose";

export type GatewayPaymentStatus =
  | "INITIATED"
  | "PENDING"
  | "PAID"
  | "FAILED"
  | "CANCELLED"
  | "EXPIRED";

export type PaymentMethod = "SSLCOMMERZ" | "COD";

export type PaymentPurpose = "PREPAID_DELIVERY_CHARGE";

export interface SanitizedGatewayResponse {
  status?: string;
  tranId?: string;
  valId?: string;
  bankTranId?: string;
  amount?: string;
  currencyType?: string;
  cardType?: string;
  cardIssuer?: string;
  tranDate?: string;
  validatedOn?: string;
  sessionKey?: string;
  error?: string;
}

export interface IPayment {
  parcelId: Types.ObjectId | string;
  customerId: string;
  transactionId: string;
  gatewayTransactionId?: string | null;
  valId?: string | null;
  sessionKey?: string | null;
  amount: number;
  currency: string;
  paymentMethod: PaymentMethod;
  gatewayName: string;
  status: GatewayPaymentStatus;
  purpose: PaymentPurpose;
  gatewayResponse?: SanitizedGatewayResponse | null;
  failureReason?: string | null;
  paidAt?: Date | null;
  parcelSyncedAt?: Date | null;
  expiresAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

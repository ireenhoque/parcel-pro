export type UserRole = "CUSTOMER" | "OPERATOR" | "ADMIN";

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

export type PaymentStatus =
  | "UNPAID"
  | "PENDING"
  | "PAID"
  | "EXPIRED"
  | "COD_PENDING"
  | "COD_COLLECTED";

export type GatewayPaymentStatus =
  | "INITIATED"
  | "PENDING"
  | "PAID"
  | "FAILED"
  | "CANCELLED"
  | "EXPIRED";

export type PaymentMethod = "SSLCOMMERZ" | "COD";

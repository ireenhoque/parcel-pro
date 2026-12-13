export const ADMIN_PARCEL_CSV_HEADERS = [
  "Tracking ID",
  "Sender Name",
  "Customer Email",
  "Origin Branch",
  "Destination Branch",
  "Weight (kg)",
  "Delivery Charge (BDT)",
  "Payment Method",
  "Payment Status",
  "Parcel Status",
  "Created At",
] as const;

export interface AdminParcelCsvSource {
  trackingId: string;
  senderName?: string | null;
  customerEmail?: string | null;
  originBranch?: string | null;
  destinationBranch?: string | null;
  weightKg?: number | null;
  deliveryCharge?: number | null;
  paymentMode?: string | null;
  paymentStatus?: string | null;
  parcelStatus?: string | null;
  createdAt?: Date | string | null;
}

export const toAdminParcelCsvRow = (
  source: AdminParcelCsvSource
): unknown[] => [
  source.trackingId,
  source.senderName ?? "",
  source.customerEmail ?? "",
  source.originBranch ?? "",
  source.destinationBranch ?? "",
  source.weightKg ?? "",
  source.deliveryCharge ?? "",
  source.paymentMode ?? "",
  source.paymentStatus ?? "",
  source.parcelStatus ?? "",
  source.createdAt ?? "",
];

export const ADMIN_PAYMENT_CSV_HEADERS = [
  "Payment ID",
  "Transaction ID",
  "Tracking ID",
  "Customer Name",
  "Customer Email",
  "Customer Phone",
  "Payment Method",
  "Amount",
  "Currency",
  "Status",
  "Payment Date",
  "Created At",
] as const;

export interface AdminPaymentCsvSource {
  id: string;
  transactionId: string;
  trackingId?: string | null;
  customerName?: string | null;
  customerEmail?: string | null;
  customerPhone?: string | null;
  paymentMethod?: string | null;
  amount?: number | null;
  currency?: string | null;
  status?: string | null;
  paidAt?: Date | string | null;
  createdAt?: Date | string | null;
}

export const toAdminPaymentCsvRow = (
  source: AdminPaymentCsvSource
): unknown[] => [
  source.id,
  source.transactionId,
  source.trackingId ?? "",
  source.customerName ?? "",
  source.customerEmail ?? "",
  source.customerPhone ?? "",
  source.paymentMethod ?? "",
  source.amount ?? "",
  source.currency ?? "",
  source.status ?? "",
  source.paidAt ?? "",
  source.createdAt ?? "",
];

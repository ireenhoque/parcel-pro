export type Branch = {
  _id: string;
  branchCode: string;
  name: string;
  address: string;
  district: string;
  area: string;
  phone: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type PricingConfig = {
  name: string;
  isActive: boolean;
  dhakaSameCityBaseCharge: number;
  outsideDhakaBaseCharge: number;
  baseWeightKg: number;
  extraPerKgOrPartial: number;
  maxWeightKg: number;
  currency: "BDT";
};


export type Parcel = {
  _id: string;
  trackingId: string;
  customerId?: string;
  sender: { name: string; phone: string; address: string; district: string; area: string };
  receiver: { name: string; phone: string; address: string; district: string; area: string };
  originBranchId: string;
  destinationBranchId: string;
  currentBranchId?: string | null;
  category: string;
  description?: string;
  weightKg: number;
  declaredValue?: number;
  deliveryInstructions?: string;
  paymentMode: "PREPAID" | "COD";
  parcelStatus: string;
  deliveryCharge: number;
  codCollectionAmount: number;
  totalPayable: number;
  paymentStatus: string;
  deliveryAttemptCount: number;
  codCollectedAmount?: number | null;
  paymentDeadlineAt?: string | null;
  paidAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  deliveredAt?: string | null;
};

export type TrackingEvent = {
  status: string;
  note?: string;
  location: string;
  createdAt?: string;
  timestamp?: string;
  isPublic?: boolean;
  actorRole?: string | null;
};

export type UserAccount = {
  id: string;
  name: string;
  email: string;
  role: "CUSTOMER" | "OPERATOR" | "ADMIN";
  phone?: string | null;
  employeeId?: string | null;
  branchId?: string | null;
  status: "ACTIVE" | "SUSPENDED";
  createdAt?: string;
  updatedAt?: string;
};

export type PaginatedUsersResponse = {
  users: UserAccount[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type AdminStats = {
  users: {
    total: number;
    customers: number;
    operators: number;
    admins: number;
    active: number;
    suspended: number;
  };
  branches: {
    total: number;
    active: number;
    inactive: number;
  };
  parcels: {
    total: number;
    delivered: number;
    pending: number;
    inTransit: number;
    failed: number;
    cancelled: number;
  };
  payments: {
    paidPrepaidParcels: number;
    unpaidPrepaidParcels: number;
    codPendingParcels: number;
    codCollectedParcels: number;
    totalCollectedCodAmount: number;
    gatewayPaymentsAvailable: boolean;
    gatewayPaidCount?: number;
    gatewayPendingCount?: number;
    gatewayFailedCount?: number;
    totalPaidPrepaidAmount?: number;
  };
};

export type AdminBranchSummary = {
  id: string;
  name: string;
  branchCode: string;
  district: string;
};

export type AdminParcel = {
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
  originBranch: AdminBranchSummary | null;
  destinationBranch: AdminBranchSummary | null;
  currentBranch: AdminBranchSummary | null;
  createdAt?: string;
  updatedAt?: string;
  deliveredAt: string | null;
  cancelledAt: string | null;
};

export type PaginationMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type PaginatedBranchesResponse = {
  branches: Branch[];
  pagination: PaginationMeta;
};

export type PaginatedParcelsResponse = {
  parcels: Parcel[];
  pagination: PaginationMeta;
};

export type PaginatedAdminParcelsResponse = {
  parcels: AdminParcel[];
  pagination: PaginationMeta;
};

export type GatewayPayment = {
  _id?: string;
  id?: string;
  parcelId: string;
  trackingId?: string | null;
  transactionId: string;
  amount: number;
  currency: string;
  paymentMethod: "SSLCOMMERZ" | "COD";
  gatewayName: string;
  status: "INITIATED" | "PENDING" | "PAID" | "FAILED" | "CANCELLED" | "EXPIRED";
  purpose: string;
  paidAt?: string | null;
  expiresAt?: string | null;
  createdAt?: string;
};

export type PaginatedPaymentsResponse = {
  payments: GatewayPayment[];
  pagination: PaginationMeta;
};

export type AdminDashboardStats = {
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
};

export type AdminDashboardBranchRef = {
  id: string;
  name: string;
  branchCode: string;
};

export type AdminDashboardRecentParcel = {
  id: string;
  trackingId: string;
  customerName: string | null;
  parcelStatus: string;
  originBranch: AdminDashboardBranchRef | null;
  destinationBranch: AdminDashboardBranchRef | null;
  createdAt: string | null;
};

export type AdminDashboardRecentPayment = {
  id: string;
  transactionId: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  status: GatewayPayment["status"];
  paidAt: string | null;
  createdAt: string | null;
};

export type AdminDashboardRecentAudit = {
  id: string;
  actorUserId: string | null;
  actorName: string | null;
  actorRole: AuditLogEntry["actorRole"];
  action: string;
  entityType: string;
  entityId: string;
  description: string;
  createdAt: string | null;
};

export type AdminDashboardResponse = {
  stats: AdminDashboardStats;
  recentParcels: AdminDashboardRecentParcel[];
  recentPayments: AdminDashboardRecentPayment[];
  recentAudit: AdminDashboardRecentAudit[];
};

export type AdminParcelDetailBranch = {
  id: string;
  name: string;
  branchCode: string;
  district: string;
  area: string;
};

export type AdminParcelDetailContact = {
  name: string;
  phone: string;
  address: string;
  district: string;
  area: string;
};

export type AdminParcelDetailCustomer = {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: string;
};

export type AdminParcelDetailActor = {
  id: string;
  name: string;
};

export type AdminParcelDetailHistoryEntry = {
  id: string;
  status: string;
  note: string;
  location: string;
  branch: AdminParcelDetailBranch | null;
  actorRole: "CUSTOMER" | "OPERATOR" | "ADMIN" | "SYSTEM" | null;
  actor: AdminParcelDetailActor | null;
  isPublic: boolean;
  createdAt: string | null;
};

export type AdminParcelDetailPayment = {
  id: string;
  transactionId: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  gatewayName: string;
  status: GatewayPayment["status"];
  purpose: string;
  failureReason: string | null;
  paidAt: string | null;
  expiresAt: string | null;
  createdAt: string | null;
};

export type AdminParcelDetailParcel = {
  id: string;
  trackingId: string;
  parcelStatus: string;
  category: string;
  weightKg: number;
  description: string;
  declaredValue: number;
  deliveryInstructions: string;
  paymentMode: "PREPAID" | "COD";
  paymentStatus: string;
  deliveryCharge: number;
  codCollectionAmount: number;
  totalPayable: number;
  codCollectedAmount: number | null;
  deliveryAttemptCount: number;
  paymentDeadlineAt: string | null;
  paidAt: string | null;
  paidTransactionId: string | null;
  deliveredAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  sender: AdminParcelDetailContact;
  receiver: AdminParcelDetailContact;
  customer: AdminParcelDetailCustomer | null;
  originBranch: AdminParcelDetailBranch | null;
  destinationBranch: AdminParcelDetailBranch | null;
  currentBranch: AdminParcelDetailBranch | null;
  resolution: {
    cancelledAt: string | null;
    cancelReason: string | null;
    cancelledBy: AdminParcelDetailActor | null;
  };
  failure: {
    attemptCount: number;
    maxAttempts: number;
    lastFailedAt: string | null;
    lastNote: string | null;
    lastLocation: string | null;
  };
};

export type AdminParcelDetailResponse = {
  parcel: AdminParcelDetailParcel;
  actions: {
    canCancel: boolean;
    canReturnToBranch: boolean;
  };
  paymentSummary: {
    gatewayPaymentCount: number;
    paidCount: number;
    failedCount: number;
    totalPaidAmount: number;
    recentStatus: GatewayPayment["status"] | null;
  };
  payments: AdminParcelDetailPayment[];
  history: AdminParcelDetailHistoryEntry[];
};

export type CustomerDashboardStats = {
  totalParcels: number;
  inTransit: number;
  awaitingDelivery: number;
  delivered: number;
};

export type CustomerDashboardBranch = {
  id: string;
  name: string;
  branchCode: string;
  district: string;
  area: string;
};

export type CustomerDashboardParcel = {
  id: string;
  trackingId: string;
  parcelStatus: string;
  destinationBranch: CustomerDashboardBranch | null;
  createdAt: string | null;
};

export type CustomerDashboardPayment = {
  id: string;
  transactionId: string;
  amount: number;
  currency: string;
  status: GatewayPayment["status"];
  paidAt: string | null;
  createdAt: string | null;
};

export type CustomerDashboardResponse = {
  stats: CustomerDashboardStats;
  recentParcels: CustomerDashboardParcel[];
  recentPayments: CustomerDashboardPayment[];
};

export type OperatorDashboardStats = {
  awaitingOriginReceipt: number;
  readyForDispatch: number;
  awaitingDestinationReceipt: number;
  outForDelivery: number;
  failedDeliveries: number;
  deliveredToday: number;
};

export type OperatorNextAction =
  | "RECEIVE_AT_ORIGIN"
  | "DISPATCH"
  | "RECEIVE_AT_DESTINATION"
  | "OUT_FOR_DELIVERY"
  | "COMPLETE_DELIVERY";

export type OperatorBranchRef = {
  id: string;
  name: string;
  branchCode: string;
};

export type OperatorActionItem = {
  id: string;
  trackingId: string;
  parcelStatus: string;
  nextAction: OperatorNextAction | null;
  requiresAdminReview: boolean;
  deliveryAttemptCount: number;
  originBranch: OperatorBranchRef | null;
  destinationBranch: OperatorBranchRef | null;
  createdAt: string | null;
};

export type OperatorActivityItem = {
  id: string;
  parcelId: string;
  trackingId: string;
  status: string;
  location: string;
  createdAt: string | null;
};

export type OperatorDashboardResponse = {
  hasAssignedBranch: boolean;
  stats: OperatorDashboardStats;
  actionQueue: OperatorActionItem[];
  recentActivity: OperatorActivityItem[];
};

export type PaymentLookupResponse = {
  payment: {
    id: string;
    parcelId: string;
    transactionId: string;
    amount: number;
    currency: string;
    paymentMethod: "SSLCOMMERZ" | "COD";
    gatewayName: string;
    status: "INITIATED" | "PENDING" | "PAID" | "FAILED" | "CANCELLED" | "EXPIRED";
    paidAt: string | null;
    expiresAt: string | null;
    createdAt?: string;
  };
  parcel: {
    _id: string;
    trackingId: string;
    parcelStatus: string;
    paymentMode: "PREPAID" | "COD";
    paymentStatus: string;
    totalPayable: number;
    paidAt?: string | null;
  } | null;
};

export type AdminPayment = {
  id: string;
  transactionId: string;
  amount: number;
  currency: string;
  paymentMethod: "SSLCOMMERZ" | "COD";
  gatewayName: string;
  status: "INITIATED" | "PENDING" | "PAID" | "FAILED" | "CANCELLED" | "EXPIRED";
  purpose: string;
  paidAt: string | null;
  expiresAt: string | null;
  createdAt?: string;
  parcel: {
    id: string;
    trackingId: string;
    parcelStatus: string;
    paymentStatus: string;
  } | null;
};

export type PaginatedAdminPaymentsResponse = {
  payments: AdminPayment[];
  pagination: PaginationMeta;
};

export type AuditLogEntry = {
  id: string;
  actorUserId: string | null;
  actorName: string | null;
  actorRole: "CUSTOMER" | "OPERATOR" | "ADMIN" | "SYSTEM";
  action: string;
  entityType: string;
  entityId: string;
  description: string;
  metadata: Record<string, string | number | boolean | null>;
  ipAddress: string | null;
  createdAt?: string | null;
};

export type PaginatedAuditLogsResponse = {
  logs: AuditLogEntry[];
  pagination: PaginationMeta;
};

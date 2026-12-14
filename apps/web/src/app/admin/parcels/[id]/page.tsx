"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Banknote,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  MapPin,
  Package,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Truck,
  UserRound,
  XCircle,
} from "lucide-react";

import { RequireRole } from "@/components/auth/require-role";
import {
  ADMIN_NAV_ITEMS,
  DashboardShell,
} from "@/components/dashboard/dashboard-shell";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api";
import type {
  AdminParcelDetailBranch,
  AdminParcelDetailContact,
  AdminParcelDetailResponse,
} from "@/lib/types";

const PARCEL_STATUS_STYLES: Record<string, string> = {
  BOOKED: "bg-slate-100 text-slate-700",
  RECEIVED_AT_ORIGIN: "bg-blue-100 text-blue-800",
  DISPATCHED: "bg-indigo-100 text-indigo-800",
  RECEIVED_AT_DESTINATION: "bg-violet-100 text-violet-800",
  OUT_FOR_DELIVERY: "bg-amber-100 text-amber-800",
  DELIVERED: "bg-emerald-100 text-emerald-800",
  DELIVERY_FAILED: "bg-red-100 text-red-800",
  CANCELLED: "bg-zinc-100 text-zinc-700",
};

const PAYMENT_STATUS_STYLES: Record<string, string> = {
  UNPAID: "bg-slate-100 text-slate-700",
  PENDING: "bg-amber-100 text-amber-800",
  INITIATED: "bg-amber-100 text-amber-800",
  PAID: "bg-emerald-100 text-emerald-800",
  EXPIRED: "bg-orange-100 text-orange-800",
  COD_PENDING: "bg-blue-100 text-blue-800",
  COD_COLLECTED: "bg-emerald-100 text-emerald-800",
  FAILED: "bg-red-100 text-red-800",
  CANCELLED: "bg-zinc-100 text-zinc-700",
};

const ROLE_STYLES: Record<string, string> = {
  ADMIN: "bg-primary/10 text-primary",
  OPERATOR: "bg-blue-100 text-blue-800",
  CUSTOMER: "bg-emerald-100 text-emerald-800",
  SYSTEM: "bg-muted text-muted-foreground",
};

const formatStatus = (status: string): string =>
  status
    .toLowerCase()
    .split("_")
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
    .join(" ");

const formatDate = (value?: string | null): string => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
};

const formatDateTime = (value?: string | null): string => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
};

const formatCurrency = (value: number, currency = "BDT"): string =>
  `৳${value.toLocaleString()} ${currency}`;

const StatusBadge = ({
  status,
  styles,
}: {
  status: string;
  styles: Record<string, string>;
}) => (
  <span
    className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${
      styles[status] ?? "bg-muted text-foreground"
    }`}
  >
    {formatStatus(status)}
  </span>
);

const Field = ({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) => (
  <div>
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="mt-1 text-sm font-medium text-foreground">{value}</dd>
  </div>
);

const ContactCard = ({
  title,
  contact,
}: {
  title: string;
  contact: AdminParcelDetailContact;
}) => (
  <div className="rounded-lg border border-border p-4">
    <p className="text-sm font-semibold text-foreground">{title}</p>
    <p className="mt-1 text-sm">{contact.name}</p>
    <p className="text-sm text-muted-foreground">{contact.phone}</p>
    <p className="mt-1 text-xs text-muted-foreground">
      {contact.address}, {contact.area}, {contact.district}
    </p>
  </div>
);

const BranchRow = ({
  label,
  branch,
}: {
  label: string;
  branch: AdminParcelDetailBranch | null;
}) => (
  <div className="rounded-lg border border-border p-3">
    <p className="text-xs text-muted-foreground">{label}</p>
    {branch ? (
      <>
        <p className="mt-1 text-sm font-medium text-foreground">{branch.name}</p>
        <p className="text-xs text-muted-foreground">
          {branch.branchCode} • {branch.area}, {branch.district}
        </p>
      </>
    ) : (
      <p className="mt-1 text-sm text-muted-foreground">Not assigned</p>
    )}
  </div>
);

function AdminParcelDetailContent() {
  const params = useParams<{ id: string }>();
  const parcelId = String(params?.id ?? "");

  const [data, setData] = useState<AdminParcelDetailResponse | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [note, setNote] = useState("");
  const [actionBusy, setActionBusy] = useState<"CANCEL" | "RETURN_TO_BRANCH" | null>(
    null
  );
  const [actionMessage, setActionMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!parcelId) return;
    let cancelled = false;

    (async () => {
      try {
        const result = await apiRequest<AdminParcelDetailResponse>(
          `/api/v1/admin/parcels/${encodeURIComponent(parcelId)}`
        );
        if (cancelled) return;
        setData(result);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load parcel details"
        );
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [parcelId, reloadKey]);

  const refresh = () => {
    setError(null);
    setReloadKey((key) => key + 1);
  };

  const resolve = async (action: "CANCEL" | "RETURN_TO_BRANCH") => {
    if (!data) return;

    const confirmation =
      action === "CANCEL"
        ? `Cancel parcel ${data.parcel.trackingId}? This cannot be undone.`
        : `Return parcel ${data.parcel.trackingId} to ${
            data.parcel.destinationBranch?.name ?? "the destination branch"
          } for manual handling?`;
    if (!window.confirm(confirmation)) return;

    setActionBusy(action);
    setActionMessage(null);
    try {
      await apiRequest(
        `/api/v1/parcels/admin/${encodeURIComponent(parcelId)}/resolve`,
        {
          method: "POST",
          body: JSON.stringify({ action, note }),
        }
      );
      setNote("");
      setActionMessage({
        type: "success",
        text:
          action === "CANCEL"
            ? "Parcel cancelled and the audit trail was updated."
            : "Parcel returned to the destination branch for manual handling.",
      });
      setReloadKey((key) => key + 1);
    } catch (err) {
      setActionMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Resolution action failed",
      });
    } finally {
      setActionBusy(null);
    }
  };

  const parcel = data?.parcel ?? null;

  return (
    <DashboardShell role="ADMIN" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <Button variant="outline" size="sm" asChild className="mb-4">
              <Link href="/admin/parcels">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to parcels
              </Link>
            </Button>
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">
              Admin parcel detail
            </p>
            <h1 className="mt-1 flex flex-wrap items-center gap-3 text-3xl font-semibold tracking-tight">
              <span className="font-mono text-2xl">
                {parcel?.trackingId ?? "Loading..."}
              </span>
              {parcel ? (
                <>
                  <StatusBadge
                    status={parcel.parcelStatus}
                    styles={PARCEL_STATUS_STYLES}
                  />
                  <StatusBadge
                    status={parcel.paymentStatus}
                    styles={PAYMENT_STATUS_STYLES}
                  />
                </>
              ) : null}
            </h1>
            {parcel ? (
              <p className="mt-1 text-sm text-muted-foreground">
                {formatStatus(parcel.category)} • {parcel.weightKg} kg • Booked{" "}
                {formatDateTime(parcel.createdAt)}
              </p>
            ) : null}
          </div>
          <Button variant="outline" size="sm" onClick={refresh}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </Button>
        </div>

        {error && data ? (
          <div
            className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
            role="alert"
          >
            <span>{error}</span>
            <Button size="sm" variant="outline" onClick={refresh}>
              Retry
            </Button>
          </div>
        ) : null}

        {!loaded ? (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              Loading parcel details...
            </CardContent>
          </Card>
        ) : !data || !parcel ? (
          <Card>
            <CardHeader>
              <CardTitle>Parcel unavailable</CardTitle>
              <CardDescription>
                {error ?? "The requested parcel could not be found."}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button size="sm" onClick={refresh}>
                Try again
              </Button>
              <Button size="sm" variant="outline" asChild>
                <Link href="/admin/parcels">Back to parcels</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 xl:grid-cols-3">
            <div className="space-y-6 xl:col-span-2">
              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                  <div>
                    <CardTitle className="text-lg">Parcel information</CardTitle>
                    <CardDescription>
                      Shipment contents, billing, and booking metadata
                    </CardDescription>
                  </div>
                  <Package className="h-5 w-5 text-primary" aria-hidden="true" />
                </CardHeader>
                <CardContent className="space-y-5">
                  <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <Field label="Type" value={formatStatus(parcel.category)} />
                    <Field label="Weight" value={`${parcel.weightKg} kg`} />
                    <Field
                      label="Declared value"
                      value={formatCurrency(parcel.declaredValue)}
                    />
                    <Field
                      label="Delivery charge"
                      value={formatCurrency(parcel.deliveryCharge)}
                    />
                    <Field
                      label="COD amount"
                      value={
                        parcel.paymentMode === "COD"
                          ? formatCurrency(parcel.codCollectionAmount)
                          : "Not applicable"
                      }
                    />
                    <Field
                      label="Total payable"
                      value={formatCurrency(parcel.totalPayable)}
                    />
                    <Field
                      label="Booking date"
                      value={formatDateTime(parcel.createdAt)}
                    />
                    <Field
                      label="Delivered at"
                      value={formatDateTime(parcel.deliveredAt)}
                    />
                    <Field
                      label="Delivery attempts"
                      value={`${parcel.deliveryAttemptCount}/${parcel.failure.maxAttempts}`}
                    />
                  </dl>

                  {parcel.description ? (
                    <div className="rounded-lg border border-border bg-muted/20 p-3 text-sm">
                      <p className="text-xs text-muted-foreground">Description</p>
                      <p className="mt-1">{parcel.description}</p>
                    </div>
                  ) : null}
                  {parcel.deliveryInstructions ? (
                    <div className="rounded-lg border border-border bg-muted/20 p-3 text-sm">
                      <p className="text-xs text-muted-foreground">
                        Delivery instructions
                      </p>
                      <p className="mt-1">{parcel.deliveryInstructions}</p>
                    </div>
                  ) : null}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <ContactCard title="Sender" contact={parcel.sender} />
                    <ContactCard title="Receiver" contact={parcel.receiver} />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                  <div>
                    <CardTitle className="text-lg">Payment information</CardTitle>
                    <CardDescription>
                      Parcel billing state and gateway attempts
                    </CardDescription>
                  </div>
                  <Banknote className="h-5 w-5 text-primary" aria-hidden="true" />
                </CardHeader>
                <CardContent className="space-y-5">
                  <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Field label="Payment mode" value={parcel.paymentMode} />
                    <Field
                      label="Payment status"
                      value={
                        <StatusBadge
                          status={parcel.paymentStatus}
                          styles={PAYMENT_STATUS_STYLES}
                        />
                      }
                    />
                    <Field
                      label="Paid at"
                      value={formatDateTime(parcel.paidAt)}
                    />
                    <Field
                      label="Transaction reference"
                      value={parcel.paidTransactionId ?? "—"}
                    />
                    <Field
                      label="COD collected"
                      value={
                        parcel.codCollectedAmount !== null
                          ? formatCurrency(parcel.codCollectedAmount)
                          : "—"
                      }
                    />
                    <Field
                      label="Payment deadline"
                      value={formatDateTime(parcel.paymentDeadlineAt)}
                    />
                    <Field
                      label="Gateway paid total"
                      value={formatCurrency(data.paymentSummary.totalPaidAmount)}
                    />
                    <Field
                      label="Gateway attempts"
                      value={`${data.paymentSummary.gatewayPaymentCount} (${data.paymentSummary.paidCount} paid, ${data.paymentSummary.failedCount} failed)`}
                    />
                  </dl>

                  <div>
                    <p className="mb-2 text-sm font-semibold">
                      Gateway transactions
                    </p>
                    {data.payments.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                        No online payment attempts recorded for this parcel.
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-border">
                        <table className="min-w-full text-left text-sm">
                          <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                            <tr>
                              <th className="px-3 py-2 font-medium">Reference</th>
                              <th className="px-3 py-2 font-medium">Amount</th>
                              <th className="px-3 py-2 font-medium">Method</th>
                              <th className="px-3 py-2 font-medium">Status</th>
                              <th className="px-3 py-2 font-medium">Date</th>
                            </tr>
                          </thead>
                          <tbody>
                            {data.payments.map((payment) => (
                              <tr
                                key={payment.id}
                                className="border-b border-border align-top last:border-0"
                              >
                                <td className="px-3 py-3">
                                  <p className="font-mono text-xs font-medium">
                                    {payment.transactionId}
                                  </p>
                                  {payment.failureReason ? (
                                    <p className="mt-1 text-xs text-destructive">
                                      {payment.failureReason}
                                    </p>
                                  ) : null}
                                </td>
                                <td className="whitespace-nowrap px-3 py-3">
                                  {formatCurrency(
                                    payment.amount,
                                    payment.currency
                                  )}
                                </td>
                                <td className="px-3 py-3 text-xs text-muted-foreground">
                                  {payment.gatewayName} • {payment.paymentMethod}
                                </td>
                                <td className="px-3 py-3">
                                  <StatusBadge
                                    status={payment.status}
                                    styles={PAYMENT_STATUS_STYLES}
                                  />
                                </td>
                                <td className="whitespace-nowrap px-3 py-3 text-xs text-muted-foreground">
                                  {formatDateTime(
                                    payment.paidAt ?? payment.createdAt
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                  <div>
                    <CardTitle className="text-lg">Tracking timeline</CardTitle>
                    <CardDescription>
                      Chronological status history, including internal notes
                    </CardDescription>
                  </div>
                  <Clock className="h-5 w-5 text-primary" aria-hidden="true" />
                </CardHeader>
                <CardContent>
                  {data.history.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                      No tracking history recorded for this parcel.
                    </div>
                  ) : (
                    <ol className="relative space-y-5 border-l border-border pl-5">
                      {data.history.map((entry) => (
                        <li key={entry.id} className="relative">
                          <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge
                              status={entry.status}
                              styles={PARCEL_STATUS_STYLES}
                            />
                            <span className="text-xs text-muted-foreground">
                              {formatDateTime(entry.createdAt)}
                            </span>
                            {entry.actorRole ? (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                  ROLE_STYLES[entry.actorRole] ??
                                  "bg-muted text-muted-foreground"
                                }`}
                              >
                                {entry.actor?.name ?? entry.actorRole}
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1 text-sm text-foreground">
                            {entry.note || "No additional note."}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            <MapPin
                              className="mr-1 inline h-3 w-3"
                              aria-hidden="true"
                            />
                            {entry.location}
                            {entry.branch
                              ? ` • ${entry.branch.name} (${entry.branch.branchCode})`
                              : ""}
                          </p>
                        </li>
                      ))}
                    </ol>
                  )}
                </CardContent>
              </Card>
            </div>

            <div className="space-y-6">
              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                  <div>
                    <CardTitle className="text-lg">Customer</CardTitle>
                    <CardDescription>Account that booked this parcel</CardDescription>
                  </div>
                  <UserRound
                    className="h-5 w-5 text-primary"
                    aria-hidden="true"
                  />
                </CardHeader>
                <CardContent>
                  {parcel.customer ? (
                    <div className="space-y-2 text-sm">
                      <p className="font-medium">{parcel.customer.name}</p>
                      <p className="text-muted-foreground">
                        {parcel.customer.email}
                      </p>
                      <p className="text-muted-foreground">
                        {parcel.customer.phone || "No phone on file"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Account status:{" "}
                        <span className="font-medium">
                          {parcel.customer.status || "UNKNOWN"}
                        </span>
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Customer account details are unavailable.
                    </p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                  <div>
                    <CardTitle className="text-lg">Branch routing</CardTitle>
                    <CardDescription>Origin, destination, and current hold</CardDescription>
                  </div>
                  <Building2
                    className="h-5 w-5 text-primary"
                    aria-hidden="true"
                  />
                </CardHeader>
                <CardContent className="space-y-3">
                  <BranchRow label="Origin branch" branch={parcel.originBranch} />
                  <BranchRow
                    label="Destination branch"
                    branch={parcel.destinationBranch}
                  />
                  <BranchRow
                    label="Current branch"
                    branch={parcel.currentBranch}
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                  <div>
                    <CardTitle className="text-lg">Administrative actions</CardTitle>
                    <CardDescription>
                      Manual resolution for failed or in-network parcels
                    </CardDescription>
                  </div>
                  <ShieldAlert
                    className="h-5 w-5 text-primary"
                    aria-hidden="true"
                  />
                </CardHeader>
                <CardContent className="space-y-4">
                  {parcel.resolution.cancelledAt ? (
                    <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
                      <p className="font-medium text-foreground">
                        Cancelled {formatDateTime(parcel.resolution.cancelledAt)}
                      </p>
                      <p className="mt-1 text-muted-foreground">
                        {parcel.resolution.cancelReason || "No reason recorded."}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        By{" "}
                        {parcel.resolution.cancelledBy?.name ??
                          "an administrator"}
                      </p>
                    </div>
                  ) : null}

                  {parcel.failure.attemptCount > 0 ? (
                    <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
                      <p className="font-medium text-destructive">
                        Delivery attempts: {parcel.failure.attemptCount}/
                        {parcel.failure.maxAttempts}
                      </p>
                      {parcel.failure.lastNote ? (
                        <p className="mt-1 text-muted-foreground">
                          {parcel.failure.lastNote}
                        </p>
                      ) : null}
                      {parcel.failure.lastLocation ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {parcel.failure.lastLocation} •{" "}
                          {formatDateTime(parcel.failure.lastFailedAt)}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {actionMessage ? (
                    <div
                      className={`rounded-lg border p-3 text-sm ${
                        actionMessage.type === "success"
                          ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-800"
                          : "border-destructive/30 bg-destructive/5 text-destructive"
                      }`}
                      role={actionMessage.type === "error" ? "alert" : "status"}
                    >
                      {actionMessage.text}
                    </div>
                  ) : null}

                  {data.actions.canCancel || data.actions.canReturnToBranch ? (
                    <>
                      <label className="block text-sm">
                        <span className="mb-1 block font-medium">
                          Admin note (optional)
                        </span>
                        <Input
                          value={note}
                          onChange={(event) => setNote(event.target.value)}
                          placeholder="Reason or handling instructions"
                          disabled={actionBusy !== null}
                        />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {data.actions.canReturnToBranch ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={actionBusy !== null}
                            onClick={() => void resolve("RETURN_TO_BRANCH")}
                          >
                            <RotateCcw
                              className="h-4 w-4"
                              aria-hidden="true"
                            />
                            {actionBusy === "RETURN_TO_BRANCH"
                              ? "Working..."
                              : "Return to destination"}
                          </Button>
                        ) : null}
                        {data.actions.canCancel ? (
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={actionBusy !== null}
                            onClick={() => void resolve("CANCEL")}
                          >
                            <XCircle
                              className="h-4 w-4"
                              aria-hidden="true"
                            />
                            {actionBusy === "CANCEL"
                              ? "Working..."
                              : "Cancel parcel"}
                          </Button>
                        ) : null}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        No automated return or refund is performed. These
                        actions record an admin resolution in the parcel history.
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No administrative resolution actions are available for the
                      current parcel status.
                    </p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Delivery status</CardTitle>
                  <CardDescription>Current operational checkpoints</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex items-center gap-2">
                    {parcel.parcelStatus === "DELIVERED" ? (
                      <CheckCircle2
                        className="h-4 w-4 text-emerald-600"
                        aria-hidden="true"
                      />
                    ) : parcel.parcelStatus === "DELIVERY_FAILED" ? (
                      <ShieldAlert
                        className="h-4 w-4 text-destructive"
                        aria-hidden="true"
                      />
                    ) : (
                      <Truck
                        className="h-4 w-4 text-primary"
                        aria-hidden="true"
                      />
                    )}
                    <span className="font-medium">
                      {formatStatus(parcel.parcelStatus)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <CreditCard className="h-4 w-4" aria-hidden="true" />
                    <span>{formatStatus(parcel.paymentStatus)}</span>
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Clock className="h-4 w-4" aria-hidden="true" />
                    <span>Booked {formatDate(parcel.createdAt)}</span>
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {parcel.currentBranch?.name ??
                        parcel.destinationBranch?.name ??
                        "No current branch"}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}

export default function AdminParcelDetailPage() {
  return (
    <RequireRole allowedRoles={["ADMIN"]}>
      <AdminParcelDetailContent />
    </RequireRole>
  );
}

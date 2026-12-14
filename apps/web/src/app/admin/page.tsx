"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  BadgeDollarSign,
  Banknote,
  Building2,
  CreditCard,
  Package,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  Users,
  Wallet,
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
import { apiRequest } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import type {
  AdminDashboardRecentParcel,
  AdminDashboardResponse,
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
  PAID: "bg-emerald-100 text-emerald-800",
  PENDING: "bg-amber-100 text-amber-800",
  INITIATED: "bg-amber-100 text-amber-800",
  FAILED: "bg-red-100 text-red-800",
  CANCELLED: "bg-zinc-100 text-zinc-700",
  EXPIRED: "bg-orange-100 text-orange-800",
};

const AUDIT_ROLE_STYLES: Record<string, string> = {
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

const routeLabel = (parcel: AdminDashboardRecentParcel): string => {
  const origin = parcel.originBranch?.name;
  const destination = parcel.destinationBranch?.name;
  if (!origin && !destination) return "—";
  return `${origin ?? "—"} → ${destination ?? "—"}`;
};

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

const StatTile = ({
  label,
  value,
}: {
  label: string;
  value: number | null;
}) => (
  <div className="rounded-lg border border-border p-3">
    <p className="text-xs text-muted-foreground">{label}</p>
    <p className="mt-1 text-2xl font-semibold">
      {value === null ? "—" : value.toLocaleString()}
    </p>
  </div>
);

const QuickAction = ({
  href,
  label,
  description,
  icon: Icon,
}: {
  href: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}) => (
  <Link
    href={href}
    className="group flex items-start gap-3 rounded-xl border border-border p-3 transition-colors hover:border-primary/40 hover:bg-muted/50"
  >
    <span className="rounded-lg bg-primary/10 p-2 text-primary">
      <Icon className="h-4 w-4" aria-hidden />
    </span>
    <span>
      <span className="block text-sm font-medium text-foreground group-hover:text-primary">
        {label}
      </span>
      <span className="mt-0.5 block text-xs text-muted-foreground">
        {description}
      </span>
    </span>
  </Link>
);

const EmptyState = ({
  icon: Icon,
  title,
  description,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  title: string;
  description: string;
}) => (
  <div className="rounded-lg border border-dashed border-border p-8 text-center">
    <Icon className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden />
    <h2 className="mt-3 text-base font-semibold">{title}</h2>
    <p className="mt-1 text-sm text-muted-foreground">{description}</p>
  </div>
);

function AdminDashboardContent() {
  const { data: session } = authClient.useSession();
  const [data, setData] = useState<AdminDashboardResponse | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const result = await apiRequest<AdminDashboardResponse>(
          "/api/v1/admin/dashboard"
        );
        if (cancelled) return;
        setData(result);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load dashboard data"
        );
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const handleRetry = () => {
    setError(null);
    setLoaded(false);
    setReloadKey((key) => key + 1);
  };

  const stats = data?.stats ?? null;
  const parcelStats = stats?.parcels ?? null;
  const paymentStats = stats?.payments ?? null;
  const operations = stats?.operations ?? null;
  const loadedValue = (value: number | undefined): number | null =>
    loaded && value !== undefined ? value : null;

  return (
    <DashboardShell role="ADMIN" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">
              Admin Dashboard
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">
              Welcome, {session?.user?.name ?? "Administrator"}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Live operations overview of parcels, payments, and network
              capacity.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/admin/parcels">
                <Package className="h-4 w-4" aria-hidden="true" />
                Manage parcels
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/admin/users">
                <Users className="h-4 w-4" aria-hidden="true" />
                Manage users
              </Link>
            </Button>
          </div>
        </div>

        {error ? (
          <div
            className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
            role="alert"
          >
            <span>{error}</span>
            <Button size="sm" variant="outline" onClick={handleRetry}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </Button>
          </div>
        ) : null}

        {!loaded && !error ? (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              Loading dashboard overview...
            </CardContent>
          </Card>
        ) : null}

        {loaded && data ? (
          <div className="space-y-6">
            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                  <CardTitle className="text-lg">Parcel pipeline</CardTitle>
                  <CardDescription>
                    All parcels grouped by their current delivery stage
                  </CardDescription>
                </div>
                <Package className="h-5 w-5 text-primary" aria-hidden="true" />
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-7">
                <StatTile
                  label="Total"
                  value={loadedValue(parcelStats?.total)}
                />
                <StatTile
                  label="Booked"
                  value={loadedValue(parcelStats?.booked)}
                />
                <StatTile
                  label="In transit"
                  value={loadedValue(parcelStats?.inTransit)}
                />
                <StatTile
                  label="Awaiting delivery"
                  value={loadedValue(parcelStats?.awaitingDelivery)}
                />
                <StatTile
                  label="Delivered"
                  value={loadedValue(parcelStats?.delivered)}
                />
                <StatTile
                  label="Failed delivery"
                  value={loadedValue(parcelStats?.failed)}
                />
                <StatTile
                  label="Cancelled"
                  value={loadedValue(parcelStats?.cancelled)}
                />
              </CardContent>
            </Card>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                  <div>
                    <CardTitle className="text-lg">Payment health</CardTitle>
                    <CardDescription>
                      Verified gateway collections and outstanding attempts
                    </CardDescription>
                  </div>
                  <Banknote
                    className="h-5 w-5 text-primary"
                    aria-hidden="true"
                  />
                </CardHeader>
                <CardContent className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-xs text-muted-foreground">
                      Successful amount
                    </p>
                    <p className="mt-1 text-2xl font-semibold">
                      {paymentStats
                        ? `৳${paymentStats.successfulAmount.toLocaleString()}`
                        : "—"}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      BDT collected
                    </p>
                  </div>
                  <StatTile
                    label="Pending"
                    value={loadedValue(paymentStats?.pending)}
                  />
                  <StatTile
                    label="Failed"
                    value={loadedValue(paymentStats?.failed)}
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                  <div>
                    <CardTitle className="text-lg">Network operations</CardTitle>
                    <CardDescription>
                      Active accounts and branches available for dispatch
                    </CardDescription>
                  </div>
                  <ShieldCheck
                    className="h-5 w-5 text-primary"
                    aria-hidden="true"
                  />
                </CardHeader>
                <CardContent className="grid gap-3 sm:grid-cols-3">
                  <StatTile
                    label="Active customers"
                    value={loadedValue(operations?.activeCustomers)}
                  />
                  <StatTile
                    label="Active operators"
                    value={loadedValue(operations?.activeOperators)}
                  />
                  <StatTile
                    label="Active branches"
                    value={loadedValue(operations?.activeBranches)}
                  />
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Quick actions</CardTitle>
                <CardDescription>Routine administrative workflows</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                <QuickAction
                  href="/admin/parcels"
                  label="Manage parcels"
                  description="Search, filter, and export parcel records"
                  icon={Package}
                />
                <QuickAction
                  href="/admin/users"
                  label="Manage users"
                  description="Review roles and account status"
                  icon={Users}
                />
                <QuickAction
                  href="/admin/branches"
                  label="Manage branches"
                  description="Create and update branch coverage"
                  icon={Building2}
                />
                <QuickAction
                  href="/admin/payments"
                  label="Review payments"
                  description="Audit gateway transactions"
                  icon={CreditCard}
                />
                <QuickAction
                  href="/admin/pricing"
                  label="Pricing rules"
                  description="Maintain delivery charge tiers"
                  icon={BadgeDollarSign}
                />
                <QuickAction
                  href="/admin/audit-logs"
                  label="Audit logs"
                  description="Trace administrative activity"
                  icon={ScrollText}
                />
              </CardContent>
            </Card>

            <div className="grid gap-6 xl:grid-cols-2">
              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                  <div>
                    <CardTitle className="text-lg">Recent parcels</CardTitle>
                    <CardDescription>
                      Latest bookings across all branches
                    </CardDescription>
                  </div>
                  <Button variant="ghost" size="sm" asChild>
                    <Link href="/admin/parcels">View all</Link>
                  </Button>
                </CardHeader>
                <CardContent>
                  {data.recentParcels.length === 0 ? (
                    <EmptyState
                      icon={Package}
                      title="No parcels yet"
                      description="New bookings will appear here as customers create them."
                    />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full text-left text-sm">
                        <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                          <tr>
                            <th className="py-2 pr-4 font-medium">Tracking</th>
                            <th className="py-2 pr-4 font-medium">Customer</th>
                            <th className="py-2 pr-4 font-medium">Status</th>
                            <th className="py-2 pr-4 font-medium">Route</th>
                            <th className="py-2 font-medium">Booked</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.recentParcels.map((parcel) => (
                            <tr
                              key={parcel.id}
                              className="border-b border-border align-top last:border-0"
                            >
                              <td className="py-3 pr-4">
                                <Link
                                  href={`/admin/parcels/${parcel.id}`}
                                  className="font-mono text-xs font-medium text-primary underline-offset-4 hover:underline"
                                >
                                  {parcel.trackingId}
                                </Link>
                              </td>
                              <td className="py-3 pr-4 text-muted-foreground">
                                {parcel.customerName ?? "—"}
                              </td>
                              <td className="py-3 pr-4">
                                <StatusBadge
                                  status={parcel.parcelStatus}
                                  styles={PARCEL_STATUS_STYLES}
                                />
                              </td>
                              <td className="py-3 pr-4 text-muted-foreground">
                                {routeLabel(parcel)}
                              </td>
                              <td className="whitespace-nowrap py-3 text-muted-foreground">
                                {formatDate(parcel.createdAt)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                  <div>
                    <CardTitle className="text-lg">Recent payments</CardTitle>
                    <CardDescription>
                      Latest gateway attempts and their current state
                    </CardDescription>
                  </div>
                  <Button variant="ghost" size="sm" asChild>
                    <Link href="/admin/payments">View all</Link>
                  </Button>
                </CardHeader>
                <CardContent>
                  {data.recentPayments.length === 0 ? (
                    <EmptyState
                      icon={Wallet}
                      title="No payments yet"
                      description="Online payment attempts will appear here once recorded."
                    />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full text-left text-sm">
                        <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                          <tr>
                            <th className="py-2 pr-4 font-medium">Reference</th>
                            <th className="py-2 pr-4 font-medium">Amount</th>
                            <th className="py-2 pr-4 font-medium">Method</th>
                            <th className="py-2 pr-4 font-medium">Status</th>
                            <th className="py-2 font-medium">Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.recentPayments.map((payment) => (
                            <tr
                              key={payment.id}
                              className="border-b border-border align-top last:border-0"
                            >
                              <td className="py-3 pr-4">
                                <Link
                                  href="/admin/payments"
                                  className="font-mono text-xs font-medium text-primary underline-offset-4 hover:underline"
                                >
                                  {payment.transactionId}
                                </Link>
                              </td>
                              <td className="whitespace-nowrap py-3 pr-4 font-medium">
                                ৳{payment.amount.toLocaleString()}{" "}
                                <span className="text-xs font-normal text-muted-foreground">
                                  {payment.currency}
                                </span>
                              </td>
                              <td className="py-3 pr-4 text-muted-foreground">
                                {payment.paymentMethod || "—"}
                              </td>
                              <td className="py-3 pr-4">
                                <StatusBadge
                                  status={payment.status}
                                  styles={PAYMENT_STATUS_STYLES}
                                />
                              </td>
                              <td className="whitespace-nowrap py-3 text-muted-foreground">
                                {formatDate(payment.paidAt ?? payment.createdAt)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                  <CardTitle className="text-lg">Recent audit activity</CardTitle>
                  <CardDescription>
                    Latest administrative and system events
                  </CardDescription>
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/admin/audit-logs">Open audit logs</Link>
                </Button>
              </CardHeader>
              <CardContent>
                {data.recentAudit.length === 0 ? (
                  <EmptyState
                    icon={ScrollText}
                    title="No audit events yet"
                    description="Administrative actions will be recorded here."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-left text-sm">
                      <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                        <tr>
                          <th className="py-2 pr-4 font-medium">Actor</th>
                          <th className="py-2 pr-4 font-medium">Action</th>
                          <th className="py-2 pr-4 font-medium">Entity</th>
                          <th className="py-2 pr-4 font-medium">Description</th>
                          <th className="py-2 font-medium">When</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.recentAudit.map((entry) => (
                          <tr
                            key={entry.id}
                            className="border-b border-border align-top last:border-0"
                          >
                            <td className="py-3 pr-4">
                              <span className="font-medium text-foreground">
                                {entry.actorName ?? "System"}
                              </span>
                              <span
                                className={`ml-2 inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                  AUDIT_ROLE_STYLES[entry.actorRole] ??
                                  "bg-muted text-muted-foreground"
                                }`}
                              >
                                {entry.actorRole}
                              </span>
                            </td>
                            <td className="py-3 pr-4 font-mono text-xs">
                              {entry.action || "—"}
                            </td>
                            <td className="py-3 pr-4 text-muted-foreground">
                              <span className="font-medium text-foreground">
                                {entry.entityType || "—"}
                              </span>
                              {entry.entityId ? (
                                <span className="ml-1 font-mono text-xs text-muted-foreground">
                                  {entry.entityId}
                                </span>
                              ) : null}
                            </td>
                            <td className="max-w-xs py-3 pr-4 text-muted-foreground">
                              {entry.description || "—"}
                            </td>
                            <td className="whitespace-nowrap py-3 text-muted-foreground">
                              {formatDateTime(entry.createdAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        ) : null}
      </div>
    </DashboardShell>
  );
}

export default function AdminDashboardPage() {
  return (
    <RequireRole allowedRoles={["ADMIN"]}>
      <AdminDashboardContent />
    </RequireRole>
  );
}

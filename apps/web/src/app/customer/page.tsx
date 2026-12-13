"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Package,
  PackagePlus,
  RefreshCw,
  Search,
  Truck,
  Wallet,
} from "lucide-react";

import { RequireRole } from "@/components/auth/require-role";
import {
  CUSTOMER_NAV_ITEMS,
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
  CustomerDashboardPayment,
  CustomerDashboardResponse,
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

const destinationLabel = (
  parcel: CustomerDashboardResponse["recentParcels"][number]
): string => {
  const branch = parcel.destinationBranch;
  if (!branch) return "—";
  const location = branch.area ? `${branch.area}, ${branch.district}` : branch.district;
  return `${branch.name} — ${location}`;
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

const StatCard = ({
  label,
  value,
  icon: Icon,
  iconClassName,
}: {
  label: string;
  value: number | null;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  iconClassName: string;
}) => (
  <Card>
    <CardHeader className="flex flex-row items-center justify-between pb-2">
      <CardDescription>{label}</CardDescription>
      <Icon className={`h-4 w-4 ${iconClassName}`} aria-hidden />
    </CardHeader>
    <CardContent>
      <p className="text-3xl font-semibold">
        {value === null ? "—" : value.toLocaleString()}
      </p>
    </CardContent>
  </Card>
);

const paymentDate = (payment: CustomerDashboardPayment): string =>
  formatDate(payment.paidAt ?? payment.createdAt);

function CustomerDashboardContent() {
  const { data: session } = authClient.useSession();
  const [data, setData] = useState<CustomerDashboardResponse | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const result = await apiRequest<CustomerDashboardResponse>(
          "/api/v1/customer/dashboard"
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
  const statValue = (key: keyof NonNullable<typeof stats>): number | null =>
    loaded && stats ? stats[key] : null;

  return (
    <DashboardShell role="CUSTOMER" navItems={CUSTOMER_NAV_ITEMS}>
      <div className="space-y-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">
              Customer Dashboard
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">
              Welcome back, {session?.user?.name ?? "Customer"}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              A quick overview of your parcels, deliveries, and payments.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/book-parcel">
                <PackagePlus className="h-4 w-4" aria-hidden="true" />
                Book a parcel
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/track">
                <Search className="h-4 w-4" aria-hidden="true" />
                Track a parcel
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/my-parcels">View all parcels</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/customer/payments">
                <Wallet className="h-4 w-4" aria-hidden="true" />
                Payment history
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
            <Button
              size="sm"
              variant="outline"
              onClick={handleRetry}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </Button>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total parcels"
            value={statValue("totalParcels")}
            icon={Package}
            iconClassName="text-primary"
          />
          <StatCard
            label="In transit"
            value={statValue("inTransit")}
            icon={Truck}
            iconClassName="text-blue-600"
          />
          <StatCard
            label="Awaiting delivery"
            value={statValue("awaitingDelivery")}
            icon={Clock}
            iconClassName="text-amber-600"
          />
          <StatCard
            label="Delivered"
            value={statValue("delivered")}
            icon={CheckCircle2}
            iconClassName="text-emerald-600"
          />
        </div>

        {!loaded && !error ? (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              Loading your dashboard...
            </CardContent>
          </Card>
        ) : null}

        {loaded && data ? (
          <div className="space-y-6">
            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                  <CardTitle className="text-lg">Recent parcels</CardTitle>
                  <CardDescription>
                    Your latest bookings and their current delivery status
                  </CardDescription>
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/my-parcels">View all</Link>
                </Button>
              </CardHeader>
              <CardContent>
                {data.recentParcels.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border p-8 text-center">
                    <Package
                      className="mx-auto h-8 w-8 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <h2 className="mt-3 text-base font-semibold">
                      No parcels yet
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Book your first parcel to start tracking deliveries here.
                    </p>
                    <Button asChild size="sm" className="mt-4">
                      <Link href="/book-parcel">Book a parcel</Link>
                    </Button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-left text-sm">
                      <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                        <tr>
                          <th className="py-2 pr-4 font-medium">Tracking ID</th>
                          <th className="py-2 pr-4 font-medium">Status</th>
                          <th className="py-2 pr-4 font-medium">Destination</th>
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
                                href={`/my-parcels/${parcel.id}`}
                                className="font-medium text-primary underline-offset-4 hover:underline"
                              >
                                {parcel.trackingId}
                              </Link>
                            </td>
                            <td className="py-3 pr-4">
                              <StatusBadge
                                status={parcel.parcelStatus}
                                styles={PARCEL_STATUS_STYLES}
                              />
                            </td>
                            <td className="py-3 pr-4 text-muted-foreground">
                              {destinationLabel(parcel)}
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
                    Your latest online payment attempts and statuses
                  </CardDescription>
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/customer/payments">View payment history</Link>
                </Button>
              </CardHeader>
              <CardContent>
                {data.recentPayments.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border p-8 text-center">
                    <CreditCard
                      className="mx-auto h-8 w-8 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <h2 className="mt-3 text-base font-semibold">
                      No payments yet
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Online payment attempts for prepaid parcels will appear
                      here.
                    </p>
                    <Button asChild size="sm" variant="outline" className="mt-4">
                      <Link href="/my-parcels">View my parcels</Link>
                    </Button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-left text-sm">
                      <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                        <tr>
                          <th className="py-2 pr-4 font-medium">Reference</th>
                          <th className="py-2 pr-4 font-medium">Amount</th>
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
                                href="/customer/payments"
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
                            <td className="py-3 pr-4">
                              <StatusBadge
                                status={payment.status}
                                styles={PAYMENT_STATUS_STYLES}
                              />
                            </td>
                            <td className="whitespace-nowrap py-3 text-muted-foreground">
                              {paymentDate(payment)}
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

export default function CustomerDashboardPage() {
  return (
    <RequireRole allowedRoles={["CUSTOMER"]}>
      <CustomerDashboardContent />
    </RequireRole>
  );
}

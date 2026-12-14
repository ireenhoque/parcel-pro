"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  MapPin,
  Package,
  PackageCheck,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  TriangleAlert,
  Truck,
  type LucideIcon,
} from "lucide-react";

import { RequireRole } from "@/components/auth/require-role";
import {
  DashboardShell,
  OPERATOR_NAV_ITEMS,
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
  Branch,
  OperatorActionItem,
  OperatorDashboardResponse,
  OperatorNextAction,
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

const NEXT_ACTION_LABELS: Record<OperatorNextAction, string> = {
  RECEIVE_AT_ORIGIN: "Receive at origin",
  DISPATCH: "Dispatch parcel",
  RECEIVE_AT_DESTINATION: "Receive at destination",
  OUT_FOR_DELIVERY: "Out for delivery",
  COMPLETE_DELIVERY: "Complete delivery",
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

const routeLabel = (item: OperatorActionItem): string => {
  const origin = item.originBranch?.name;
  const destination = item.destinationBranch?.name;
  if (!origin && !destination) return "—";
  return `${origin ?? "—"} → ${destination ?? "—"}`;
};

const StatusBadge = ({ status }: { status: string }) => (
  <span
    className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${
      PARCEL_STATUS_STYLES[status] ?? "bg-muted text-foreground"
    }`}
  >
    {formatStatus(status)}
  </span>
);

const StatCard = ({
  label,
  value,
  hint,
  icon: Icon,
  iconClassName,
}: {
  label: string;
  value: number | null;
  hint: string;
  icon: LucideIcon;
  iconClassName: string;
}) => (
  <Card>
    <CardHeader className="flex flex-row items-center justify-between pb-2">
      <CardDescription>{label}</CardDescription>
      <Icon className={`h-4 w-4 ${iconClassName}`} aria-hidden="true" />
    </CardHeader>
    <CardContent>
      <p className="text-3xl font-semibold">{value ?? "—"}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </CardContent>
  </Card>
);

function OperatorDashboardContent() {
  const { data: session } = authClient.useSession();
  const [dashboard, setDashboard] = useState<OperatorDashboardResponse | null>(
    null
  );
  const [branch, setBranch] = useState<Branch | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const [dashboardResult, branchResult] = await Promise.allSettled([
        apiRequest<OperatorDashboardResponse>("/api/v1/operator/dashboard"),
        apiRequest<Branch>("/api/v1/branches/my-assigned"),
      ]);
      if (cancelled) return;

      if (dashboardResult.status === "fulfilled") {
        setDashboard(dashboardResult.value);
        setError(null);
      } else {
        const reason = dashboardResult.reason;
        setError(
          reason instanceof Error
            ? reason.message
            : "Failed to load the operator dashboard"
        );
      }

      // The assigned-branch endpoint returns 404 when no branch is assigned;
      // that is a valid dashboard state, not a page-level error.
      setBranch(
        branchResult.status === "fulfilled" ? branchResult.value : null
      );
      setLoaded(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const refresh = () => {
    setError(null);
    setReloadKey((key) => key + 1);
  };

  const stats = dashboard?.stats;
  const hasAssignedBranch = dashboard?.hasAssignedBranch ?? false;

  return (
    <DashboardShell role="OPERATOR" navItems={OPERATOR_NAV_ITEMS}>
      <div className="space-y-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">
              Operator Dashboard
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">
              Welcome, {session?.user?.name ?? "Operator"}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Live workload for your server-assigned branch.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/operator/parcels">
                <ClipboardList className="h-4 w-4" aria-hidden="true" />
                Process Parcels
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/operator/branch">
                <Building2 className="h-4 w-4" aria-hidden="true" />
                Assigned Branch
              </Link>
            </Button>
            <Button variant="outline" size="icon" onClick={refresh} aria-label="Refresh dashboard">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {error ? (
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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <Card key={index}>
                <CardHeader className="pb-2">
                  <div className="h-4 w-32 animate-pulse rounded bg-muted" />
                </CardHeader>
                <CardContent>
                  <div className="h-8 w-16 animate-pulse rounded bg-muted" />
                  <div className="mt-2 h-3 w-40 animate-pulse rounded bg-muted" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : !dashboard ? (
          <Card>
            <CardHeader>
              <CardTitle>Dashboard unavailable</CardTitle>
              <CardDescription>
                {error ?? "The operator overview could not be loaded."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button size="sm" onClick={refresh}>
                Try again
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <StatCard
                label="Awaiting origin receipt"
                value={stats?.awaitingOriginReceipt ?? 0}
                hint="Booked parcels waiting for your branch"
                icon={Clock}
                iconClassName="text-amber-600"
              />
              <StatCard
                label="Ready for dispatch"
                value={stats?.readyForDispatch ?? 0}
                hint="Received at origin, awaiting dispatch"
                icon={PackageCheck}
                iconClassName="text-indigo-600"
              />
              <StatCard
                label="Awaiting destination receipt"
                value={stats?.awaitingDestinationReceipt ?? 0}
                hint="Dispatched toward your branch"
                icon={Truck}
                iconClassName="text-blue-600"
              />
              <StatCard
                label="Out for delivery"
                value={stats?.outForDelivery ?? 0}
                hint="Active delivery attempts"
                icon={Truck}
                iconClassName="text-violet-600"
              />
              <StatCard
                label="Failed delivery attempts"
                value={stats?.failedDeliveries ?? 0}
                hint="Failed parcels held at your branch"
                icon={TriangleAlert}
                iconClassName="text-red-600"
              />
              <StatCard
                label="Delivered today"
                value={stats?.deliveredToday ?? 0}
                hint="Successful deliveries since midnight"
                icon={CheckCircle2}
                iconClassName="text-emerald-600"
              />
            </div>

            {!hasAssignedBranch ? (
              <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border bg-card p-6 sm:flex-row sm:items-center">
                <Building2
                  className="h-8 w-8 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-base font-semibold">
                    No branch assigned
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Your operator account is not linked to a branch yet, so no
                    parcel workload can be shown. Ask an administrator to assign
                    you to a branch.
                  </p>
                </div>
              </div>
            ) : null}

            <div className="grid gap-6 xl:grid-cols-3">
              <div className="space-y-6 xl:col-span-2">
                <Card>
                  <CardHeader className="flex flex-row items-start justify-between gap-4">
                    <div>
                      <CardTitle className="text-lg">
                        Parcels requiring action
                      </CardTitle>
                      <CardDescription>
                        Highest priority first: failed deliveries, new arrivals,
                        and parcels ready to move
                      </CardDescription>
                    </div>
                    <Button variant="ghost" size="sm" asChild>
                      <Link href="/operator/parcels">Open parcel queue</Link>
                    </Button>
                  </CardHeader>
                  <CardContent>
                    {dashboard.actionQueue.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-border p-8 text-center">
                        <CheckCircle2
                          className="mx-auto h-8 w-8 text-emerald-600"
                          aria-hidden="true"
                        />
                        <h2 className="mt-3 text-base font-semibold">
                          Nothing needs action right now
                        </h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                          New arrivals and parcels ready to move will appear
                          here automatically.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-border">
                        {dashboard.actionQueue.map((item) => (
                          <div
                            key={item.id}
                            className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 lg:flex-row lg:items-center lg:justify-between"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <Link
                                  href={`/operator/parcels?parcel=${item.id}`}
                                  className="font-mono text-sm font-medium text-primary underline-offset-4 hover:underline"
                                >
                                  {item.trackingId}
                                </Link>
                                <StatusBadge status={item.parcelStatus} />
                                {item.deliveryAttemptCount > 0 ? (
                                  <span className="text-xs text-muted-foreground">
                                    Attempts: {item.deliveryAttemptCount}/3
                                  </span>
                                ) : null}
                              </div>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {routeLabel(item)}
                              </p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                Booked {formatDate(item.createdAt)}
                              </p>
                            </div>
                            <div className="flex shrink-0 flex-wrap items-center gap-2">
                              {item.requiresAdminReview ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-medium text-destructive">
                                  <ShieldAlert
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                  Admin review required
                                </span>
                              ) : item.nextAction ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                                  {NEXT_ACTION_LABELS[item.nextAction]}
                                  <ArrowRight
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                </span>
                              ) : null}
                              <Button variant="outline" size="sm" asChild>
                                <Link
                                  href={`/operator/parcels?parcel=${item.id}`}
                                >
                                  Open
                                </Link>
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-start justify-between gap-4">
                    <div>
                      <CardTitle className="text-lg">
                        Recent branch activity
                      </CardTitle>
                      <CardDescription>
                        Latest status transitions recorded at your branch
                      </CardDescription>
                    </div>
                    <Clock
                      className="h-5 w-5 text-primary"
                      aria-hidden="true"
                    />
                  </CardHeader>
                  <CardContent>
                    {dashboard.recentActivity.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                        No tracking activity has been recorded for this branch
                        yet.
                      </div>
                    ) : (
                      <ol className="divide-y divide-border">
                        {dashboard.recentActivity.map((event) => (
                          <li
                            key={event.id}
                            className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <Link
                                  href={`/operator/parcels?parcel=${event.parcelId}`}
                                  className="font-mono text-sm font-medium text-primary underline-offset-4 hover:underline"
                                >
                                  {event.trackingId}
                                </Link>
                                <StatusBadge status={event.status} />
                              </div>
                              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                                <MapPin
                                  className="h-3 w-3 shrink-0"
                                  aria-hidden="true"
                                />
                                {event.location}
                              </p>
                            </div>
                            <span className="shrink-0 text-xs text-muted-foreground">
                              {formatDateTime(event.createdAt)}
                            </span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-6">
                <Card>
                  <CardHeader className="flex flex-row items-start justify-between gap-3">
                    <div>
                      <CardDescription>Assigned branch</CardDescription>
                      <CardTitle className="mt-1 text-xl">
                        {branch ? branch.name : "No branch assigned"}
                      </CardTitle>
                      {branch ? (
                        <p className="mt-1 text-xs font-medium text-muted-foreground">
                          {branch.branchCode}
                        </p>
                      ) : null}
                    </div>
                    {branch ? (
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          branch.isActive
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-zinc-100 text-zinc-700"
                        }`}
                      >
                        {branch.isActive ? "Active" : "Inactive"}
                      </span>
                    ) : null}
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm text-muted-foreground">
                    {branch ? (
                      <>
                        <p className="flex items-start gap-2">
                          <MapPin
                            className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <span>
                            {branch.address}, {branch.area}, {branch.district}
                          </span>
                        </p>
                        <p className="flex items-center gap-2">
                          <Phone
                            className="h-4 w-4 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <span>{branch.phone}</span>
                        </p>
                        <Button
                          variant="outline"
                          size="sm"
                          className="mt-2"
                          asChild
                        >
                          <Link href="/operator/branch">
                            View branch details
                          </Link>
                        </Button>
                      </>
                    ) : (
                      <p>
                        Branch details are unavailable. Contact an administrator
                        if you should be assigned to a branch.
                      </p>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Quick links</CardTitle>
                    <CardDescription>
                      Common operator workflows
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full justify-start gap-2"
                      asChild
                    >
                      <Link href="/operator/parcels">
                        <ClipboardList
                          className="h-4 w-4"
                          aria-hidden="true"
                        />
                        Process parcels and record actions
                      </Link>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full justify-start gap-2"
                      asChild
                    >
                      <Link href="/operator/branch">
                        <Building2 className="h-4 w-4" aria-hidden="true" />
                        View assigned branch
                      </Link>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full justify-start gap-2"
                      asChild
                    >
                      <Link href="/track">
                        <Search className="h-4 w-4" aria-hidden="true" />
                        Public tracking lookup
                      </Link>
                    </Button>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardDescription>Branch workload</CardDescription>
                    <Package
                      className="h-4 w-4 text-primary"
                      aria-hidden="true"
                    />
                  </CardHeader>
                  <CardContent className="text-sm text-muted-foreground">
                    <p>
                      {dashboard.actionQueue.length} parcel
                      {dashboard.actionQueue.length === 1 ? "" : "s"} currently
                      need attention.
                    </p>
                    <p className="mt-1">
                      Counts are scoped to your assigned branch only.
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          </>
        )}
      </div>
    </DashboardShell>
  );
}

export default function OperatorDashboardPage() {
  return (
    <RequireRole allowedRoles={["OPERATOR"]}>
      <OperatorDashboardContent />
    </RequireRole>
  );
}

"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Ban,
  Banknote,
  Building2,
  CheckCircle2,
  Clock,
  Package,
  Plus,
  ShieldCheck,
  TriangleAlert,
  Truck,
  Users,
} from "lucide-react";

import { BranchFormCard } from "@/components/admin/branch-form-card";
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
import type { AdminStats, Branch, PaginatedParcelsResponse, Parcel } from "@/lib/types";

function AdminDashboardContent() {
  const { data: session } = authClient.useSession();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [failedParcels, setFailedParcels] = useState<Parcel[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createBranchOpen, setCreateBranchOpen] = useState(false);
  const [branchSuccess, setBranchSuccess] = useState<string | null>(null);

  const fetchDashboard = useCallback(async () => {
    const [adminStats, problemRes] = await Promise.all([
      apiRequest<AdminStats>("/api/v1/admin/stats"),
      apiRequest<PaginatedParcelsResponse>("/api/v1/parcels/admin/problems?limit=5"),
    ]);
    return { adminStats, problemParcels: problemRes.parcels };
  }, []);

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await fetchDashboard();
      setStats(data.adminStats);
      setFailedParcels(data.problemParcels);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admin statistics");
    } finally {
      setLoaded(true);
    }
  }, [fetchDashboard]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await fetchDashboard();
        if (cancelled) return;
        setStats(data.adminStats);
        setFailedParcels(data.problemParcels);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load admin statistics");
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchDashboard]);

  const recentFailed = failedParcels.slice(0, 5);

  const handleBranchCreated = async (branch: Branch) => {
    setCreateBranchOpen(false);
    setBranchSuccess(
      `Branch "${branch.name}" (${branch.branchCode}) created successfully.`
    );
    await load();
  };

  return (
    <DashboardShell role="ADMIN" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">
              Admin Dashboard
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">
              Welcome, {session?.user?.name ?? "Administrator"}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Live system overview of users, branches, parcels, and payment states.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => {
                setBranchSuccess(null);
                setCreateBranchOpen((prev) => !prev);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {createBranchOpen ? "Close Branch Form" : "Create Branch"}
            </Button>
            <Button variant="outline" asChild>
              <Link href="/admin/users">
                <Users className="h-4 w-4" aria-hidden="true" />
                Manage Users
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/admin/parcels">
                <Package className="h-4 w-4" aria-hidden="true" />
                View Parcels
              </Link>
            </Button>
          </div>
        </div>

        {branchSuccess ? (
          <div
            className="flex flex-col gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm text-emerald-800 sm:flex-row sm:items-center sm:justify-between"
            role="status"
          >
            <span>{branchSuccess}</span>
            <Link
              href="/admin/branches"
              className="font-medium underline underline-offset-4"
            >
              View all branches
            </Link>
          </div>
        ) : null}

        {createBranchOpen ? (
          <BranchFormCard
            onSuccess={handleBranchCreated}
            onCancel={() => setCreateBranchOpen(false)}
          />
        ) : null}

        {error ? (
          <div
            className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
            role="alert"
          >
            <span>{error}</span>
            <Button size="sm" variant="outline" onClick={() => void load()}>
              Retry
            </Button>
          </div>
        ) : null}

        {/* User & Branch Stats */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Total Registered Users</CardDescription>
              <Users className="h-4 w-4 text-primary" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">
                {loaded ? (stats?.users.total ?? "—") : "—"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {loaded && stats
                  ? `${stats.users.active} active • ${stats.users.suspended} suspended`
                  : "Loading..."}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Total Customers</CardDescription>
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">
                {loaded ? (stats?.users.customers ?? "—") : "—"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {loaded && stats ? `${stats.users.admins} admin account(s)` : "Loading..."}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Total Operators</CardDescription>
              <Truck className="h-4 w-4 text-primary" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">
                {loaded ? (stats?.users.operators ?? "—") : "—"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Branch staff accounts</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Total Branches</CardDescription>
              <Building2 className="h-4 w-4 text-primary" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">
                {loaded ? (stats?.branches.total ?? "—") : "—"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {loaded && stats
                  ? `${stats.branches.active} active • ${stats.branches.inactive} inactive`
                  : "Loading..."}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Active / Inactive Branches</CardDescription>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">
                {loaded && stats
                  ? `${stats.branches.active} / ${stats.branches.inactive}`
                  : "—"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Failed Deliveries</CardDescription>
              <TriangleAlert className="h-4 w-4 text-destructive" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">
                {loaded ? (stats?.parcels.failed ?? "—") : "—"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Parcels requiring admin review
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Real Parcel Statistics */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Total Parcels</CardDescription>
              <Package className="h-4 w-4 text-primary" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">
                {loaded ? (stats?.parcels.total ?? "—") : "—"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Delivered Parcels</CardDescription>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">
                {loaded ? (stats?.parcels.delivered ?? "—") : "—"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Pending (Booked)</CardDescription>
              <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">
                {loaded ? (stats?.parcels.pending ?? "—") : "—"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>In Transit</CardDescription>
              <Truck className="h-4 w-4 text-primary" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">
                {loaded ? (stats?.parcels.inTransit ?? "—") : "—"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Cancelled Parcels</CardDescription>
              <Ban className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">
                {loaded ? (stats?.parcels.cancelled ?? "—") : "—"}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Payment Summary */}
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div>
              <CardTitle className="text-lg">Payment statistics</CardTitle>
              <CardDescription>
                {stats?.payments.gatewayPaymentsAvailable
                  ? `Parcel payment states and verified SSLCommerz sandbox totals (৳${stats.payments.totalPaidPrepaidAmount ?? 0} prepaid collected).`
                  : "Derived from parcel payment states."}
              </CardDescription>
            </div>
            <Banknote className="h-5 w-5 text-primary" aria-hidden="true" />
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Paid Prepaid Parcels</p>
              <p className="mt-1 text-2xl font-semibold">
                {loaded ? (stats?.payments.paidPrepaidParcels ?? "—") : "—"}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Unpaid Prepaid Parcels</p>
              <p className="mt-1 text-2xl font-semibold">
                {loaded ? (stats?.payments.unpaidPrepaidParcels ?? "—") : "—"}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">COD Pending Parcels</p>
              <p className="mt-1 text-2xl font-semibold">
                {loaded ? (stats?.payments.codPendingParcels ?? "—") : "—"}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">COD Collected Parcels</p>
              <p className="mt-1 text-2xl font-semibold">
                {loaded ? (stats?.payments.codCollectedParcels ?? "—") : "—"}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Total Collected COD</p>
              <p className="mt-1 text-2xl font-semibold">
                {loaded && stats ? `৳${stats.payments.totalCollectedCodAmount}` : "—"}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Quick actions</CardTitle>
            <CardDescription>Administrative workflows</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button
              onClick={() => {
                setBranchSuccess(null);
                setCreateBranchOpen(true);
              }}
            >
              Create branch
            </Button>
            <Button variant="outline" asChild>
              <Link href="/admin/users">Manage users</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/admin/branches">Manage branches</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/admin/parcels">View parcel records</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/admin/failed-parcels">Review failed deliveries</Link>
            </Button>
          </CardContent>
        </Card>

        {/* Recent Activity (Failed Deliveries) */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle className="text-lg">Recent failed-delivery activity</CardTitle>
              <CardDescription>
                Latest parcels flagged with failed delivery attempts
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/admin/failed-parcels">Review all</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {!loaded ? (
              <p className="text-sm text-muted-foreground">Loading activity...</p>
            ) : recentFailed.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No failed-delivery parcels currently pending review.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {recentFailed.map((parcel) => (
                  <div
                    key={parcel._id}
                    className="flex flex-col gap-2 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-medium text-foreground">{parcel.trackingId}</p>
                      <p className="text-xs text-muted-foreground">
                        {parcel.paymentMode} ({parcel.paymentStatus}) • Attempts:{" "}
                        {parcel.deliveryAttemptCount ?? 0}/3
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="rounded-full bg-destructive/10 px-2.5 py-1 font-medium text-destructive">
                        {parcel.parcelStatus}
                      </span>
                      <Link
                        href="/admin/failed-parcels"
                        className="font-medium text-primary underline-offset-4 hover:underline"
                      >
                        Resolve
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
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

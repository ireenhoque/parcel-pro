"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Package,
  PackagePlus,
  Search,
  Truck,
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
import type { Branch, PaginatedParcelsResponse, Parcel } from "@/lib/types";

const IN_TRANSIT_STATUSES = new Set([
  "RECEIVED_AT_ORIGIN",
  "DISPATCHED",
  "RECEIVED_AT_DESTINATION",
  "OUT_FOR_DELIVERY",
]);

function CustomerDashboardContent() {
  const { data: session } = authClient.useSession();
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [parcelRes, branchList] = await Promise.all([
        apiRequest<PaginatedParcelsResponse>("/api/v1/parcels/mine?limit=100"),
        apiRequest<Branch[]>("/api/v1/branches"),
      ]);
      setParcels(parcelRes.parcels);
      setBranches(branchList);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard data");
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [parcelRes, branchList] = await Promise.all([
          apiRequest<PaginatedParcelsResponse>("/api/v1/parcels/mine?limit=100"),
          apiRequest<Branch[]>("/api/v1/branches"),
        ]);
        if (cancelled) return;
        setParcels(parcelRes.parcels);
        setBranches(branchList);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load dashboard data");
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = useMemo(() => {
    let inTransit = 0;
    let delivered = 0;
    let pending = 0;

    for (const p of parcels) {
      if (p.parcelStatus === "DELIVERED") delivered += 1;
      else if (IN_TRANSIT_STATUSES.has(p.parcelStatus)) inTransit += 1;
      else if (p.parcelStatus === "BOOKED") pending += 1;
    }

    return {
      total: parcels.length,
      inTransit,
      delivered,
      pending,
    };
  }, [parcels]);

  const branchName = (id: string) =>
    branches.find((b) => b._id === id)?.name ?? id;

  const recentParcels = parcels.slice(0, 5);

  return (
    <DashboardShell role="CUSTOMER" navItems={CUSTOMER_NAV_ITEMS}>
      <div className="space-y-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">
              Customer Dashboard
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">
              Welcome back, {session?.user?.name ?? "Customer"}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Track your shipments, book new deliveries, and review recent parcel activity.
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
                Track parcel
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
            <Button size="sm" variant="outline" onClick={() => void load()}>
              Retry
            </Button>
          </div>
        ) : null}

        {/* Stats Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Total Parcels Booked</CardDescription>
              <Package className="h-4 w-4 text-primary" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">
                {loaded ? stats.total : "—"}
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
                {loaded ? stats.inTransit : "—"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Delivered</CardDescription>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">
                {loaded ? stats.delivered : "—"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Pending Drop-off</CardDescription>
              <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">
                {loaded ? stats.pending : "—"}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Quick Actions */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Quick actions</CardTitle>
            <CardDescription>Common customer shortcuts</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/book-parcel">Book a parcel</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/my-parcels">View my parcels</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/track">Track a parcel</Link>
            </Button>
          </CardContent>
        </Card>

        {/* Recent Activity */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle className="text-lg">Recent parcel activity</CardTitle>
              <CardDescription>Your latest parcel bookings and statuses</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/my-parcels">View all</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {!loaded ? (
              <p className="text-sm text-muted-foreground">Loading your parcels...</p>
            ) : recentParcels.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-8 text-center">
                <Package className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
                <h2 className="mt-3 text-base font-semibold">No parcels booked yet</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Create your first booking to see parcel activity here.
                </p>
                <Button asChild size="sm" className="mt-4">
                  <Link href="/book-parcel">Book a parcel</Link>
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {recentParcels.map((parcel) => (
                  <div
                    key={parcel._id}
                    className="flex flex-col gap-2 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-medium text-foreground">{parcel.trackingId}</p>
                      <p className="text-xs text-muted-foreground">
                        {branchName(parcel.originBranchId)} → {branchName(parcel.destinationBranchId)} •{" "}
                        {parcel.weightKg} kg • ৳{parcel.totalPayable}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full bg-muted px-2.5 py-1 font-medium text-foreground">
                        {parcel.parcelStatus}
                      </span>
                      <span className="rounded-full bg-muted px-2.5 py-1 font-medium text-muted-foreground">
                        {parcel.paymentStatus}
                      </span>
                      <Link
                        href={`/track?trackingId=${encodeURIComponent(parcel.trackingId)}`}
                        className="font-medium text-primary underline-offset-4 hover:underline"
                      >
                        Track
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

export default function CustomerDashboardPage() {
  return (
    <RequireRole allowedRoles={["CUSTOMER"]}>
      <CustomerDashboardContent />
    </RequireRole>
  );
}

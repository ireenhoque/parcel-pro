"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  ClipboardList,
  Clock,
  MapPin,
  Package,
  Phone,
  Truck,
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
import type { Branch, PaginatedParcelsResponse, Parcel } from "@/lib/types";

function OperatorDashboardContent() {
  const { data: session } = authClient.useSession();
  const [branch, setBranch] = useState<Branch | null>(null);
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [assignedBranch, parcelRes] = await Promise.all([
        apiRequest<Branch>("/api/v1/branches/my-assigned"),
        apiRequest<PaginatedParcelsResponse>("/api/v1/parcels/operator?limit=100"),
      ]);
      setBranch(assignedBranch);
      setParcels(parcelRes.parcels);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load operator dashboard");
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [assignedBranch, parcelRes] = await Promise.all([
          apiRequest<Branch>("/api/v1/branches/my-assigned"),
          apiRequest<PaginatedParcelsResponse>("/api/v1/parcels/operator?limit=100"),
        ]);
        if (cancelled) return;
        setBranch(assignedBranch);
        setParcels(parcelRes.parcels);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load operator dashboard");
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = useMemo(() => {
    let awaiting = 0;
    let processing = 0;
    let outForDelivery = 0;

    for (const p of parcels) {
      if (p.parcelStatus === "BOOKED" || p.parcelStatus === "DISPATCHED") {
        awaiting += 1;
      } else if (
        p.parcelStatus === "RECEIVED_AT_ORIGIN" ||
        p.parcelStatus === "RECEIVED_AT_DESTINATION"
      ) {
        processing += 1;
      } else if (p.parcelStatus === "OUT_FOR_DELIVERY") {
        outForDelivery += 1;
      }
    }

    return {
      total: parcels.length,
      awaiting,
      processing,
      outForDelivery,
    };
  }, [parcels]);

  const recentParcels = parcels.slice(0, 5);

  return (
    <DashboardShell role="OPERATOR" navItems={OPERATOR_NAV_ITEMS}>
      <div className="space-y-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">
              Operator Dashboard
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">
              Welcome, {session?.user?.name ?? "Operator"}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Overview of parcels scoped to your server-assigned branch.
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

        {/* Assigned Branch Card */}
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-3">
              <div>
                <CardDescription>Assigned Branch (session-scoped)</CardDescription>
                <CardTitle className="mt-1 text-xl">
                  {loaded ? (branch ? branch.name : "No branch assigned") : "Loading branch..."}
                </CardTitle>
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
            </div>
          </CardHeader>
          {branch ? (
            <CardContent className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{branch.branchCode}</span>
              <span className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
                {branch.address}, {branch.area}, {branch.district}
              </span>
              <span className="flex items-center gap-1.5">
                <Phone className="h-4 w-4 text-primary" aria-hidden="true" />
                {branch.phone}
              </span>
            </CardContent>
          ) : null}
        </Card>

        {/* Stats Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Awaiting Processing</CardDescription>
              <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">
                {loaded ? stats.awaiting : "—"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Booked or incoming dispatched</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>At Branch / Processing</CardDescription>
              <Package className="h-4 w-4 text-primary" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">
                {loaded ? stats.processing : "—"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Received at origin or destination</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Out for Delivery</CardDescription>
              <Truck className="h-4 w-4 text-primary" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">
                {loaded ? stats.outForDelivery : "—"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Active delivery attempts</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Total Branch Parcels</CardDescription>
              <ClipboardList className="h-4 w-4 text-primary" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">
                {loaded ? stats.total : "—"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Origin, destination, or current</p>
            </CardContent>
          </Card>
        </div>

        {/* Recent Branch Activity */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle className="text-lg">Recent branch activity</CardTitle>
              <CardDescription>Latest parcels associated with your assigned branch</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/operator/parcels">Open parcel queue</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {!loaded ? (
              <p className="text-sm text-muted-foreground">Loading branch parcels...</p>
            ) : recentParcels.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-8 text-center">
                <Package className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
                <h2 className="mt-3 text-base font-semibold">No parcels for this branch yet</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Parcels routed through your branch will appear here.
                </p>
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
                        {parcel.category} • {parcel.weightKg} kg • {parcel.paymentMode} ({parcel.paymentStatus}) • Attempts: {parcel.deliveryAttemptCount ?? 0}/3
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="rounded-full bg-muted px-2.5 py-1 font-medium text-foreground">
                        {parcel.parcelStatus}
                      </span>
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

export default function OperatorDashboardPage() {
  return (
    <RequireRole allowedRoles={["OPERATOR"]}>
      <OperatorDashboardContent />
    </RequireRole>
  );
}

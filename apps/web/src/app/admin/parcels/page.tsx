"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Download, Package, Search } from "lucide-react";

import { RequireRole } from "@/components/auth/require-role";
import {
  ADMIN_NAV_ITEMS,
  DashboardShell,
} from "@/components/dashboard/dashboard-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiDownload, apiRequest, csvDownloadFilename } from "@/lib/api";
import type {
  AdminParcel,
  PaginatedAdminParcelsResponse,
} from "@/lib/types";

const PARCEL_STATUSES = [
  "BOOKED",
  "RECEIVED_AT_ORIGIN",
  "DISPATCHED",
  "RECEIVED_AT_DESTINATION",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "DELIVERY_FAILED",
  "CANCELLED",
] as const;

const PAYMENT_MODES = ["PREPAID", "COD"] as const;

const PAYMENT_STATUSES = [
  "UNPAID",
  "PENDING",
  "PAID",
  "EXPIRED",
  "COD_PENDING",
  "COD_COLLECTED",
] as const;

const PAGE_LIMIT = 15;

function AdminParcelsContent() {
  const [parcels, setParcels] = useState<AdminParcel[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 1,
  });

  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [parcelStatus, setParcelStatus] = useState("");
  const [paymentMode, setPaymentMode] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);

  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const fetchParcels = useCallback(
    async (opts: {
      pageNum: number;
      searchVal: string;
      statusVal: string;
      modeVal: string;
      pStatusVal: string;
      fromVal: string;
      toVal: string;
    }) => {
      const params = new URLSearchParams();
      params.set("page", String(opts.pageNum));
      params.set("limit", String(PAGE_LIMIT));
      if (opts.searchVal) params.set("search", opts.searchVal);
      if (opts.statusVal) params.set("parcelStatus", opts.statusVal);
      if (opts.modeVal) params.set("paymentMode", opts.modeVal);
      if (opts.pStatusVal) params.set("paymentStatus", opts.pStatusVal);
      if (opts.fromVal) params.set("from", opts.fromVal);
      if (opts.toVal) params.set("to", opts.toVal);

      return apiRequest<PaginatedAdminParcelsResponse>(
        `/api/v1/admin/parcels?${params.toString()}`
      );
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetchParcels({
          pageNum: page,
          searchVal: appliedSearch,
          statusVal: parcelStatus,
          modeVal: paymentMode,
          pStatusVal: paymentStatus,
          fromVal: fromDate,
          toVal: toDate,
        });
        if (cancelled) return;
        setParcels(res.parcels);
        setPagination(res.pagination);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load parcels");
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    fetchParcels,
    page,
    appliedSearch,
    parcelStatus,
    paymentMode,
    paymentStatus,
    fromDate,
    toDate,
  ]);

  const handleApplySearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  const handleReset = () => {
    setSearchInput("");
    setAppliedSearch("");
    setParcelStatus("");
    setPaymentMode("");
    setPaymentStatus("");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  const handleExport = async () => {
    setExporting(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      if (appliedSearch) params.set("search", appliedSearch);
      if (parcelStatus) params.set("parcelStatus", parcelStatus);
      if (paymentMode) params.set("paymentMode", paymentMode);
      if (paymentStatus) params.set("paymentStatus", paymentStatus);
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);

      const query = params.toString();
      await apiDownload(
        `/api/v1/admin/parcels/export${query ? `?${query}` : ""}`,
        csvDownloadFilename("parcels")
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to export parcels");
    } finally {
      setExporting(false);
    }
  };

  return (
    <DashboardShell role="ADMIN" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">
              Admin
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">
              Parcel records
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Search and filter system parcels by tracking ID, status, payment mode, and date range.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => void handleExport()}
              disabled={exporting}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {exporting ? "Exporting..." : "Download CSV"}
            </Button>
            <Button variant="outline" asChild>
              <Link href="/admin/failed-parcels">Review failed deliveries</Link>
            </Button>
          </div>
        </div>

        {error ? (
          <div
            className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
            role="alert"
          >
            {error}
          </div>
        ) : null}

        {/* Filters */}
        <Card>
          <CardContent className="pt-6">
            <form onSubmit={handleApplySearch} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search tracking ID (PP-...)"
                    className="pl-9"
                    aria-label="Search tracking ID"
                  />
                </div>

                <select
                  aria-label="Filter by parcel status"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={parcelStatus}
                  onChange={(e) => {
                    setParcelStatus(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All parcel statuses</option>
                  {PARCEL_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by payment mode"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={paymentMode}
                  onChange={(e) => {
                    setPaymentMode(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All payment modes</option>
                  {PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by payment status"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={paymentStatus}
                  onChange={(e) => {
                    setPaymentStatus(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All payment statuses</option>
                  {PAYMENT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex flex-wrap gap-3">
                  <label className="text-xs text-muted-foreground">
                    <span className="mb-1 block font-medium text-foreground">From date</span>
                    <Input
                      type="date"
                      value={fromDate}
                      onChange={(e) => {
                        setFromDate(e.target.value);
                        setPage(1);
                      }}
                    />
                  </label>
                  <label className="text-xs text-muted-foreground">
                    <span className="mb-1 block font-medium text-foreground">To date</span>
                    <Input
                      type="date"
                      value={toDate}
                      onChange={(e) => {
                        setToDate(e.target.value);
                        setPage(1);
                      }}
                    />
                  </label>
                </div>

                <div className="flex gap-2">
                  <Button type="submit" variant="secondary">
                    Search
                  </Button>
                  <Button type="button" variant="outline" onClick={handleReset}>
                    Reset
                  </Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Parcels Table */}
        {!loaded ? (
          <p className="text-sm text-muted-foreground">Loading parcels...</p>
        ) : parcels.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
            <Package className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <h2 className="mt-3 text-lg font-semibold">No matching parcels</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Try adjusting your tracking ID search or filter criteria.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Tracking ID</th>
                    <th className="px-4 py-3 font-medium">Route</th>
                    <th className="px-4 py-3 font-medium">Parcel Status</th>
                    <th className="px-4 py-3 font-medium">Payment</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Created</th>
                    <th className="px-4 py-3 font-medium">Track</th>
                  </tr>
                </thead>
                <tbody>
                  {parcels.map((p) => (
                    <tr key={p.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/parcels/${p.id}`}
                          className="font-medium text-primary underline-offset-4 hover:underline"
                        >
                          {p.trackingId}
                        </Link>
                        <div className="text-xs text-muted-foreground">
                          {p.category} • {p.weightKg} kg
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        <div>
                          {p.originBranch ? p.originBranch.name : "—"} →{" "}
                          {p.destinationBranch ? p.destinationBranch.name : "—"}
                        </div>
                        {p.currentBranch ? (
                          <div>Current: {p.currentBranch.name}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
                          {p.parcelStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium text-foreground">{p.paymentMode}</div>
                        <div className="text-muted-foreground">{p.paymentStatus}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium text-foreground">৳{p.totalPayable}</div>
                        {p.codCollectedAmount !== null ? (
                          <div className="text-muted-foreground">
                            Collected: ৳{p.codCollectedAmount}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {p.createdAt ? new Date(p.createdAt).toLocaleDateString() : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/track?trackingId=${encodeURIComponent(p.trackingId)}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
                        >
                          Track
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col items-center justify-between gap-3 text-sm text-muted-foreground sm:flex-row">
              <p>
                Showing page {pagination.page} of {pagination.totalPages} ({pagination.total}{" "}
                total parcels)
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}

export default function AdminParcelsPage() {
  return (
    <RequireRole allowedRoles={["ADMIN"]}>
      <AdminParcelsContent />
    </RequireRole>
  );
}

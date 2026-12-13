"use client";

import { useEffect, useState } from "react";
import { CreditCard, Download, Search } from "lucide-react";

import { RequireRole } from "@/components/auth/require-role";
import { ADMIN_NAV_ITEMS, DashboardShell } from "@/components/dashboard/dashboard-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiDownload, apiRequest, csvDownloadFilename } from "@/lib/api";
import type { AdminPayment, PaginatedAdminPaymentsResponse } from "@/lib/types";

const PAYMENT_STATUSES = ["INITIATED", "PENDING", "PAID", "FAILED", "CANCELLED", "EXPIRED"] as const;

function AdminPaymentsContent() {
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [status, setStatus] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", "20");
    if (status) params.set("status", status);
    if (appliedSearch) params.set("search", appliedSearch);
    apiRequest<PaginatedAdminPaymentsResponse>(`/api/v1/admin/payments?${params.toString()}`)
      .then((res) => {
        if (cancelled) return;
        setPayments(res.payments);
        setPagination(res.pagination);
        setError(null);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Failed to load payments");
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [page, status, appliedSearch]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  const handleExport = async () => {
    setExporting(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (appliedSearch) params.set("search", appliedSearch);

      const query = params.toString();
      await apiDownload(
        `/api/v1/admin/payments/export${query ? `?${query}` : ""}`,
        csvDownloadFilename("payments")
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to export payments");
    } finally {
      setExporting(false);
    }
  };

  return (
    <DashboardShell role="ADMIN" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">Admin</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">Gateway payments</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Monitor SSLCommerz sandbox payment attempts and verified transaction states.
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => void handleExport()}
            disabled={exporting}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {exporting ? "Exporting..." : "Download CSV"}
          </Button>
        </div>

        {error ? (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive" role="alert">
            {error}
          </div>
        ) : null}

        <Card>
          <CardContent className="pt-6">
            <form onSubmit={handleSearch} className="grid gap-3 sm:grid-cols-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search transaction ID or tracking ID"
                  className="pl-9"
                />
              </div>
              <select
                aria-label="Filter by payment status"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All statuses</option>
                {PAYMENT_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <div className="flex gap-2">
                <Button type="submit">Apply</Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setSearchInput("");
                    setAppliedSearch("");
                    setStatus("");
                    setPage(1);
                  }}
                >
                  Reset
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {!loaded ? (
          <p className="text-sm text-muted-foreground">Loading payments...</p>
        ) : payments.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              <CreditCard className="mx-auto mb-2 h-6 w-6 opacity-60" aria-hidden="true" />
              No gateway payment records found.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {payments.map((p) => (
              <Card key={p.id}>
                <CardContent className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between text-sm">
                  <div>
                    <p className="font-medium text-foreground">{p.transactionId}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.parcel ? `Parcel: ${p.parcel.trackingId} (${p.parcel.parcelStatus})` : "Parcel unavailable"} • {p.gatewayName} • ৳{p.amount} {p.currency}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Created: {p.createdAt ? new Date(p.createdAt).toLocaleString() : "-"}
                      {p.paidAt ? ` • Paid: ${new Date(p.paidAt).toLocaleString()}` : ""}
                    </p>
                  </div>
                  <span className="w-fit rounded-full bg-muted px-3 py-1 text-xs font-medium">
                    {p.status}
                  </span>
                </CardContent>
              </Card>
            ))}

            <div className="flex items-center justify-between pt-2 text-sm text-muted-foreground">
              <span>Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={pagination.page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  Previous
                </Button>
                <Button size="sm" variant="outline" disabled={pagination.page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)}>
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

export default function AdminPaymentsPage() {
  return (
    <RequireRole allowedRoles={["ADMIN"]}>
      <AdminPaymentsContent />
    </RequireRole>
  );
}

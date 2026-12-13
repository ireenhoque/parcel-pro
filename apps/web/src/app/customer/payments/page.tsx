"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CreditCard, RefreshCw } from "lucide-react";

import { RequireRole } from "@/components/auth/require-role";
import {
  CUSTOMER_NAV_ITEMS,
  DashboardShell,
} from "@/components/dashboard/dashboard-shell";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/api";
import type { GatewayPayment, PaginatedPaymentsResponse } from "@/lib/types";

const PAGE_LIMIT = 20;

const STATUS_STYLES: Record<string, string> = {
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

const formatMethod = (method: string): string =>
  method === "SSLCOMMERZ" ? "SSLCommerz" : method;

const formatDate = (value?: string | null): string => {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleString();
};

function CustomerPaymentsContent() {
  const [payments, setPayments] = useState<GatewayPayment[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 1,
  });
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", String(PAGE_LIMIT));

    apiRequest<PaginatedPaymentsResponse>(
      `/api/v1/payments/mine?${params.toString()}`
    )
      .then((result) => {
        if (cancelled) return;
        setPayments(result.payments);
        setPagination(result.pagination);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load payment history"
        );
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [page, reloadKey]);

  const handleRetry = () => {
    setError(null);
    setLoaded(false);
    setReloadKey((key) => key + 1);
  };

  const goToPage = (nextPage: number) => {
    setError(null);
    setLoaded(false);
    setPage(nextPage);
  };

  return (
    <DashboardShell role="CUSTOMER" navItems={CUSTOMER_NAV_ITEMS}>
      <div className="space-y-6">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-primary">
            Customer
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            Payment history
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review your online payment attempts and their current status.
          </p>
        </div>

        {error ? (
          <div
            className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
            role="alert"
          >
            <span>{error}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRetry}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </Button>
          </div>
        ) : null}

        {!loaded ? (
          <p className="text-sm text-muted-foreground">
            Loading payment history...
          </p>
        ) : error ? null : payments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
            <CreditCard
              className="mx-auto h-8 w-8 text-muted-foreground"
              aria-hidden="true"
            />
            <h2 className="mt-3 text-lg font-semibold">No payments yet</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Online payment attempts for your prepaid parcels will appear here.
            </p>
            <Button asChild size="sm" variant="outline" className="mt-4">
              <Link href="/my-parcels">View my parcels</Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Reference</th>
                    <th className="px-4 py-3 font-medium">Parcel</th>
                    <th className="px-4 py-3 font-medium">Method</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((payment) => {
                    const date = payment.paidAt ?? payment.createdAt;
                    const dateLabel = payment.paidAt ? "Paid" : "Initiated";

                    return (
                      <tr
                        key={payment.id ?? payment.transactionId}
                        className="border-b border-border align-top last:border-0"
                      >
                        <td className="px-4 py-3">
                          <div className="font-mono text-xs text-foreground">
                            {payment.transactionId}
                          </div>
                          {payment.id ? (
                            <div className="mt-1 font-mono text-[11px] text-muted-foreground">
                              ID: {payment.id}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          {payment.trackingId ? (
                            <Link
                              href={`/my-parcels/${payment.parcelId}`}
                              className="font-medium text-primary underline-offset-4 hover:underline"
                            >
                              {payment.trackingId}
                            </Link>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-foreground">
                          {formatMethod(payment.paymentMethod)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                          ৳{payment.amount.toLocaleString()}{" "}
                          <span className="text-xs font-normal text-muted-foreground">
                            {payment.currency}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              STATUS_STYLES[payment.status] ??
                              "bg-muted text-foreground"
                            }`}
                          >
                            {formatStatus(payment.status)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <div className="text-foreground">{formatDate(date)}</div>
                          <div className="text-xs text-muted-foreground">
                            {dateLabel}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col items-center justify-between gap-3 text-sm text-muted-foreground sm:flex-row">
              <p>
                Showing page {pagination.page} of {pagination.totalPages} (
                {pagination.total} total payments)
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pagination.page <= 1}
                  onClick={() => goToPage(Math.max(1, pagination.page - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => goToPage(pagination.page + 1)}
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

export default function CustomerPaymentsPage() {
  return (
    <RequireRole allowedRoles={["CUSTOMER"]}>
      <CustomerPaymentsContent />
    </RequireRole>
  );
}

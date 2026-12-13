"use client";

import { useCallback, useEffect, useState } from "react";
import { ScrollText, Search } from "lucide-react";

import { RequireRole } from "@/components/auth/require-role";
import {
  ADMIN_NAV_ITEMS,
  DashboardShell,
} from "@/components/dashboard/dashboard-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api";
import type {
  AuditLogEntry,
  PaginatedAuditLogsResponse,
} from "@/lib/types";

const PAGE_LIMIT = 20;

const AUDIT_ACTIONS = [
  "USER_OPERATOR_CREATED",
  "USER_SUSPENDED",
  "USER_REACTIVATED",
  "USER_BRANCH_REASSIGNED",
  "USER_PROFILE_UPDATED",
  "BRANCH_CREATED",
  "BRANCH_UPDATED",
  "BRANCH_ACTIVATED",
  "BRANCH_DEACTIVATED",
  "PRICING_UPDATED",
  "PARCEL_CANCELLED",
  "PARCEL_RECEIVED_AT_ORIGIN",
  "PARCEL_DISPATCHED",
  "PARCEL_RECEIVED_AT_DESTINATION",
  "PARCEL_OUT_FOR_DELIVERY",
  "PARCEL_DELIVERED",
  "PARCEL_DELIVERY_FAILED",
  "PARCEL_RESOLVED",
  "PAYMENT_COMPLETED",
  "PAYMENT_FAILED",
  "PAYMENT_CANCELLED",
] as const;

const ENTITY_TYPES = ["USER", "BRANCH", "PRICING", "PARCEL", "PAYMENT"] as const;

const formatAction = (value: string): string =>
  value
    .toLowerCase()
    .split("_")
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
    .join(" ");

const formatTimestamp = (value?: string | null): string => {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleString();
};

function AdminAuditLogsContent() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 1,
  });

  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [actorInput, setActorInput] = useState("");
  const [appliedActor, setAppliedActor] = useState("");
  const [action, setAction] = useState("");
  const [entityType, setEntityType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const buildParams = useCallback(
    (pageNum: number) => {
      const params = new URLSearchParams();
      params.set("page", String(pageNum));
      params.set("limit", String(PAGE_LIMIT));
      if (appliedSearch) params.set("search", appliedSearch);
      if (appliedActor) params.set("actor", appliedActor);
      if (action) params.set("action", action);
      if (entityType) params.set("entityType", entityType);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      return params;
    },
    [appliedSearch, appliedActor, action, entityType, from, to]
  );

  useEffect(() => {
    let cancelled = false;

    const params = buildParams(page);
    apiRequest<PaginatedAuditLogsResponse>(
      `/api/v1/admin/audit-logs?${params.toString()}`
    )
      .then((result) => {
        if (cancelled) return;
        setLogs(result.logs);
        setPagination(result.pagination);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load audit logs");
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [buildParams, page]);

  const handleApplyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
    setAppliedActor(actorInput.trim());
  };

  const handleResetFilters = () => {
    setSearchInput("");
    setAppliedSearch("");
    setActorInput("");
    setAppliedActor("");
    setAction("");
    setEntityType("");
    setFrom("");
    setTo("");
    setPage(1);
  };

  return (
    <DashboardShell role="ADMIN" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-6">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-primary">
            Admin
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            Audit logs
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Append-only records of important administrative and operational
            actions. Sensitive credentials and raw request bodies are never
            stored.
          </p>
        </div>

        {error ? (
          <div
            className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
            role="alert"
          >
            {error}
          </div>
        ) : null}

        <Card>
          <CardContent className="pt-6">
            <form
              onSubmit={handleApplyFilters}
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div className="relative lg:col-span-2">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search description, actor, or entity ID"
                  className="pl-9"
                  aria-label="Search audit logs"
                />
              </div>

              <Input
                value={actorInput}
                onChange={(e) => setActorInput(e.target.value)}
                placeholder="Actor name or user ID"
                aria-label="Filter by actor"
              />

              <select
                aria-label="Filter by action"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={action}
                onChange={(e) => {
                  setAction(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All actions</option>
                {AUDIT_ACTIONS.map((value) => (
                  <option key={value} value={value}>
                    {formatAction(value)}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by entity type"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={entityType}
                onChange={(e) => {
                  setEntityType(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All entity types</option>
                {ENTITY_TYPES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>

              <label className="text-sm">
                <span className="mb-1 block text-xs font-medium text-muted-foreground">
                  From
                </span>
                <Input
                  type="date"
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value);
                    setPage(1);
                  }}
                  aria-label="From date"
                />
              </label>

              <label className="text-sm">
                <span className="mb-1 block text-xs font-medium text-muted-foreground">
                  To
                </span>
                <Input
                  type="date"
                  value={to}
                  onChange={(e) => {
                    setTo(e.target.value);
                    setPage(1);
                  }}
                  aria-label="To date"
                />
              </label>

              <div className="flex gap-2 lg:col-span-4">
                <Button type="submit" variant="secondary">
                  Apply filters
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleResetFilters}
                >
                  Reset
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {!loaded ? (
          <p className="text-sm text-muted-foreground">Loading audit logs...</p>
        ) : logs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
            <ScrollText
              className="mx-auto h-8 w-8 text-muted-foreground"
              aria-hidden="true"
            />
            <h2 className="mt-3 text-lg font-semibold">No audit records found</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Try adjusting your search or filter criteria.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Timestamp</th>
                    <th className="px-4 py-3 font-medium">Actor</th>
                    <th className="px-4 py-3 font-medium">Role</th>
                    <th className="px-4 py-3 font-medium">Action</th>
                    <th className="px-4 py-3 font-medium">Entity</th>
                    <th className="px-4 py-3 font-medium">Description</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => {
                    const metadataEntries = Object.entries(log.metadata ?? {});
                    return (
                      <tr
                        key={log.id}
                        className="border-b border-border align-top last:border-0"
                      >
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                          {formatTimestamp(log.createdAt)}
                          {log.ipAddress ? (
                            <div className="mt-1 font-mono">IP: {log.ipAddress}</div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground">
                            {log.actorName || log.actorUserId || "System"}
                          </div>
                          {log.actorUserId ? (
                            <div className="max-w-[14rem] truncate font-mono text-xs text-muted-foreground">
                              {log.actorUserId}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
                            {log.actorRole}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground">
                            {formatAction(log.action)}
                          </div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {log.action}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-xs font-medium text-foreground">
                            {log.entityType}
                          </div>
                          <div className="max-w-[12rem] truncate font-mono text-xs text-muted-foreground">
                            {log.entityId}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-foreground">{log.description}</div>
                          {metadataEntries.length > 0 ? (
                            <div className="mt-1 max-w-md text-xs text-muted-foreground">
                              {metadataEntries
                                .map(([key, value]) => `${key}: ${String(value)}`)
                                .join(" • ")}
                            </div>
                          ) : null}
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
                {pagination.total} total records)
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((current) => current + 1)}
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

export default function AdminAuditLogsPage() {
  return (
    <RequireRole allowedRoles={["ADMIN"]}>
      <AdminAuditLogsContent />
    </RequireRole>
  );
}

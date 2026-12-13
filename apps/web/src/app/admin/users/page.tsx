"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Building2, Download, Plus, Power, Search, Users, X } from "lucide-react";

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
import { Input } from "@/components/ui/input";
import { apiDownload, apiRequest, csvDownloadFilename } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import type {
  Branch,
  PaginatedBranchesResponse,
  PaginatedUsersResponse,
  UserAccount,
} from "@/lib/types";

type CreateOperatorForm = {
  name: string;
  email: string;
  password: string;
  phone: string;
  employeeId: string;
  branchId: string;
};

const EMPTY_FORM: CreateOperatorForm = {
  name: "",
  email: "",
  password: "",
  phone: "",
  employeeId: "",
  branchId: "",
};

const PAGE_LIMIT = 10;

function AdminUsersContent() {
  const { data: session } = authClient.useSession();
  const currentUserId = session?.user?.id ?? "";

  const [users, setUsers] = useState<UserAccount[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 1,
  });

  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<CreateOperatorForm>(EMPTY_FORM);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [reassignTarget, setReassignTarget] = useState<UserAccount | null>(null);
  const [reassignBranchId, setReassignBranchId] = useState("");
  const [reassigning, setReassigning] = useState(false);

  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);

  const activeBranches = useMemo(
    () => branches.filter((b) => b.isActive),
    [branches]
  );

  const branchLabel = useCallback(
    (branchId?: string | null) => {
      if (!branchId) return "—";
      const found = branches.find((b) => b._id === branchId);
      return found ? `${found.name} (${found.branchCode})` : branchId;
    },
    [branches]
  );

  const fetchUsersAndBranches = useCallback(
    async (opts: {
      pageNum: number;
      roleVal: string;
      statusVal: string;
      searchVal: string;
    }) => {
      const params = new URLSearchParams();
      params.set("page", String(opts.pageNum));
      params.set("limit", String(PAGE_LIMIT));
      if (opts.roleVal) params.set("role", opts.roleVal);
      if (opts.statusVal) params.set("status", opts.statusVal);
      if (opts.searchVal) params.set("search", opts.searchVal);

      const [userRes, branchRes] = await Promise.all([
        apiRequest<PaginatedUsersResponse>(`/api/v1/users?${params.toString()}`),
        apiRequest<PaginatedBranchesResponse>("/api/v1/branches/admin?limit=100"),
      ]);

      return { userRes, branchRes: branchRes.branches };
    },
    []
  );

  const reload = useCallback(
    async (overridePage?: number) => {
      setError(null);
      try {
        const { userRes, branchRes } = await fetchUsersAndBranches({
          pageNum: overridePage ?? page,
          roleVal: roleFilter,
          statusVal: statusFilter,
          searchVal: appliedSearch,
        });
        setUsers(userRes.users);
        setPagination(userRes.pagination);
        setBranches(branchRes);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load users");
      } finally {
        setLoaded(true);
      }
    },
    [fetchUsersAndBranches, page, roleFilter, statusFilter, appliedSearch]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { userRes, branchRes } = await fetchUsersAndBranches({
          pageNum: page,
          roleVal: roleFilter,
          statusVal: statusFilter,
          searchVal: appliedSearch,
        });
        if (cancelled) return;
        setUsers(userRes.users);
        setPagination(userRes.pagination);
        setBranches(branchRes);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load users");
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchUsersAndBranches, page, roleFilter, statusFilter, appliedSearch]);

  const handleApplyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  const handleResetFilters = () => {
    setSearchInput("");
    setAppliedSearch("");
    setRoleFilter("");
    setStatusFilter("");
    setPage(1);
  };

  const handleExport = async () => {
    setExporting(true);
    setError(null);
    setSuccess(null);

    try {
      const params = new URLSearchParams();
      if (appliedSearch) params.set("search", appliedSearch);
      if (roleFilter) params.set("role", roleFilter);
      if (statusFilter) params.set("status", statusFilter);

      const query = params.toString();
      await apiDownload(
        `/api/v1/users/export${query ? `?${query}` : ""}`,
        csvDownloadFilename("users")
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to export users");
    } finally {
      setExporting(false);
    }
  };

  const handleCreateOperator = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccess(null);

    if (
      !form.name.trim() ||
      !form.email.trim() ||
      !form.password ||
      !form.phone.trim() ||
      !form.employeeId.trim() ||
      !form.branchId
    ) {
      setFormError("All operator fields and an active branch are required.");
      return;
    }

    if (form.password.length < 8) {
      setFormError("Password must be at least 8 characters long.");
      return;
    }

    setCreating(true);
    try {
      const created = await apiRequest<UserAccount>("/api/v1/users/staff", {
        method: "POST",
        body: JSON.stringify({
          role: "OPERATOR",
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          phone: form.phone.trim(),
          employeeId: form.employeeId.trim(),
          branchId: form.branchId,
        }),
      });
      setForm(EMPTY_FORM);
      setCreateOpen(false);
      setSuccess(`Operator account created for ${created.name} (${created.email}).`);
      setPage(1);
      await reload(1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create operator");
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (user: UserAccount) => {
    setError(null);
    setSuccess(null);
    const nextStatus = user.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    const confirmMsg =
      nextStatus === "SUSPENDED"
        ? `Suspend ${user.name} (${user.email})? Existing sessions will be terminated immediately.`
        : `Activate ${user.name} (${user.email})?`;

    if (!window.confirm(confirmMsg)) return;

    setStatusBusyId(user.id);
    try {
      const updated = await apiRequest<UserAccount>(`/api/v1/users/${user.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setSuccess(`Updated ${updated.name}'s status to ${updated.status}.`);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update user status");
    } finally {
      setStatusBusyId(null);
    }
  };

  const openReassign = (user: UserAccount) => {
    setReassignTarget(user);
    setReassignBranchId(user.branchId ?? "");
    setError(null);
    setSuccess(null);
  };

  const handleReassignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reassignTarget || !reassignBranchId) return;

    setReassigning(true);
    setError(null);
    setSuccess(null);
    try {
      const updated = await apiRequest<UserAccount>(
        `/api/v1/users/${reassignTarget.id}/branch`,
        {
          method: "PATCH",
          body: JSON.stringify({ branchId: reassignBranchId }),
        }
      );
      setSuccess(
        `Branch assignment updated for ${updated.name}. If the branch changed, existing operator sessions were revoked.`
      );
      setReassignTarget(null);
      setReassignBranchId("");
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reassign branch");
    } finally {
      setReassigning(false);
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
              User management
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              View users, create operator accounts, manage account status, and reassign operator branches.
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
            <Button
              onClick={() => {
                setCreateOpen((prev) => !prev);
                setFormError(null);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create Operator
            </Button>
          </div>
        </div>

        {success ? (
          <div
            className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
            role="status"
          >
            {success}
          </div>
        ) : null}

        {error ? (
          <div
            className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
            role="alert"
          >
            {error}
          </div>
        ) : null}

        {/* Create Operator Form */}
        {createOpen ? (
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-4">
              <div>
                <CardTitle>Create operator account</CardTitle>
                <CardDescription>
                  Staff creation is restricted to OPERATOR accounts assigned to an active branch.
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close create operator form"
                onClick={() => setCreateOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateOperator} className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-foreground">Full name</span>
                  <Input
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    required
                    placeholder="Operator name"
                  />
                </label>
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-foreground">Email</span>
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                    required
                    placeholder="operator@example.com"
                  />
                </label>
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-foreground">
                    Temporary password
                  </span>
                  <Input
                    type="password"
                    minLength={8}
                    value={form.password}
                    onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                    required
                    placeholder="Minimum 8 characters"
                  />
                </label>
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-foreground">Phone</span>
                  <Input
                    value={form.phone}
                    onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                    required
                    placeholder="01XXXXXXXXX"
                  />
                </label>
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-foreground">Employee ID</span>
                  <Input
                    value={form.employeeId}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, employeeId: e.target.value }))
                    }
                    required
                    placeholder="OP-001"
                  />
                </label>
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-foreground">
                    Assigned active branch
                  </span>
                  <select
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={form.branchId}
                    onChange={(e) => setForm((p) => ({ ...p, branchId: e.target.value }))}
                    required
                  >
                    <option value="">Select active branch</option>
                    {activeBranches.map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.name} ({b.branchCode}) — {b.district}
                      </option>
                    ))}
                  </select>
                </label>

                {formError ? (
                  <p className="text-sm text-destructive sm:col-span-2" role="alert">
                    {formError}
                  </p>
                ) : null}

                <div className="flex gap-2 sm:col-span-2">
                  <Button type="submit" disabled={creating}>
                    {creating ? "Creating..." : "Create operator"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCreateOpen(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        ) : null}

        {/* Reassign Operator Branch Modal/Card */}
        {reassignTarget ? (
          <Card className="border-primary/40">
            <CardHeader className="flex flex-row items-start justify-between gap-4">
              <div>
                <CardTitle>Reassign operator branch</CardTitle>
                <CardDescription>
                  Operator: {reassignTarget.name} ({reassignTarget.email}). Changing the branch
                  will immediately revoke this operator&apos;s active sessions.
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close branch reassignment"
                onClick={() => setReassignTarget(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleReassignSubmit}
                className="flex flex-col gap-3 sm:flex-row sm:items-end"
              >
                <label className="flex-1 text-sm">
                  <span className="mb-1 block font-medium text-foreground">
                    Destination active branch
                  </span>
                  <select
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={reassignBranchId}
                    onChange={(e) => setReassignBranchId(e.target.value)}
                    required
                  >
                    <option value="">Select active branch</option>
                    {activeBranches.map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.name} ({b.branchCode}) — {b.district}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex gap-2">
                  <Button type="submit" disabled={reassigning || !reassignBranchId}>
                    {reassigning ? "Saving..." : "Save assignment"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setReassignTarget(null)}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        ) : null}

        {/* Filters */}
        <Card>
          <CardContent className="pt-6">
            <form
              onSubmit={handleApplyFilters}
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_180px_180px_auto]"
            >
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search name, email, phone, employee ID"
                  className="pl-9"
                  aria-label="Search users"
                />
              </div>

              <select
                aria-label="Filter by role"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All roles</option>
                <option value="CUSTOMER">CUSTOMER</option>
                <option value="OPERATOR">OPERATOR</option>
                <option value="ADMIN">ADMIN</option>
              </select>

              <select
                aria-label="Filter by status"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All statuses</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="SUSPENDED">SUSPENDED</option>
              </select>

              <div className="flex gap-2">
                <Button type="submit" variant="secondary">
                  Search
                </Button>
                <Button type="button" variant="outline" onClick={handleResetFilters}>
                  Reset
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Users Table */}
        {!loaded ? (
          <p className="text-sm text-muted-foreground">Loading users...</p>
        ) : users.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
            <Users className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <h2 className="mt-3 text-lg font-semibold">No matching users</h2>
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
                    <th className="px-4 py-3 font-medium">User</th>
                    <th className="px-4 py-3 font-medium">Role</th>
                    <th className="px-4 py-3 font-medium">Details</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => {
                    const isSelf = u.id === currentUserId;
                    return (
                      <tr key={u.id} className="border-b border-border last:border-0">
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground">{u.name}</div>
                          <div className="text-xs text-muted-foreground">{u.email}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
                            {u.role}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {u.phone ? <div>Phone: {u.phone}</div> : null}
                          {u.employeeId ? <div>Employee ID: {u.employeeId}</div> : null}
                          {u.role === "OPERATOR" ? (
                            <div>Branch: {branchLabel(u.branchId)}</div>
                          ) : null}
                          {!u.phone && !u.employeeId && u.role !== "OPERATOR" ? "—" : null}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              u.status === "ACTIVE"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-destructive/10 text-destructive"
                            }`}
                          >
                            {u.status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-2">
                            {u.role === "OPERATOR" ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openReassign(u)}
                              >
                                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Reassign Branch
                              </Button>
                            ) : null}

                            <Button
                              size="sm"
                              variant={u.status === "ACTIVE" ? "secondary" : "default"}
                              disabled={statusBusyId === u.id || (isSelf && u.status === "ACTIVE")}
                              title={
                                isSelf && u.status === "ACTIVE"
                                  ? "You cannot suspend your own account"
                                  : undefined
                              }
                              onClick={() => void handleToggleStatus(u)}
                            >
                              <Power className="h-3.5 w-3.5" aria-hidden="true" />
                              {statusBusyId === u.id
                                ? "Updating..."
                                : u.status === "ACTIVE"
                                  ? "Suspend"
                                  : "Activate"}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex flex-col items-center justify-between gap-3 text-sm text-muted-foreground sm:flex-row">
              <p>
                Showing page {pagination.page} of {pagination.totalPages} ({pagination.total}{" "}
                total users)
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

export default function AdminUsersPage() {
  return (
    <RequireRole allowedRoles={["ADMIN"]}>
      <AdminUsersContent />
    </RequireRole>
  );
}

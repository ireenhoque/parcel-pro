"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Building2, Pencil, Plus, Power } from "lucide-react";

import { BranchFormCard } from "@/components/admin/branch-form-card";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import type { Branch, PaginatedBranchesResponse, PaginationMeta } from "@/lib/types";

export default function AdminBranchesPage() {
  const { data: session, isPending } = authClient.useSession();
  const role = (session?.user as { role?: string } | undefined)?.role;
  const [branches, setBranches] = useState<Branch[]>([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Branch | null>(null);

  const load = useCallback(async (targetPage = page) => {
    setError(null);
    try {
      const data = await apiRequest<PaginatedBranchesResponse>(`/api/v1/branches/admin?page=${targetPage}&limit=20`);
      setBranches(data.branches);
      setPagination(data.pagination);
      setLoaded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load branches");
      setLoaded(true);
    }
  }, [page]);

  useEffect(() => {
    if (isPending || role !== "ADMIN") return;
    let cancelled = false;
    (async () => {
      try {
        const data = await apiRequest<PaginatedBranchesResponse>(`/api/v1/branches/admin?page=${page}&limit=20`);
        if (cancelled) return;
        setBranches(data.branches);
        setPagination(data.pagination);
        setLoaded(true);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load branches");
        setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isPending, role, page]);

  const loading = !isPending && role === "ADMIN" && !loaded && !error;

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (branch: Branch) => {
    setEditing(branch);
    setFormOpen(true);
  };

  const handleSaved = async () => {
    setFormOpen(false);
    setEditing(null);
    await load();
  };

  const toggleStatus = async (branch: Branch) => {
    setError(null);
    try {
      await apiRequest<Branch>(`/api/v1/branches/${branch._id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !branch.isActive }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update status");
    }
  };

  if (isPending) {
    return <div className="min-h-screen bg-background px-6 py-16 text-sm text-muted-foreground">Loading...</div>;
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-background px-6 py-16">
        <div className="mx-auto max-w-lg rounded-xl border border-border bg-card p-6">
          <h1 className="text-xl font-semibold">Admin access required</h1>
          <p className="mt-2 text-sm text-muted-foreground">Please log in as an admin to manage branches.</p>
          <Button asChild className="mt-4"><Link href="/login">Log in</Link></Button>
        </div>
      </div>
    );
  }

  if (role !== "ADMIN") {
    return (
      <div className="min-h-screen bg-background px-6 py-16">
        <div className="mx-auto max-w-lg rounded-xl border border-border bg-card p-6">
          <h1 className="text-xl font-semibold">Access denied</h1>
          <p className="mt-2 text-sm text-muted-foreground">Only admins can manage branches.</p>
          <Button asChild variant="outline" className="mt-4"><Link href="/">Go home</Link></Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">Admin</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">Branch management</h1>
            <p className="mt-2 text-sm text-muted-foreground">Create, update, activate, or deactivate branches. Inactive branches cannot be used for new bookings.</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" asChild><Link href="/">Home</Link></Button>
            <Button onClick={openCreate}><Plus className="h-4 w-4" aria-hidden="true" /> Create Branch</Button>
          </div>
        </div>

        {error ? <div className="mt-6 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive" role="alert">{error}</div> : null}

        {formOpen ? (
          <BranchFormCard
            key={editing?._id ?? "new"}
            branch={editing}
            className="mt-8"
            onSuccess={handleSaved}
            onCancel={() => setFormOpen(false)}
          />
        ) : null}

        <div className="mt-8">
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading branches...</p>
          ) : branches.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center">
              <Building2 className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <h2 className="mt-4 text-lg font-semibold">No branches yet</h2>
              <p className="mt-2 text-sm text-muted-foreground">Create the first branch to get started.</p>
            </div>
          ) : (
            <>
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Code</th>
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Location</th>
                    <th className="px-4 py-3 font-medium">Phone</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {branches.map((branch) => (
                    <tr key={branch._id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-medium text-foreground">{branch.branchCode}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">{branch.name}</div>
                        <div className="text-muted-foreground">{branch.address}</div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{branch.area}, {branch.district}</td>
                      <td className="px-4 py-3 text-muted-foreground">{branch.phone}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${branch.isActive ? "bg-emerald-100 text-emerald-800" : "bg-zinc-100 text-zinc-700"}`}>
                          {branch.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                          <Button variant="outline" size="sm" onClick={() => openEdit(branch)}><Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit</Button>
                          <Button variant={branch.isActive ? "secondary" : "default"} size="sm" onClick={() => void toggleStatus(branch)}>
                            <Power className="h-3.5 w-3.5" aria-hidden="true" /> {branch.isActive ? "Deactivate" : "Activate"}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
              <span>Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={pagination.page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</Button>
                <Button size="sm" variant="outline" disabled={pagination.page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
              </div>
            </div>
          </>
          )}
        </div>
      </div>
    </div>
  );
}

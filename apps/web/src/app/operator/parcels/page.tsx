"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/landing/navbar";
import { Footer } from "@/components/landing/footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import type { Branch, PaginatedParcelsResponse, PaginationMeta, Parcel } from "@/lib/types";

type Detail = { parcel: Parcel & { originBranchId: string; destinationBranchId: string; currentBranchId?: string | null; }; history: Array<{ _id?: string; status: string; note?: string; location: string; createdAt?: string; actorRole?: string | null; isPublic?: boolean }>; };

const STATUS_OPTIONS = ["", "BOOKED", "RECEIVED_AT_ORIGIN", "DISPATCHED", "RECEIVED_AT_DESTINATION", "OUT_FOR_DELIVERY", "DELIVERED", "DELIVERY_FAILED", "CANCELLED"];

export default function OperatorParcelsPage() {
  const { data: session, isPending } = authClient.useSession();
  const role = (session?.user as { role?: string } | undefined)?.role;
  const operatorBranchId = (session?.user as { branchId?: string | null } | undefined)?.branchId ?? null;

  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [failReason, setFailReason] = useState("");
  const [codAmount, setCodAmount] = useState("");

  const branchName = useCallback((id?: string | null) => branches.find((b) => b._id === id)?.name ?? (id || "—"), [branches]);

  const load = useCallback(async (targetPage = page) => {
    setLoading(true); setError(null);
    try {
      const q = new URLSearchParams();
      q.set("page", String(targetPage));
      q.set("limit", "20");
      if (status) q.set("status", status);
      if (search.trim()) q.set("search", search.trim());
      const [pRes, b] = await Promise.all([
        apiRequest<PaginatedParcelsResponse>(`/api/v1/parcels/operator?${q.toString()}`),
        apiRequest<Branch[]>("/api/v1/branches"),
      ]);
      setParcels(pRes.parcels);
      setPagination(pRes.pagination);
      setBranches(b);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to load parcels"); }
    finally { setLoading(false); }
  }, [status, search, page]);

    // Load on demand to avoid effect-setState lint; auto-trigger once via render guard below.

  const openDetail = useCallback(async (id: string) => {
    setSelectedId(id); setDetail(null); setActionError(null); setFailReason(""); setCodAmount("");
    setDetailLoading(true);
    try { setDetail(await apiRequest<Detail>(`/api/v1/parcels/operator/${id}`)); }
    catch (e) { setActionError(e instanceof Error ? e.message : "Failed to load parcel"); }
    finally { setDetailLoading(false); }
  }, []);

  // Dashboard deep links use /operator/parcels?parcel=<id>. Open that parcel
  // once the operator session is ready; normal queue usage is unchanged.
  const focusHandled = useRef(false);
  useEffect(() => {
    if (focusHandled.current || !session || role !== "OPERATOR") return;
    const focusId = new URLSearchParams(window.location.search).get("parcel");
    if (!focusId) return;
    const timer = window.setTimeout(() => {
      focusHandled.current = true;
      void openDetail(focusId);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [session, role, openDetail]);

  const doAction = async (action: string, body?: unknown, confirmText?: string) => {
    if (!selectedId) return;
    if (confirmText && !window.confirm(confirmText)) return;
    setActionLoading(action); setActionError(null);
    try {
      await apiRequest(`/api/v1/parcels/operator/${selectedId}/${action}`, { method: "POST", body: body ? JSON.stringify(body) : undefined });
      await load();
      await openDetail(selectedId);
    } catch (e) { setActionError(e instanceof Error ? e.message : "Action failed"); }
    finally { setActionLoading(null); }
  };

  const visible = useMemo(() => parcels, [parcels]);

  if (isPending) return <div className="min-h-screen bg-background px-6 py-16 text-sm text-muted-foreground">Loading...</div>;
  if (!session) return <div className="min-h-screen bg-background"><Navbar /><main className="mx-auto max-w-lg px-4 py-16"><Card><CardHeader><CardTitle>Login required</CardTitle><CardDescription>Log in as an operator to access parcel processing.</CardDescription></CardHeader><CardContent><Button asChild><Link href="/login">Log in</Link></Button></CardContent></Card></main><Footer /></div>;
  if (role !== "OPERATOR") return <div className="min-h-screen bg-background"><Navbar /><main className="mx-auto max-w-lg px-4 py-16"><Card><CardHeader><CardTitle>Operator access required</CardTitle><CardDescription>This page is for operators only.</CardDescription></CardHeader><CardContent><Button asChild variant="outline"><Link href="/">Go home</Link></Button></CardContent></Card></main><Footer /></div>;
  if (!hasLoaded && !loading) { setHasLoaded(true); void load(); }

  const p = detail?.parcel;
  const sameBranch = p ? String(p.originBranchId) === String(p.destinationBranchId) : false;
  const isOrigin = p ? String(p.originBranchId) === String(operatorBranchId) : false;
  const isDest = p ? String(p.destinationBranchId) === String(operatorBranchId) : false;
  const isCurrent = p ? String(p.currentBranchId) === String(operatorBranchId) : false;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">Operator</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">Parcel processing</h1>
            <p className="mt-2 text-sm text-muted-foreground">Manage parcels for your assigned branch. Branch access is enforced on the server.</p>
          </div>
          <Button asChild variant="outline"><Link href="/operator/branch">My assigned branch</Link></Button>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-[280px_1fr]">
          <Card>
            <CardHeader><CardTitle className="text-base">Filters</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <label className="text-sm block"><span className="mb-1 block font-medium">Search tracking ID</span><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="PP-..." /></label>
              <label className="text-sm block"><span className="mb-1 block font-medium">Status</span>
                <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
                  {STATUS_OPTIONS.map((s) => <option key={s || "all"} value={s}>{s || "All statuses"}</option>)}
                </select>
              </label>
              <div className="flex gap-2"><Button size="sm" onClick={() => { setPage(1); void load(1); }}>Apply</Button><Button size="sm" variant="outline" onClick={() => { setSearch(""); setStatus(""); setPage(1); setTimeout(() => void load(1), 0); }}>Reset</Button></div>
            </CardContent>
          </Card>

          <div className="space-y-4">
            {error ? <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive" role="alert">{error}</div> : null}
            {loading ? <p className="text-sm text-muted-foreground">Loading parcels...</p> : visible.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">No parcels found for this branch/filter.</div>
            ) : (
              <div className="space-y-3">
                {visible.map((parcel) => (
                  <button key={parcel._id} onClick={() => void openDetail(parcel._id)} className={`w-full rounded-xl border p-4 text-left transition-colors ${selectedId === parcel._id ? "border-primary bg-primary/5" : "border-border bg-card hover:bg-muted/30"}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-foreground">{parcel.trackingId}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{parcel.category} • {parcel.weightKg} kg • {parcel.paymentMode} • {parcel.paymentStatus}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{branchName(parcel.originBranchId as string)} → {branchName(parcel.destinationBranchId as string)}</p>
                      </div>
                      <div className="text-right">
                        <span className="inline-block rounded-full bg-muted px-2.5 py-1 text-xs font-medium">{parcel.parcelStatus}</span>
                        <p className="mt-2 text-xs text-muted-foreground">Attempts: {parcel.deliveryAttemptCount ?? 0}/3</p>
                      </div>
                    </div>
                  </button>
                ))}
                <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
                  <span>Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" disabled={pagination.page <= 1} onClick={() => { const next = Math.max(1, page - 1); setPage(next); void load(next); }}>Previous</Button>
                    <Button size="sm" variant="outline" disabled={pagination.page >= pagination.totalPages} onClick={() => { const next = page + 1; setPage(next); void load(next); }}>Next</Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="mt-8">
          <Card>
            <CardHeader>
              <CardTitle>Parcel details & actions</CardTitle>
              <CardDescription>{p ? `Tracking ID: ${p.trackingId}` : "Select a parcel to view details and available actions."}</CardDescription>
            </CardHeader>
            <CardContent>
              {detailLoading ? <p className="text-sm text-muted-foreground">Loading details...</p> : null}
              {actionError ? <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{actionError}</div> : null}
              {p ? (
                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="space-y-3 text-sm">
                    <p><span className="text-muted-foreground">Status:</span> <span className="font-medium">{p.parcelStatus}</span></p>
                    <p><span className="text-muted-foreground">Payment:</span> <span className="font-medium">{p.paymentMode} / {p.paymentStatus}</span></p>
                    <p><span className="text-muted-foreground">Charge / Total:</span> <span className="font-medium">৳{p.deliveryCharge} / ৳{p.totalPayable}</span></p>
                    <p><span className="text-muted-foreground">Origin:</span> <span className="font-medium">{branchName(p.originBranchId as string)}</span></p>
                    <p><span className="text-muted-foreground">Destination:</span> <span className="font-medium">{branchName(p.destinationBranchId as string)}</span></p>
                    <p><span className="text-muted-foreground">Current branch:</span> <span className="font-medium">{branchName(p.currentBranchId as string | null)}</span></p>
                    <p><span className="text-muted-foreground">Sender:</span> <span className="font-medium">{p.sender?.name} ({p.sender?.phone})</span></p>
                    <p><span className="text-muted-foreground">Receiver:</span> <span className="font-medium">{p.receiver?.name} ({p.receiver?.phone})</span></p>
                    <p><span className="text-muted-foreground">Delivery attempts:</span> <span className="font-medium">{p.deliveryAttemptCount ?? 0} / 3</span></p>
                    {sameBranch ? <p className="rounded-md bg-muted px-3 py-2 text-muted-foreground">Same-branch booking: interbranch dispatch/arrival is not required.</p> : null}

                    <div className="pt-2">
                      <p className="mb-2 font-medium">Actions (shown only when eligible for your branch)</p>
                      <div className="flex flex-wrap gap-2">
                        {isOrigin && p.parcelStatus === "BOOKED" ? <Button size="sm" disabled={actionLoading !== null} onClick={() => void doAction("receive-origin", undefined, "Confirm physical receipt at origin branch?")}>{actionLoading === "receive-origin" ? "Working..." : "Receive at origin"}</Button> : null}
                        {isOrigin && isCurrent && p.parcelStatus === "RECEIVED_AT_ORIGIN" && !sameBranch ? <Button size="sm" disabled={actionLoading !== null} onClick={() => void doAction("dispatch", undefined, "Dispatch this parcel from your branch?")}>{actionLoading === "dispatch" ? "Working..." : "Dispatch"}</Button> : null}
                        {isDest && p.parcelStatus === "DISPATCHED" && !sameBranch ? <Button size="sm" disabled={actionLoading !== null} onClick={() => void doAction("receive-destination", undefined, "Confirm arrival at destination branch?")}>{actionLoading === "receive-destination" ? "Working..." : "Receive at destination"}</Button> : null}
                        {isDest && isCurrent && ((sameBranch && (p.parcelStatus === "RECEIVED_AT_ORIGIN" || p.parcelStatus === "DELIVERY_FAILED")) || (!sameBranch && (p.parcelStatus === "RECEIVED_AT_DESTINATION" || p.parcelStatus === "DELIVERY_FAILED"))) && (p.deliveryAttemptCount ?? 0) < 3 ? <Button size="sm" disabled={actionLoading !== null} onClick={() => void doAction("out-for-delivery", undefined, "Mark this parcel out for delivery?")}>{actionLoading === "out-for-delivery" ? "Working..." : "Out for delivery"}</Button> : null}
                      </div>

                      {isDest && p.parcelStatus === "OUT_FOR_DELIVERY" ? (
                        <div className="mt-4 space-y-3 rounded-lg border border-border p-3">
                          <p className="font-medium">Complete delivery</p>
                          {p.paymentMode === "COD" ? (
                            <label className="text-sm block"><span className="mb-1 block">COD collected amount (BDT, must be &gt;= ৳{p.totalPayable})</span><Input type="number" min="0" step="1" value={codAmount} onChange={(e) => setCodAmount(e.target.value)} /></label>
                          ) : <p className="text-xs text-muted-foreground">Prepaid parcel: no COD collection required.</p>}
                          <div className="flex flex-wrap gap-2">
                            <Button size="sm" disabled={actionLoading !== null} onClick={() => void doAction("deliver", p.paymentMode === "COD" ? { codCollectedAmount: Number(codAmount) } : {}, "Mark parcel as delivered?")}>{actionLoading === "deliver" ? "Working..." : "Mark delivered"}</Button>
                          </div>
                          <div className="border-t border-border pt-3">
                            <label className="text-sm block"><span className="mb-1 block">Failure reason (for failed attempt)</span><Input value={failReason} onChange={(e) => setFailReason(e.target.value)} placeholder="e.g. Receiver unavailable" /></label>
                            <Button size="sm" variant="destructive" className="mt-2" disabled={actionLoading !== null} onClick={() => void doAction("fail-delivery", { reason: failReason }, "Record a failed delivery attempt?")}>{actionLoading === "fail-delivery" ? "Working..." : "Record failed delivery"}</Button>
                          </div>
                        </div>
                      ) : null}

                      {!isOrigin && !isDest && !isCurrent ? <p className="text-xs text-muted-foreground mt-2">No actions available (parcel is not assigned to your branch).</p> : null}
                    </div>
                  </div>

                  <div>
                    <p className="mb-2 font-medium text-sm">Tracking history (internal/operator view)</p>
                    <div className="space-y-3">
                      {(detail?.history ?? []).map((h, i) => (
                        <div key={`${h.status}-${h.createdAt ?? i}`} className="rounded-md border border-border p-3 text-sm">
                          <div className="flex items-center justify-between gap-2"><span className="font-medium">{h.status}</span><span className="text-xs text-muted-foreground">{h.createdAt ? new Date(h.createdAt).toLocaleString() : ""}</span></div>
                          {h.note ? <p className="mt-1 text-muted-foreground">{h.note}</p> : null}
                          <p className="mt-1 text-xs text-muted-foreground">{h.location}{h.actorRole ? ` • ${h.actorRole}` : ""}{h.isPublic === false ? " • internal" : ""}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : <p className="text-sm text-muted-foreground">No parcel selected.</p>}
            </CardContent>
          </Card>
        </div>
      </main>
      <Footer />
    </div>
  );
}

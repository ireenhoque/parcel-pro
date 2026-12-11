"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/landing/navbar";
import { Footer } from "@/components/landing/footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import type { PaginatedParcelsResponse, PaginationMeta, Parcel, TrackingEvent } from "@/lib/types";

type Detail = { parcel: Parcel; history: Array<TrackingEvent & { _id?: string; createdAt?: string; actorRole?: string | null; isPublic?: boolean }>; };

export default function AdminFailedParcelsPage() {
  const { data: session, isPending } = authClient.useSession();
  const role = (session?.user as { role?: string } | undefined)?.role;
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Detail | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (targetPage = page) => {
    setLoading(true); setError(null);
    try {
      const res = await apiRequest<PaginatedParcelsResponse>(`/api/v1/parcels/admin/problems?page=${targetPage}&limit=20`);
      setParcels(res.parcels);
      setPagination(res.pagination);
    }
    catch (e) { setError(e instanceof Error ? e.message : "Failed to load"); }
    finally { setLoading(false); }
  }, [page]);

    // manual initial load via render guard

  const open = async (id: string) => {
    setError(null);
    try { setSelected(await apiRequest<Detail>(`/api/v1/parcels/admin/${id}`)); setNote(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed to load parcel"); }
  };

  const resolve = async (action: "CANCEL" | "RETURN_TO_BRANCH") => {
    if (!selected) return;
    const label = action === "CANCEL" ? "Cancel this parcel?" : "Mark parcel as returned/held at destination branch for manual handling?";
    if (!window.confirm(label)) return;
    setBusy(true); setError(null);
    try {
      await apiRequest(`/api/v1/parcels/admin/${selected.parcel._id}/resolve`, { method: "POST", body: JSON.stringify({ action, note }) });
      setSelected(null); setNote(""); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Action failed"); }
    finally { setBusy(false); }
  };

  if (isPending) return <div className="min-h-screen bg-background px-6 py-16 text-sm text-muted-foreground">Loading...</div>;
  if (!session) return <div className="min-h-screen bg-background"><Navbar /><main className="mx-auto max-w-lg px-4 py-16"><Card><CardHeader><CardTitle>Login required</CardTitle><CardDescription>Log in as an admin.</CardDescription></CardHeader><CardContent><Button asChild><Link href="/login">Log in</Link></Button></CardContent></Card></main><Footer /></div>;
  if (role !== "ADMIN") return <div className="min-h-screen bg-background"><Navbar /><main className="mx-auto max-w-lg px-4 py-16"><Card><CardHeader><CardTitle>Admin access required</CardTitle><CardDescription>This page is for admins only.</CardDescription></CardHeader><CardContent><Button asChild variant="outline"><Link href="/">Go home</Link></Button></CardContent></Card></main><Footer /></div>;
  if (!hasLoaded && !loading) { setHasLoaded(true); void load(); }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">Admin</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">Failed delivery review</h1>
            <p className="mt-2 text-sm text-muted-foreground">Review parcels with failed delivery attempts and apply manual resolution (no automated return/refund).</p>
          </div>
          <Button variant="outline" onClick={() => void load()}>Refresh</Button>
        </div>
        {error ? <div className="mt-6 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive" role="alert">{error}</div> : null}

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <div className="space-y-3">
            {loading ? <p className="text-sm text-muted-foreground">Loading...</p> : parcels.length === 0 ? <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">No failed-delivery parcels found.</div> : parcels.map((p) => (
              <button key={p._id} onClick={() => void open(p._id)} className={`w-full rounded-xl border p-4 text-left ${selected?.parcel._id === p._id ? "border-primary bg-primary/5" : "border-border bg-card hover:bg-muted/30"}`}>
                <div className="flex justify-between gap-2">
                  <div>
                    <p className="font-semibold">{p.trackingId}</p>
                    <p className="text-xs text-muted-foreground">{p.parcelStatus} • Attempts: {p.deliveryAttemptCount ?? 0}/3 • {p.paymentMode}</p>
                  </div>
                  <span className="text-xs rounded-full bg-muted px-2 py-1 h-fit">{p.paymentStatus}</span>
                </div>
              </button>
            )) }
            {parcels.length > 0 ? (
              <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
                <span>Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)</span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={pagination.page <= 1} onClick={() => { const next = Math.max(1, page - 1); setPage(next); void load(next); }}>Previous</Button>
                  <Button size="sm" variant="outline" disabled={pagination.page >= pagination.totalPages} onClick={() => { const next = page + 1; setPage(next); void load(next); }}>Next</Button>
                </div>
              </div>
            ) : null}
          </div>

          <Card>
            <CardHeader><CardTitle>Resolution</CardTitle><CardDescription>{selected ? selected.parcel.trackingId : "Select a parcel."}</CardDescription></CardHeader>
            <CardContent>
              {selected ? (
                <div className="space-y-4 text-sm">
                  <p><span className="text-muted-foreground">Status:</span> <span className="font-medium">{selected.parcel.parcelStatus}</span></p>
                  <p><span className="text-muted-foreground">Attempts:</span> <span className="font-medium">{selected.parcel.deliveryAttemptCount ?? 0}/3</span></p>
                  <p><span className="text-muted-foreground">Total payable:</span> <span className="font-medium">৳{selected.parcel.totalPayable}</span></p>
                  <label className="block"><span className="mb-1 block font-medium">Admin note (optional)</span><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason / manual handling note" /></label>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => void resolve("RETURN_TO_BRANCH")}>{busy ? "Working..." : "Return/Hold at destination (manual)"}</Button>
                    <Button size="sm" variant="destructive" disabled={busy} onClick={() => void resolve("CANCEL")}>{busy ? "Working..." : "Cancel parcel"}</Button>
                  </div>
                  <div>
                    <p className="font-medium mb-2">Tracking history</p>
                    <div className="space-y-2 max-h-80 overflow-auto pr-1">
                      {selected.history.map((h, i) => (
                        <div key={`${h.status}-${h.createdAt ?? i}`} className="rounded-md border border-border p-2">
                          <div className="flex justify-between gap-2"><span className="font-medium">{h.status}</span><span className="text-xs text-muted-foreground">{h.createdAt ? new Date(h.createdAt).toLocaleString() : ""}</span></div>
                          {h.note ? <p className="text-muted-foreground">{h.note}</p> : null}
                          <p className="text-xs text-muted-foreground">{h.location}{h.actorRole ? ` • ${h.actorRole}` : ""}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">No automated return or refund is performed. Refunds/payments remain manual/pending integration.</p>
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

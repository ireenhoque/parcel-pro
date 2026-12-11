"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/landing/navbar";
import { Footer } from "@/components/landing/footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import type { Branch, PaginationMeta } from "@/lib/types";

type Parcel = {
  _id: string; trackingId: string; parcelStatus: string; paymentStatus: string; paymentMode: string;
  deliveryCharge: number; totalPayable: number; weightKg: number; category: string; description?: string;
  deliveryInstructions?: string; declaredValue?: number; codCollectionAmount?: number;
  originBranchId: string; destinationBranchId: string;
  sender: { name: string; phone: string; address: string; district: string; area: string };
  receiver: { name: string; phone: string; address: string; district: string; area: string };
  paymentDeadlineAt?: string | null;
  paidAt?: string | null;
  createdAt?: string;
};

const isPayablePrepaid = (p: Parcel) => {
  if (p.paymentMode !== "PREPAID") return false;
  if (p.parcelStatus !== "BOOKED") return false;
  if (p.paymentStatus !== "UNPAID" && p.paymentStatus !== "PENDING") return false;
  if (p.paymentDeadlineAt && new Date(p.paymentDeadlineAt).getTime() < Date.now()) return false;
  return true;
};

export default function MyParcelsPage() {
  const { data: session, isPending } = authClient.useSession();
  const role = (session?.user as { role?: string } | undefined)?.role;
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [edit, setEdit] = useState<Parcel | null>(null);
  const [saving, setSaving] = useState(false);
  const [payingId, setPayingId] = useState<string | null>(null);

  const load = useCallback(async (targetPage = page) => {
    setError(null);
    try {
      const [pRes, b] = await Promise.all([
        apiRequest<{ parcels: Parcel[]; pagination: PaginationMeta }>(`/api/v1/parcels/mine?page=${targetPage}&limit=20`),
        apiRequest<Branch[]>("/api/v1/branches"),
      ]);
      setParcels(pRes.parcels);
      setPagination(pRes.pagination);
      setBranches(b);
      setLoaded(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load parcels");
      setLoaded(true);
    }
  }, [page]);

  useEffect(() => {
    if (isPending || role !== "CUSTOMER") return;
    let cancelled = false;
    (async () => {
      try {
        const [pRes, b] = await Promise.all([
          apiRequest<{ parcels: Parcel[]; pagination: PaginationMeta }>(`/api/v1/parcels/mine?page=${page}&limit=20`),
          apiRequest<Branch[]>("/api/v1/branches"),
        ]);
        if (cancelled) return;
        setParcels(pRes.parcels); setPagination(pRes.pagination); setBranches(b); setLoaded(true);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Failed to load parcels");
        setLoaded(true);
      }
    })();
    return () => { cancelled = true; };
  }, [isPending, role, page]);

  const loading = !isPending && role === "CUSTOMER" && !loaded;

  const branchName = (id: string) => branches.find((b) => b._id === id)?.name ?? id;

  const cancel = async (id: string) => {
    if (!confirm("Cancel this booking? This is only allowed before origin branch receipt.")) return;
    try {
      await apiRequest(`/api/v1/parcels/${id}/cancel`, { method: "POST" });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Cancel failed");
    }
  };

  const startEdit = (p: Parcel) => {
    setEditingId(p._id);
    setEdit(JSON.parse(JSON.stringify(p)));
  };

  const payNow = async (parcelId: string) => {
    setPayingId(parcelId);
    setError(null);
    try {
      const res = await apiRequest<{ gatewayUrl: string }>("/api/v1/payments/sslcommerz/initiate", {
        method: "POST",
        body: JSON.stringify({ parcelId }),
      });
      window.location.assign(res.gatewayUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not initiate payment");
      setPayingId(null);
    }
  };

  const saveEdit = async () => {
    if (!edit) return;
    setSaving(true);
    setError(null);
    try {
      await apiRequest(`/api/v1/parcels/${edit._id}`, {
        method: "PATCH",
        body: JSON.stringify({
          sender: edit.sender,
          receiver: edit.receiver,
          originBranchId: edit.originBranchId,
          destinationBranchId: edit.destinationBranchId,
          category: edit.category,
          description: edit.description ?? "",
          weightKg: Number(edit.weightKg),
          declaredValue: Number(edit.declaredValue ?? 0),
          deliveryInstructions: edit.deliveryInstructions ?? "",
          paymentMode: edit.paymentMode,
          codCollectionAmount: Number(edit.codCollectionAmount ?? 0),
        }),
      });
      setEditingId(null);
      setEdit(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed");
    } finally {
      setSaving(false);
    }
  };

  if (isPending) return <div className="min-h-screen bg-background px-6 py-16 text-sm text-muted-foreground">Loading...</div>;
  if (!session) {
    return (
      <div className="min-h-screen bg-background"><Navbar /><main className="mx-auto max-w-lg px-4 py-16"><Card><CardHeader><CardTitle>Login required</CardTitle><CardDescription>Log in to view your parcels.</CardDescription></CardHeader><CardContent><Button asChild><Link href="/login">Log in</Link></Button></CardContent></Card></main><Footer /></div>
    );
  }
  if (role !== "CUSTOMER") {
    return (
      <div className="min-h-screen bg-background"><Navbar /><main className="mx-auto max-w-lg px-4 py-16"><Card><CardHeader><CardTitle>Customer account required</CardTitle><CardDescription>Only customers can view customer parcels.</CardDescription></CardHeader><CardContent><Button asChild variant="outline"><Link href="/">Go home</Link></Button></CardContent></Card></main><Footer /></div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">Customer</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">My parcels</h1>
            <p className="mt-2 text-sm text-muted-foreground">View your bookings. You can edit or cancel only before the origin branch receives the parcel.</p>
          </div>
          <Button asChild><Link href="/book-parcel">Book a parcel</Link></Button>
        </div>

        {error ? <div className="mt-6 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive" role="alert">{error}</div> : null}

        {loading ? (
          <p className="mt-8 text-sm text-muted-foreground">Loading parcels...</p>
        ) : parcels.length === 0 ? (
          <div className="mt-8 rounded-xl border border-dashed border-border bg-card p-8 text-center">
            <h2 className="text-lg font-semibold">No parcels yet</h2>
            <p className="mt-2 text-sm text-muted-foreground">Create your first booking.</p>
            <Button asChild className="mt-4"><Link href="/book-parcel">Book a parcel</Link></Button>
          </div>
        ) : (
          <div className="mt-8 space-y-4">
            {parcels.map((p) => (
              <Card key={p._id}>
                <CardHeader className="gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <CardTitle className="text-lg">{p.trackingId}</CardTitle>
                    <CardDescription>{p.category} • {p.weightKg} kg • {p.paymentMode} • ৳{p.deliveryCharge} charge • Total ৳{p.totalPayable}</CardDescription>
                    <p className="mt-2 text-sm text-muted-foreground">{branchName(p.originBranchId)} → {branchName(p.destinationBranchId)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="rounded-full bg-muted px-2.5 py-1 font-medium text-foreground">{p.parcelStatus}</span>
                    <span className="rounded-full bg-muted px-2.5 py-1 font-medium text-foreground">{p.paymentStatus}</span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="grid gap-2 sm:grid-cols-2 text-muted-foreground">
                    <p><span className="font-medium text-foreground">Sender:</span> {p.sender.name}, {p.sender.phone}</p>
                    <p><span className="font-medium text-foreground">Receiver:</span> {p.receiver.name}, {p.receiver.phone}</p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" asChild>
                      <Link href={`/my-parcels/${p._id}`}>View details</Link>
                    </Button>
                    {isPayablePrepaid(p) ? (
                      <Button size="sm" onClick={() => void payNow(p._id)} disabled={payingId === p._id}>
                        {payingId === p._id ? "Redirecting..." : `Pay Now (৳${p.totalPayable})`}
                      </Button>
                    ) : null}
                    {p.parcelStatus === "BOOKED" ? (
                      <>
                        <Button size="sm" variant="outline" onClick={() => startEdit(p)}>Edit</Button>
                        <Button size="sm" variant="destructive" onClick={() => void cancel(p._id)}>Cancel booking</Button>
                      </>
                    ) : null}
                  </div>
                  {p.parcelStatus !== "BOOKED" ? (
                    <p className="text-muted-foreground">This parcel can no longer be edited or cancelled by the customer.</p>
                  ) : null}

                  {editingId === p._id && edit ? (
                    <div className="mt-4 rounded-lg border border-border bg-muted/20 p-4 space-y-3">
                      <p className="font-medium text-foreground">Edit booking (before origin receipt)</p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="text-sm"><span className="mb-1 block">Sender name</span><Input value={edit.sender.name} onChange={(e) => setEdit({ ...edit, sender: { ...edit.sender, name: e.target.value } })} /></label>
                        <label className="text-sm"><span className="mb-1 block">Sender phone</span><Input value={edit.sender.phone} onChange={(e) => setEdit({ ...edit, sender: { ...edit.sender, phone: e.target.value } })} /></label>
                        <label className="text-sm"><span className="mb-1 block">Sender address</span><Input value={edit.sender.address} onChange={(e) => setEdit({ ...edit, sender: { ...edit.sender, address: e.target.value } })} /></label>
                        <label className="text-sm"><span className="mb-1 block">Sender district</span><Input value={edit.sender.district} onChange={(e) => setEdit({ ...edit, sender: { ...edit.sender, district: e.target.value } })} /></label>
                        <label className="text-sm"><span className="mb-1 block">Receiver name</span><Input value={edit.receiver.name} onChange={(e) => setEdit({ ...edit, receiver: { ...edit.receiver, name: e.target.value } })} /></label>
                        <label className="text-sm"><span className="mb-1 block">Receiver phone</span><Input value={edit.receiver.phone} onChange={(e) => setEdit({ ...edit, receiver: { ...edit.receiver, phone: e.target.value } })} /></label>
                        <label className="text-sm"><span className="mb-1 block">Receiver address</span><Input value={edit.receiver.address} onChange={(e) => setEdit({ ...edit, receiver: { ...edit.receiver, address: e.target.value } })} /></label>
                        <label className="text-sm"><span className="mb-1 block">Receiver district</span><Input value={edit.receiver.district} onChange={(e) => setEdit({ ...edit, receiver: { ...edit.receiver, district: e.target.value } })} /></label>
                        <label className="text-sm"><span className="mb-1 block">Weight (kg)</span><Input type="number" min="0.1" max="30" step="0.1" value={String(edit.weightKg)} onChange={(e) => setEdit({ ...edit, weightKg: Number(e.target.value) })} /></label>
                        <label className="text-sm"><span className="mb-1 block">Category</span><select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>{["DOCUMENT","PARCEL","ELECTRONICS","FRAGILE","OTHER"].map(c => <option key={c} value={c}>{c}</option>)}</select></label>
                        <label className="text-sm sm:col-span-2"><span className="mb-1 block">Delivery instructions</span><Input value={edit.deliveryInstructions ?? ""} onChange={(e) => setEdit({ ...edit, deliveryInstructions: e.target.value })} /></label>
                      </div>
                      <p className="text-xs text-muted-foreground">Server will revalidate, ensure branches are active, and recalculate delivery charge/total.</p>
                      <div className="flex gap-2"><Button size="sm" onClick={() => void saveEdit()} disabled={saving}>{saving ? "Saving..." : "Save changes"}</Button><Button size="sm" variant="outline" onClick={() => { setEditingId(null); setEdit(null); }}>Cancel</Button></div>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))}
            <div className="flex items-center justify-between pt-2 text-sm text-muted-foreground">
              <span>Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={pagination.page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</Button>
                <Button size="sm" variant="outline" disabled={pagination.page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
              </div>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}

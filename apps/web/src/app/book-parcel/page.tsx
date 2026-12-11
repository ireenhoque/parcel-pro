"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PackageCheck } from "lucide-react";

import { Navbar } from "@/components/landing/navbar";
import { Footer } from "@/components/landing/footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import type { Branch } from "@/lib/types";

type Contact = { name: string; phone: string; address: string; district: string; area: string };
type FormState = {
  sender: Contact; receiver: Contact; originBranchId: string; destinationBranchId: string;
  category: string; description: string; weightKg: string; declaredValue: string; deliveryInstructions: string;
  paymentMode: "PREPAID" | "COD"; codCollectionAmount: string;
};
const emptyContact: Contact = { name: "", phone: "", address: "", district: "", area: "" };
const initial: FormState = {
  sender: { ...emptyContact }, receiver: { ...emptyContact }, originBranchId: "", destinationBranchId: "",
  category: "PARCEL", description: "", weightKg: "1", declaredValue: "0", deliveryInstructions: "", paymentMode: "PREPAID", codCollectionAmount: "0",
};
const categories = ["DOCUMENT", "PARCEL", "ELECTRONICS", "FRAGILE", "OTHER"] as const;
function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return <label className={`text-sm ${className}`}><span className="mb-1 block font-medium text-foreground">{label}</span>{children}</label>;
}

export default function BookParcelPage() {
  const { data: session, isPending } = authClient.useSession();
  const role = (session?.user as { role?: string } | undefined)?.role;
  const [branches, setBranches] = useState<Branch[]>([]);
  const [form, setForm] = useState<FormState>(initial);
  const [quoteValue, setQuoteValue] = useState<number | null>(null);
  const [quoteErrorValue, setQuoteErrorValue] = useState<string | null>(null);
  const [loadingBranches, setLoadingBranches] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ trackingId: string; id: string; paymentMode: "PREPAID" | "COD" } | null>(null);

  useEffect(() => { apiRequest<Branch[]>("/api/v1/branches").then(setBranches).catch(() => setBranches([])).finally(() => setLoadingBranches(false)); }, []);
  const selectedOrigin = useMemo(() => branches.find((b) => b._id === form.originBranchId), [branches, form.originBranchId]);
  const selectedDest = useMemo(() => branches.find((b) => b._id === form.destinationBranchId), [branches, form.destinationBranchId]);

  useEffect(() => {
    const weight = Number(form.weightKg);
    if (!form.originBranchId || !form.destinationBranchId || !Number.isFinite(weight) || weight <= 0 || weight > 30) return;
    const timer = setTimeout(() => {
      apiRequest<{ deliveryCharge: number }>("/api/v1/parcels/quote", { method: "POST", body: JSON.stringify({ originBranchId: form.originBranchId, destinationBranchId: form.destinationBranchId, weightKg: weight }) })
        .then((d) => { setQuoteValue(d.deliveryCharge); setQuoteErrorValue(null); })
        .catch((e: unknown) => { setQuoteValue(null); setQuoteErrorValue(e instanceof Error ? e.message : "Could not calculate charge"); });
    }, 250);
    return () => clearTimeout(timer);
  }, [form.originBranchId, form.destinationBranchId, form.weightKg]);

  const quoteReady = !!form.originBranchId && !!form.destinationBranchId && Number.isFinite(Number(form.weightKg)) && Number(form.weightKg) > 0 && Number(form.weightKg) <= 30;
  const shownQuote = quoteReady ? quoteValue : null;
  const shownQuoteError = quoteReady ? quoteErrorValue : null;

  const setContact = (which: "sender" | "receiver", key: keyof Contact, value: string) => setForm((p) => ({ ...p, [which]: { ...p[which], [key]: value } }));
  const validate = (): string | null => {
    for (const which of ["sender", "receiver"] as const) for (const key of ["name", "phone", "address", "district", "area"] as const) if (!form[which][key].trim()) return `${which}.${key} is required`;
    if (!form.originBranchId) return "Origin branch is required";
    if (!form.destinationBranchId) return "Destination branch is required";
    const w = Number(form.weightKg); if (!Number.isFinite(w) || w <= 0) return "Weight must be greater than 0"; if (w > 30) return "Weight must not exceed 30 kg";
    const dv = Number(form.declaredValue); if (!Number.isInteger(dv) || dv < 0) return "Declared value must be a non-negative integer";
    if (form.paymentMode === "COD") { const cod = Number(form.codCollectionAmount); if (!Number.isInteger(cod) || cod < 0) return "COD collection amount must be a non-negative integer"; }
    return null;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null); const msg = validate(); if (msg) { setError(msg); return; }
    setSubmitting(true);
    try {
      const result = await apiRequest<{ trackingId: string; _id: string }>("/api/v1/parcels", {
        method: "POST",
        body: JSON.stringify({
          sender: form.sender, receiver: form.receiver, originBranchId: form.originBranchId, destinationBranchId: form.destinationBranchId,
          category: form.category, description: form.description, weightKg: Number(form.weightKg), declaredValue: Number(form.declaredValue || 0),
          deliveryInstructions: form.deliveryInstructions, paymentMode: form.paymentMode,
          codCollectionAmount: form.paymentMode === "COD" ? Number(form.codCollectionAmount || 0) : 0,
        }),
      });
      setSuccess({ trackingId: result.trackingId, id: result._id, paymentMode: form.paymentMode });
    } catch (err) { setError(err instanceof Error ? err.message : "Failed to create booking"); } finally { setSubmitting(false); }
  };

  if (isPending) return <div className="min-h-screen bg-background px-6 py-16 text-sm text-muted-foreground">Loading...</div>;
  if (!session) return <div className="min-h-screen bg-background"><Navbar /><main className="mx-auto max-w-lg px-4 py-16"><Card><CardHeader><CardTitle>Login required</CardTitle><CardDescription>Please log in as a customer to book a parcel.</CardDescription></CardHeader><CardContent><Button asChild><Link href="/login">Log in</Link></Button></CardContent></Card></main><Footer /></div>;
  if (role !== "CUSTOMER") return <div className="min-h-screen bg-background"><Navbar /><main className="mx-auto max-w-lg px-4 py-16"><Card><CardHeader><CardTitle>Customer account required</CardTitle><CardDescription>Only customer accounts can create parcel bookings.</CardDescription></CardHeader><CardContent><Button asChild variant="outline"><Link href="/">Go home</Link></Button></CardContent></Card></main><Footer /></div>;

  if (success) {
    return (
      <div className="min-h-screen bg-background"><Navbar />
        <main className="mx-auto max-w-2xl px-4 py-16 sm:px-6"><Card>
          <CardHeader><div className="flex items-center gap-3"><div className="rounded-full bg-primary/10 p-2 text-primary"><PackageCheck className="h-6 w-6" /></div><div><CardTitle>Booking created</CardTitle><CardDescription>Your parcel booking was created successfully.</CardDescription></div></div></CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-border bg-muted/40 p-4"><p className="text-sm text-muted-foreground">Tracking ID</p><p className="mt-1 text-2xl font-semibold tracking-tight text-foreground">{success.trackingId}</p></div>
            <p className="text-sm text-muted-foreground">
              {success.paymentMode === "PREPAID"
                ? "Please complete your online payment within 24 hours before bringing the parcel to the origin branch."
                : "Bring the parcel to the selected origin branch. Payment will be collected upon delivery."}
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild>
                <Link href={`/my-parcels/${success.id}`}>
                  {success.paymentMode === "PREPAID" ? "View & pay now" : "View parcel details"}
                </Link>
              </Button>
              <Button variant="outline" asChild><Link href="/my-parcels">My parcels</Link></Button>
              <Button variant="outline" onClick={() => { setSuccess(null); setForm(initial); setQuoteValue(null); }}>Book another parcel</Button>
            </div>
          </CardContent>
        </Card></main><Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground"><Navbar />
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="max-w-2xl"><p className="text-sm font-semibold uppercase tracking-wide text-primary">Customer Booking</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Book a parcel</h1><p className="mt-2 text-sm text-muted-foreground">Enter sender, receiver, and parcel details. The delivery charge is calculated by the server from selected branches and weight.</p></div>
        <form onSubmit={submit} className="mt-8 grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card><CardHeader><CardTitle>Sender information</CardTitle></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label="Name"><Input value={form.sender.name} onChange={(e) => setContact("sender", "name", e.target.value)} required /></Field>
              <Field label="Phone"><Input value={form.sender.phone} onChange={(e) => setContact("sender", "phone", e.target.value)} required /></Field>
              <Field label="Address" className="sm:col-span-2"><Input value={form.sender.address} onChange={(e) => setContact("sender", "address", e.target.value)} required /></Field>
              <Field label="District"><Input value={form.sender.district} onChange={(e) => setContact("sender", "district", e.target.value)} required placeholder="e.g. Dhaka" /></Field>
              <Field label="Area"><Input value={form.sender.area} onChange={(e) => setContact("sender", "area", e.target.value)} required /></Field>
            </CardContent></Card>
            <Card><CardHeader><CardTitle>Receiver information</CardTitle></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label="Name"><Input value={form.receiver.name} onChange={(e) => setContact("receiver", "name", e.target.value)} required /></Field>
              <Field label="Phone"><Input value={form.receiver.phone} onChange={(e) => setContact("receiver", "phone", e.target.value)} required /></Field>
              <Field label="Address" className="sm:col-span-2"><Input value={form.receiver.address} onChange={(e) => setContact("receiver", "address", e.target.value)} required /></Field>
              <Field label="District"><Input value={form.receiver.district} onChange={(e) => setContact("receiver", "district", e.target.value)} required placeholder="e.g. Dhaka" /></Field>
              <Field label="Area"><Input value={form.receiver.area} onChange={(e) => setContact("receiver", "area", e.target.value)} required /></Field>
            </CardContent></Card>
            <Card><CardHeader><CardTitle>Parcel & branch details</CardTitle></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label="Origin branch"><select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={form.originBranchId} onChange={(e) => setForm((p) => ({ ...p, originBranchId: e.target.value }))} required><option value="">{loadingBranches ? "Loading branches..." : "Select origin branch"}</option>{branches.map((b) => <option key={b._id} value={b._id}>{b.name} ({b.district})</option>)}</select></Field>
              <Field label="Destination branch"><select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={form.destinationBranchId} onChange={(e) => setForm((p) => ({ ...p, destinationBranchId: e.target.value }))} required><option value="">{loadingBranches ? "Loading branches..." : "Select destination branch"}</option>{branches.map((b) => <option key={b._id} value={b._id}>{b.name} ({b.district})</option>)}</select></Field>
              <Field label="Category"><select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={form.category} onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}>{categories.map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
              <Field label="Weight (kg)"><Input type="number" min="0.1" max="30" step="0.1" value={form.weightKg} onChange={(e) => setForm((p) => ({ ...p, weightKg: e.target.value }))} required /></Field>
              <Field label="Declared value (BDT, optional)"><Input type="number" min="0" step="1" value={form.declaredValue} onChange={(e) => setForm((p) => ({ ...p, declaredValue: e.target.value }))} /></Field>
              <Field label="Payment mode"><select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={form.paymentMode} onChange={(e) => setForm((p) => ({ ...p, paymentMode: e.target.value as "PREPAID" | "COD" }))}><option value="PREPAID">PREPAID (pay before processing)</option><option value="COD">COD (collect at delivery)</option></select></Field>
              {form.paymentMode === "COD" ? <Field label="Product collection amount (BDT)"><Input type="number" min="0" step="1" value={form.codCollectionAmount} onChange={(e) => setForm((p) => ({ ...p, codCollectionAmount: e.target.value }))} /></Field> : null}
              <Field label="Description" className="sm:col-span-2"><Input value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} placeholder="What is inside the parcel?" /></Field>
              <Field label="Delivery instructions (optional)" className="sm:col-span-2"><Input value={form.deliveryInstructions} onChange={(e) => setForm((p) => ({ ...p, deliveryInstructions: e.target.value }))} placeholder="Optional instructions" /></Field>
            </CardContent></Card>
          </div>
          <div className="space-y-6">
            <Card><CardHeader><CardTitle>Price estimate</CardTitle><CardDescription>Server-calculated on booking. This preview is informational.</CardDescription></CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Route</span><span className="font-medium text-foreground">{selectedOrigin && selectedDest ? (selectedOrigin.district.trim().toLowerCase() === "dhaka" && selectedDest.district.trim().toLowerCase() === "dhaka" ? "Dhaka to Dhaka" : "Other route") : "Select branches"}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Weight</span><span className="font-medium text-foreground">{form.weightKg || "-"} kg</span></div>
                <div className="flex justify-between border-t border-border pt-3"><span className="text-muted-foreground">Estimated delivery charge</span><span className="text-lg font-semibold text-foreground">{shownQuote !== null ? `৳${shownQuote}` : "-"}</span></div>
                {form.paymentMode === "COD" ? <div className="flex justify-between"><span className="text-muted-foreground">COD product collection</span><span className="font-medium text-foreground">৳{Number(form.codCollectionAmount || 0)}</span></div> : null}
                {form.paymentMode === "COD" && shownQuote !== null ? <div className="flex justify-between"><span className="text-muted-foreground">Total collectible (est.)</span><span className="font-medium text-foreground">{`৳${shownQuote + Number(form.codCollectionAmount || 0)}`}</span></div> : null}
                {shownQuoteError ? <p className="text-destructive">{shownQuoteError}</p> : null}
                <p className="text-xs text-muted-foreground">Max 30 kg. Dhaka–Dhaka: ৳60 up to 1 kg. Other routes: ৳120 up to 1 kg. +৳20 per extra kg or partial kg. The backend recalculates and saves the final charge.</p>
              </CardContent>
            </Card>
            {error ? <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert">{error}</div> : null}
            <Button type="submit" className="w-full" disabled={submitting || loadingBranches}>{submitting ? "Creating booking..." : "Confirm booking"}</Button>
            <p className="text-xs text-muted-foreground">You will bring the parcel to the selected origin branch. Prepaid parcels must be paid before branch processing.</p>
          </div>
        </form>
      </main><Footer />
    </div>
  );
}


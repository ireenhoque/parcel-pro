"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CreditCard } from "lucide-react";

import { Navbar } from "@/components/landing/navbar";
import { Footer } from "@/components/landing/footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiRequest } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import type { Branch, GatewayPayment, PaginatedPaymentsResponse, Parcel } from "@/lib/types";

const isPayablePrepaid = (p: Parcel) => {
  if (p.paymentMode !== "PREPAID") return false;
  if (p.parcelStatus !== "BOOKED") return false;
  if (p.paymentStatus !== "UNPAID" && p.paymentStatus !== "PENDING") return false;
  if (p.paymentDeadlineAt && new Date(p.paymentDeadlineAt).getTime() < Date.now()) return false;
  return true;
};

function CustomerParcelDetailContent() {
  const params = useParams<{ id: string }>();
  const parcelId = String(params?.id ?? "");
  const { data: session, isPending } = authClient.useSession();
  const role = (session?.user as { role?: string } | undefined)?.role;

  const [parcel, setParcel] = useState<Parcel | null>(null);
  const [payments, setPayments] = useState<GatewayPayment[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);

  const load = useCallback(async () => {
    if (!parcelId) return;
    setError(null);
    try {
      const [p, payRes, branchList] = await Promise.all([
        apiRequest<Parcel>(`/api/v1/parcels/${parcelId}`),
        apiRequest<PaginatedPaymentsResponse>(`/api/v1/payments/mine?parcelId=${parcelId}&limit=20`),
        apiRequest<Branch[]>("/api/v1/branches"),
      ]);
      setParcel(p);
      setPayments(payRes.payments);
      setBranches(branchList);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load parcel details");
    } finally {
      setLoaded(true);
    }
  }, [parcelId]);

  useEffect(() => {
    if (isPending || role !== "CUSTOMER" || !parcelId) return;
    let cancelled = false;
    Promise.all([
      apiRequest<Parcel>(`/api/v1/parcels/${parcelId}`),
      apiRequest<PaginatedPaymentsResponse>(`/api/v1/payments/mine?parcelId=${parcelId}&limit=20`),
      apiRequest<Branch[]>("/api/v1/branches"),
    ])
      .then(([p, payRes, branchList]) => {
        if (cancelled) return;
        setParcel(p);
        setPayments(payRes.payments);
        setBranches(branchList);
        setError(null);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Failed to load parcel details");
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isPending, role, parcelId]);

  const payNow = async () => {
    if (!parcel) return;
    setPaying(true);
    setError(null);
    try {
      const res = await apiRequest<{ gatewayUrl: string }>("/api/v1/payments/sslcommerz/initiate", {
        method: "POST",
        body: JSON.stringify({ parcelId: parcel._id }),
      });
      window.location.assign(res.gatewayUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not initiate SSLCommerz payment");
      setPaying(false);
    }
  };

  const branchName = (id: string) => branches.find((b) => b._id === id)?.name ?? id;

  if (isPending) {
    return <div className="min-h-screen bg-background px-6 py-16 text-sm text-muted-foreground">Loading...</div>;
  }
  if (!session) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="mx-auto max-w-lg px-4 py-16">
          <Card>
            <CardHeader>
              <CardTitle>Login required</CardTitle>
              <CardDescription>Log in to view your parcel details.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild><Link href="/login">Log in</Link></Button>
            </CardContent>
          </Card>
        </main>
        <Footer />
      </div>
    );
  }
  if (role !== "CUSTOMER") {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="mx-auto max-w-lg px-4 py-16">
          <Card>
            <CardHeader>
              <CardTitle>Customer account required</CardTitle>
              <CardDescription>Only customers can view this parcel detail page.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline"><Link href="/">Go home</Link></Button>
            </CardContent>
          </Card>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <Button variant="outline" size="sm" asChild>
            <Link href="/my-parcels">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to My Parcels
            </Link>
          </Button>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            Refresh status
          </Button>
        </div>

        {error ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive" role="alert">
            {error}
          </div>
        ) : null}

        {!loaded ? (
          <p className="text-sm text-muted-foreground">Loading parcel details...</p>
        ) : !parcel ? (
          <Card>
            <CardHeader>
              <CardTitle>Parcel not found</CardTitle>
              <CardDescription>The requested parcel could not be found.</CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-primary">Parcel Details</p>
                  <CardTitle className="mt-1 text-2xl">{parcel.trackingId}</CardTitle>
                  <CardDescription>
                    {parcel.category} • {parcel.weightKg} kg • {branchName(parcel.originBranchId)} → {branchName(parcel.destinationBranchId)}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-muted px-3 py-1 font-medium">{parcel.parcelStatus}</span>
                  <span className="rounded-full bg-primary/10 px-3 py-1 font-medium text-primary">{parcel.paymentStatus}</span>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border border-border p-3">
                    <p className="font-medium text-foreground">Sender</p>
                    <p className="text-muted-foreground">{parcel.sender.name} • {parcel.sender.phone}</p>
                    <p className="text-muted-foreground">{parcel.sender.address}, {parcel.sender.area}, {parcel.sender.district}</p>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <p className="font-medium text-foreground">Receiver</p>
                    <p className="text-muted-foreground">{parcel.receiver.name} • {parcel.receiver.phone}</p>
                    <p className="text-muted-foreground">{parcel.receiver.address}, {parcel.receiver.area}, {parcel.receiver.district}</p>
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-muted/20 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium text-foreground">
                      Payment Mode: {parcel.paymentMode} • Total Payable: ৳{parcel.totalPayable}
                    </p>
                    {parcel.paymentMode === "PREPAID" && parcel.paymentStatus === "PAID" && parcel.paidAt ? (
                      <p className="text-xs text-emerald-600 mt-1">
                        Paid on {new Date(parcel.paidAt).toLocaleString()}
                      </p>
                    ) : null}
                    {parcel.paymentMode === "PREPAID" &&
                    parcel.parcelStatus === "BOOKED" &&
                    (parcel.paymentStatus === "UNPAID" || parcel.paymentStatus === "PENDING") &&
                    parcel.paymentDeadlineAt ? (
                      <p className="text-xs text-muted-foreground mt-1">
                        Payment deadline: {new Date(parcel.paymentDeadlineAt).toLocaleString()}
                      </p>
                    ) : null}
                    {parcel.paymentStatus === "EXPIRED" ? (
                      <p className="text-xs text-destructive mt-1">
                        The 24-hour prepaid payment window has expired.
                      </p>
                    ) : null}
                    {parcel.paymentMode === "COD" ? (
                      <p className="text-xs text-muted-foreground mt-1">
                        Cash on Delivery parcels are collected at delivery and do not use online payment.
                      </p>
                    ) : null}
                  </div>

                  {isPayablePrepaid(parcel) ? (
                    <Button onClick={() => void payNow()} disabled={paying}>
                      <CreditCard className="h-4 w-4" aria-hidden="true" />
                      {paying ? "Redirecting to SSLCommerz..." : `Pay Now (৳${parcel.totalPayable})`}
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Payment attempts</CardTitle>
                <CardDescription>Gateway payment history for this parcel</CardDescription>
              </CardHeader>
              <CardContent>
                {payments.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No online payment attempts recorded yet.</p>
                ) : (
                  <div className="divide-y divide-border text-sm">
                    {payments.map((pay) => (
                      <div key={pay.transactionId} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="font-medium text-foreground">{pay.transactionId}</p>
                          <p className="text-xs text-muted-foreground">
                            {pay.gatewayName} • ৳{pay.amount} {pay.currency} • {pay.createdAt ? new Date(pay.createdAt).toLocaleString() : ""}
                          </p>
                        </div>
                        <span className="w-fit rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">
                          {pay.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}

export default function CustomerParcelDetailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background px-6 py-16 text-sm text-muted-foreground">Loading...</div>}>
      <CustomerParcelDetailContent />
    </Suspense>
  );
}

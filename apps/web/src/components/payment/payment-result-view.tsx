"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, CheckCircle2, XCircle } from "lucide-react";

import { Navbar } from "@/components/landing/navbar";
import { Footer } from "@/components/landing/footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiRequest } from "@/lib/api";
import type { PaymentLookupResponse } from "@/lib/types";

interface PaymentResultViewProps {
  mode: "success" | "fail" | "cancel";
}

export function PaymentResultView({ mode }: PaymentResultViewProps) {
  const searchParams = useSearchParams();
  const tranId = searchParams.get("tran_id")?.trim() || "";

  const [data, setData] = useState<PaymentLookupResponse | null>(null);
  const [loading, setLoading] = useState(!!tranId);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tranId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiRequest<PaymentLookupResponse>(
          `/api/v1/payments/by-transaction/${encodeURIComponent(tranId)}`
        );
        if (!cancelled) setData(res);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Could not verify payment status");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tranId]);

  const isVerifiedPaid = data?.payment.status === "PAID" && data?.parcel?.paymentStatus === "PAID";

  const title =
    loading
      ? "Verifying payment status..."
      : isVerifiedPaid
        ? "Payment Verified"
        : mode === "cancel"
          ? "Payment Cancelled"
          : "Payment Not Completed";

  const description =
    loading
      ? "Checking server-side verification with ParcelPro."
      : isVerifiedPaid
        ? "Your prepaid payment has been verified and your parcel is ready for origin branch drop-off."
        : mode === "cancel"
          ? "You cancelled the payment session. Your parcel remains unpaid and can be paid before the 24-hour deadline."
          : "The payment could not be verified or failed at the gateway. Your parcel has not been marked as paid.";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-xl px-4 py-16 sm:px-6">
        <Card>
          <CardHeader className="flex flex-row items-start gap-3">
            {isVerifiedPaid ? (
              <CheckCircle2 className="mt-1 h-6 w-6 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : mode === "cancel" ? (
              <AlertCircle className="mt-1 h-6 w-6 shrink-0 text-amber-600" aria-hidden="true" />
            ) : (
              <XCircle className="mt-1 h-6 w-6 shrink-0 text-destructive" aria-hidden="true" />
            )}
            <div>
              <CardTitle>{title}</CardTitle>
              <CardDescription className="mt-1">{description}</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {error ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-destructive" role="alert">
                {error}
              </div>
            ) : null}

            {data ? (
              <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-1.5">
                <p><span className="font-medium">Transaction ID:</span> {data.payment.transactionId}</p>
                <p><span className="font-medium">Payment Status:</span> {data.payment.status}</p>
                <p><span className="font-medium">Amount:</span> ৳{data.payment.amount} {data.payment.currency}</p>
                {data.parcel ? (
                  <>
                    <p><span className="font-medium">Tracking ID:</span> {data.parcel.trackingId}</p>
                    <p><span className="font-medium">Parcel Payment Status:</span> {data.parcel.paymentStatus}</p>
                  </>
                ) : null}
              </div>
            ) : !loading && tranId ? (
              <p className="text-muted-foreground">Transaction reference: {tranId}</p>
            ) : null}

            <div className="flex flex-wrap gap-3">
              {data?.parcel ? (
                <Button asChild>
                  <Link href={`/my-parcels/${data.payment.parcelId}`}>View parcel</Link>
                </Button>
              ) : null}
              <Button variant={data?.parcel ? "outline" : "default"} asChild>
                <Link href="/my-parcels">Go to My Parcels</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
      <Footer />
    </div>
  );
}

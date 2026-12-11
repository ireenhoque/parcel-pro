import { Suspense } from "react";
import { PaymentResultView } from "@/components/payment/payment-result-view";

export default function PaymentFailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background px-6 py-16 text-sm text-muted-foreground">Loading...</div>}>
      <PaymentResultView mode="fail" />
    </Suspense>
  );
}

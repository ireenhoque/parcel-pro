"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Navbar } from "@/components/landing/navbar";
import { Footer } from "@/components/landing/footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api";

type PublicTracking = {
  trackingId: string;
  parcelStatus: string;
  category: string;
  paymentMode: string;
  bookedAt?: string;
  deliveredAt?: string | null;
  originBranch: { name: string; district: string; area: string } | null;
  destinationBranch: { name: string; district: string; area: string } | null;
  currentBranch: { name: string; district: string; area: string } | null;
  timeline: { status: string; note?: string; location: string; timestamp?: string }[];
};

function TrackParcelContent() {
  const searchParams = useSearchParams();
  const queryTrackingId = (searchParams.get("trackingId") ?? "").trim();

  const [trackingId, setTrackingId] = useState(queryTrackingId);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PublicTracking | null>(null);
  const lastAutoQueryRef = useRef<string | null>(null);

  const performLookup = useCallback(async (id: string, signal?: { cancelled: boolean }) => {
    try {
      const result = await apiRequest<PublicTracking>(
        `/api/v1/parcels/track/${encodeURIComponent(id)}`
      );
      if (signal?.cancelled) return;
      setData(result);
      setError(null);
    } catch (err) {
      if (signal?.cancelled) return;
      setData(null);
      setError(err instanceof Error ? err.message : "Could not find tracking information.");
    } finally {
      if (!signal?.cancelled) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!queryTrackingId) {
      lastAutoQueryRef.current = null;
      return;
    }
    if (queryTrackingId === lastAutoQueryRef.current) {
      return;
    }
    const signal = { cancelled: false };

    Promise.resolve().then(() => {
      if (signal.cancelled) return;
      lastAutoQueryRef.current = queryTrackingId;
      setTrackingId(queryTrackingId);
      setLoading(true);
      setError(null);
      setData(null);
      void performLookup(queryTrackingId, signal);
    });

    return () => {
      signal.cancelled = true;
    };
  }, [queryTrackingId, performLookup]);

  const onTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = trackingId.trim();
    if (!id) {
      setError("Please enter a tracking ID.");
      setData(null);
      return;
    }
    setLoading(true);
    setError(null);
    setData(null);
    await performLookup(id);
  };

  return (
    <main className="mx-auto max-w-4xl flex-1 px-4 py-10 sm:px-6">
      <div className="max-w-2xl">
        <p className="text-sm font-semibold uppercase tracking-wide text-primary">
          Public Tracking
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Track your parcel</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Enter your tracking ID to see the current status and public timeline. No login required.
        </p>
      </div>

      <Card className="mt-8">
        <CardContent className="pt-6">
          <form onSubmit={onTrack} className="flex flex-col gap-3 sm:flex-row">
            <Input
              value={trackingId}
              onChange={(e) => setTrackingId(e.target.value)}
              placeholder="e.g. PP-20260428-ABC123"
              aria-label="Tracking ID"
            />
            <Button type="submit" disabled={loading}>
              {loading ? "Tracking..." : "Track parcel"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {loading && !data ? (
        <div
          className="mt-6 rounded-lg border border-border bg-muted/30 p-4 text-sm text-muted-foreground"
          role="status"
          aria-live="polite"
        >
          Looking up parcel tracking details...
        </div>
      ) : null}

      {error ? (
        <div
          className="mt-6 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
          role="alert"
        >
          {error}
        </div>
      ) : null}

      {data ? (
        <div className="mt-6 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">{data.trackingId}</CardTitle>
              <CardDescription>
                Current status:{" "}
                <span className="font-medium text-foreground">{data.parcelStatus}</span>
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
              <p>
                <span className="text-muted-foreground">Category:</span>{" "}
                <span className="font-medium">{data.category}</span>
              </p>
              <p>
                <span className="text-muted-foreground">Payment mode:</span>{" "}
                <span className="font-medium">{data.paymentMode}</span>
              </p>
              <p>
                <span className="text-muted-foreground">Origin:</span>{" "}
                <span className="font-medium">
                  {data.originBranch
                    ? `${data.originBranch.name} (${data.originBranch.area}, ${data.originBranch.district})`
                    : "—"}
                </span>
              </p>
              <p>
                <span className="text-muted-foreground">Destination:</span>{" "}
                <span className="font-medium">
                  {data.destinationBranch
                    ? `${data.destinationBranch.name} (${data.destinationBranch.area}, ${data.destinationBranch.district})`
                    : "—"}
                </span>
              </p>
              <p>
                <span className="text-muted-foreground">Current branch:</span>{" "}
                <span className="font-medium">
                  {data.currentBranch
                    ? `${data.currentBranch.name} (${data.currentBranch.area}, ${data.currentBranch.district})`
                    : "—"}
                </span>
              </p>
              <p>
                <span className="text-muted-foreground">Booked at:</span>{" "}
                <span className="font-medium">
                  {data.bookedAt ? new Date(data.bookedAt).toLocaleString() : "—"}
                </span>
              </p>
              {data.deliveredAt ? (
                <p>
                  <span className="text-muted-foreground">Delivered at:</span>{" "}
                  <span className="font-medium">
                    {new Date(data.deliveredAt).toLocaleString()}
                  </span>
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Tracking timeline</CardTitle>
              <CardDescription>Public tracking events in order.</CardDescription>
            </CardHeader>
            <CardContent>
              {data.timeline.length === 0 ? (
                <p className="text-sm text-muted-foreground">No public tracking events yet.</p>
              ) : (
                <ol className="space-y-4">
                  {data.timeline.map((ev, i) => (
                    <li
                      key={`${ev.status}-${ev.timestamp ?? i}`}
                      className="relative border-l border-border pl-4"
                    >
                      <div className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                      <p className="font-medium text-foreground">{ev.status}</p>
                      {ev.note ? <p className="text-sm text-muted-foreground">{ev.note}</p> : null}
                      <p className="text-xs text-muted-foreground">
                        {ev.location}
                        {ev.timestamp ? ` • ${new Date(ev.timestamp).toLocaleString()}` : ""}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </main>
  );
}

export default function TrackPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />
      <Suspense
        fallback={
          <main className="mx-auto max-w-4xl flex-1 px-4 py-10 sm:px-6 text-sm text-muted-foreground">
            Loading tracking page...
          </main>
        }
      >
        <TrackParcelContent />
      </Suspense>
      <Footer />
    </div>
  );
}

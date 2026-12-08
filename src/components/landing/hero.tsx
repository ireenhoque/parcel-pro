"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, MapPin, PackageCheck, Search, Truck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function Hero() {
  const [trackingId, setTrackingId] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleTrack = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = trackingId.trim();

    if (!value) {
      setError("Please enter a tracking ID.");
      setMessage(null);
      return;
    }

    // Tracking lookup is not implemented yet. We keep the input functional
    // and avoid showing fake tracking results.
    setError(null);
    setMessage(
      `Tracking for "${value}" is not available yet. Online tracking integration is pending.`
    );
  };

  return (
    <section id="track" className="relative overflow-hidden border-b border-border bg-background">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_top_right,_rgba(15,118,110,0.12),_transparent_45%),radial-gradient(circle_at_bottom_left,_rgba(15,118,110,0.08),_transparent_35%)]" />
      <div className="mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:items-center lg:py-24">
        <div>
          <p className="inline-flex items-center rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-sm font-medium text-primary">
            Courier service for Bangladesh
          </p>
          <h1 className="mt-5 text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
            Fast, reliable courier delivery across Bangladesh
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
            ParcelPro helps customers book parcels, choose origin and destination
            branches, and follow deliveries with a simple tracking experience built for
            Bangla Express Courier Ltd.
          </p>

          <form onSubmit={handleTrack} className="mt-8 max-w-xl" aria-label="Track a parcel">
            <label htmlFor="tracking-id" className="text-sm font-medium text-foreground">
              Track your parcel
            </label>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="tracking-id"
                  name="trackingId"
                  value={trackingId}
                  onChange={(event) => setTrackingId(event.target.value)}
                  placeholder="Enter tracking ID"
                  className="pl-9"
                  autoComplete="off"
                />
              </div>
              <Button type="submit" className="sm:min-w-36">
                Track Parcel
              </Button>
            </div>
            {error ? (
              <p className="mt-2 text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}
            {message ? (
              <p
                className="mt-2 rounded-md border border-border bg-muted/60 px-3 py-2 text-sm text-muted-foreground"
                role="status"
              >
                {message}
              </p>
            ) : null}
          </form>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Button asChild size="lg">
              <Link href="/register">
                Get Started
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <p className="text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
                Log in
              </Link>
            </p>
          </div>
        </div>

        <div className="relative">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
            <div className="flex items-center justify-between border-b border-border pb-5">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Delivery overview</p>
                <p className="mt-1 text-lg font-semibold text-foreground">Parcel on the move</p>
              </div>
              <div className="rounded-full bg-primary/10 p-3 text-primary">
                <Truck className="h-6 w-6" aria-hidden="true" />
              </div>
            </div>

            <div className="mt-6 space-y-5">
              <div className="flex gap-4">
                <div className="mt-0.5 rounded-lg bg-muted p-2 text-primary">
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-medium text-foreground">Branch-to-branch routing</p>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    Choose an origin and destination branch when booking your parcel.
                  </p>
                </div>
              </div>
              <div className="flex gap-4">
                <div className="mt-0.5 rounded-lg bg-muted p-2 text-primary">
                  <PackageCheck className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-medium text-foreground">Clear handoff process</p>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    Parcels move through branch handoffs with status updates along the way.
                  </p>
                </div>
              </div>
              <div className="flex gap-4">
                <div className="mt-0.5 rounded-lg bg-muted p-2 text-primary">
                  <Search className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-medium text-foreground">Track by ID</p>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    Use your tracking ID to follow progress once tracking is connected.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-8 rounded-xl bg-muted/70 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Booking to delivery</span>
                <span className="font-medium text-foreground">Simple steps</span>
              </div>
              <div className="mt-3 h-2 rounded-full bg-border">
                <div className="h-2 w-2/3 rounded-full bg-primary" aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

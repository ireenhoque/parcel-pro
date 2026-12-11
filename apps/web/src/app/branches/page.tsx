"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Building2, MapPin, Phone } from "lucide-react";

import { Footer } from "@/components/landing/footer";
import { Navbar } from "@/components/landing/navbar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiRequest } from "@/lib/api";
import type { Branch } from "@/lib/types";

export default function BranchesPage() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<Branch[]>("/api/v1/branches")
      .then(setBranches)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed to load branches"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-wide text-primary">Branch Directory</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Find a ParcelPro branch</h1>
          <p className="mt-4 text-base leading-7 text-muted-foreground">
            View active ParcelPro branches. Choose an origin and destination branch when booking a parcel.
          </p>
        </div>

        {loading ? (
          <p className="mt-10 text-sm text-muted-foreground">Loading branches...</p>
        ) : error ? (
          <div className="mt-10 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive" role="alert">
            {error}
          </div>
        ) : branches.length === 0 ? (
          <div className="mt-10 rounded-xl border border-dashed border-border bg-card p-8 text-center">
            <Building2 className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-semibold">No active branches available</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Branch information will appear here when active branches are available.
            </p>
          </div>
        ) : (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {branches.map((branch) => (
              <Card key={branch._id} className="h-full">
                <CardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <CardTitle className="text-lg">{branch.name}</CardTitle>
                      <CardDescription className="mt-1">{branch.branchCode}</CardDescription>
                    </div>
                    <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                      Active
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-muted-foreground">
                  <p className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>
                      {branch.address}, {branch.area}, {branch.district}
                    </span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Phone className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>{branch.phone}</span>
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <p className="mt-10 text-sm text-muted-foreground">
          Need to send a parcel? <Link href="/register" className="font-medium text-primary underline-offset-4 hover:underline">Create an account</Link>.
        </p>
      </main>
      <Footer />
    </div>
  );
}

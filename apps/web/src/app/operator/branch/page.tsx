"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Building2, MapPin, Phone } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiRequest } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import type { Branch } from "@/lib/types";

export default function OperatorBranchPage() {
  const { data: session, isPending } = authClient.useSession();
  const role = (session?.user as { role?: string } | undefined)?.role;
  const [branch, setBranch] = useState<Branch | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isPending || role !== "OPERATOR" || loaded) return;
    apiRequest<Branch>("/api/v1/branches/my-assigned")
      .then((data) => { setBranch(data); setLoaded(true); })
      .catch((err: unknown) => { setError(err instanceof Error ? err.message : "Failed to load assigned branch"); setLoaded(true); });
  }, [isPending, role, loaded]);

  const loading = !isPending && role === "OPERATOR" && !loaded;

  if (isPending) {
    return <div className="min-h-screen bg-background px-6 py-16 text-sm text-muted-foreground">Loading...</div>;
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-background px-6 py-16">
        <div className="mx-auto max-w-lg rounded-xl border border-border bg-card p-6">
          <h1 className="text-xl font-semibold">Operator access required</h1>
          <p className="mt-2 text-sm text-muted-foreground">Please log in as an operator to view your assigned branch.</p>
          <Button asChild className="mt-4"><Link href="/login">Log in</Link></Button>
        </div>
      </div>
    );
  }

  if (role !== "OPERATOR") {
    return (
      <div className="min-h-screen bg-background px-6 py-16">
        <div className="mx-auto max-w-lg rounded-xl border border-border bg-card p-6">
          <h1 className="text-xl font-semibold">Access denied</h1>
          <p className="mt-2 text-sm text-muted-foreground">This page is only for operators.</p>
          <Button asChild variant="outline" className="mt-4"><Link href="/">Go home</Link></Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <p className="text-sm font-semibold uppercase tracking-wide text-primary">Operator</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">My assigned branch</h1>
        <p className="mt-2 text-sm text-muted-foreground">You can view only the branch assigned to your operator account. Branch changes are managed by an admin.</p>

        {loading ? (
          <p className="mt-8 text-sm text-muted-foreground">Loading branch...</p>
        ) : error ? (
          <div className="mt-8 rounded-xl border border-dashed border-border bg-card p-8 text-center">
            <Building2 className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-semibold">No assigned branch found</h2>
            <p className="mt-2 text-sm text-muted-foreground">{error}</p>
          </div>
        ) : branch ? (
          <Card className="mt-8">
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-xl">{branch.name}</CardTitle>
                  <CardDescription className="mt-1">{branch.branchCode}</CardDescription>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${branch.isActive ? "bg-emerald-100 text-emerald-800" : "bg-zinc-100 text-zinc-700"}`}>
                  {branch.isActive ? "Active" : "Inactive"}
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /><span>{branch.address}, {branch.area}, {branch.district}</span></p>
              <p className="flex items-center gap-2"><Phone className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" /><span>{branch.phone}</span></p>
            </CardContent>
          </Card>
        ) : null}

        <div className="mt-8">
          <Button asChild variant="outline"><Link href="/">Back to home</Link></Button>
        </div>
      </div>
    </div>
  );
}

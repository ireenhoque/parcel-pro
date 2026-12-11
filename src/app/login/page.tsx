"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Eye, EyeOff, Info } from "lucide-react";

import { AccountTypeSelector } from "@/components/auth/account-type-selector";
import { Footer } from "@/components/landing/footer";
import { Navbar } from "@/components/landing/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import {
  getDashboardPath,
  getRoleLabel,
  isUserRole,
  parseRoleParam,
  type UserRole,
} from "@/lib/role-routing";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [selectedRole, setSelectedRole] = useState<UserRole>(() =>
    parseRoleParam(searchParams.get("role"))
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { data: session, isPending } = authClient.useSession();
  const sessionRole = (session?.user as { role?: unknown } | undefined)?.role;

  useEffect(() => {
    if (isPending || submitting) return;
    if (session && isUserRole(sessionRole)) {
      router.replace(getDashboardPath(sessionRole));
    }
  }, [isPending, submitting, session, sessionRole, router]);

  const handleRoleChange = (role: UserRole) => {
    setSelectedRole(role);
    setError(null);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    const { error: signInError } = await authClient.signIn.email({
      email: email.trim(),
      password,
    });

    if (signInError) {
      setSubmitting(false);
      setError(signInError.message ?? "Login failed");
      return;
    }

    const { data: verifiedSession, error: sessionError } = await authClient.getSession();
    const actualRole = (verifiedSession?.user as { role?: unknown } | undefined)?.role;

    if (sessionError || !isUserRole(actualRole)) {
      await authClient.signOut();
      setSubmitting(false);
      setError("Could not verify your account role. Please try signing in again.");
      return;
    }

    if (actualRole !== selectedRole) {
      await authClient.signOut();
      setSubmitting(false);
      setError(
        `This account is registered as ${getRoleLabel(actualRole)}, not ${getRoleLabel(selectedRole)}. Please select ${getRoleLabel(actualRole)} to sign in.`
      );
      return;
    }

    setSubmitting(false);
    router.replace(getDashboardPath(actualRole));
    router.refresh();
  };

  return (
    <Card className="w-full max-w-md shadow-sm">
      <CardHeader>
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">
          ParcelPro Portal
        </p>
        <CardTitle className="text-2xl">Sign in to your account</CardTitle>
        <CardDescription>
          Select your account type below, then enter your email and password.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        <AccountTypeSelector
          value={selectedRole}
          onChange={handleRoleChange}
          disabled={submitting}
        />

        {selectedRole !== "CUSTOMER" ? (
          <div className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/50 px-3 py-2.5 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              {selectedRole === "OPERATOR"
                ? "Operator accounts are created by an administrator. Public registration is not available."
                : "Admin sign-in is restricted to provisioned administrator accounts."}
            </span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-sm font-medium text-foreground">
            Email
            <Input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              autoComplete="email"
              placeholder="you@example.com"
              className="mt-1.5"
            />
          </label>

          <label className="block text-sm font-medium text-foreground">
            Password
            <div className="relative mt-1.5">
              <Input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                autoComplete="current-password"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </label>

          {error ? (
            <p
              className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              role="alert"
            >
              {error}
            </p>
          ) : null}

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? "Signing in..." : `Sign in as ${getRoleLabel(selectedRole)}`}
          </Button>
        </form>

        <div className="flex items-center justify-between border-t border-border pt-4 text-sm text-muted-foreground">
          {selectedRole === "CUSTOMER" ? (
            <Link
              href="/register"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Create customer account
            </Link>
          ) : (
            <span className="text-xs">Staff sign-in only</span>
          )}
          <Link href="/forgot-password" className="underline-offset-4 hover:underline">
            Forgot password?
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />
      <main className="flex flex-1 items-center justify-center bg-muted/20 px-4 py-12 sm:px-6">
        <Suspense
          fallback={
            <div className="text-sm text-muted-foreground">Loading sign-in portal...</div>
          }
        >
          <LoginForm />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}

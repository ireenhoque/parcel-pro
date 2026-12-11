"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";

import { AccountTypeSelector } from "@/components/auth/account-type-selector";
import { Footer } from "@/components/landing/footer";
import { Navbar } from "@/components/landing/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import {
  getDashboardPath,
  isUserRole,
  parseRoleParam,
  type UserRole,
} from "@/lib/role-routing";

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [selectedRole, setSelectedRole] = useState<UserRole>(() =>
    parseRoleParam(searchParams.get("role"))
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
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

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (selectedRole !== "CUSTOMER") {
      setError("Public registration is available for Customer accounts only.");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    const { error: signUpError } = await authClient.signUp.email({
      name: name.trim(),
      email: email.trim(),
      password,
    });

    if (signUpError) {
      setSubmitting(false);
      setError(signUpError.message ?? "Registration failed");
      return;
    }

    const { data: verifiedSession } = await authClient.getSession();
    const actualRole = (verifiedSession?.user as { role?: unknown } | undefined)?.role;

    setSubmitting(false);
    router.replace(getDashboardPath(isUserRole(actualRole) ? actualRole : "CUSTOMER"));
    router.refresh();
  };

  return (
    <Card className="w-full max-w-md shadow-sm">
      <CardHeader>
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">
          ParcelPro Portal
        </p>
        <CardTitle className="text-2xl">Create an account</CardTitle>
        <CardDescription>
          Select your account type. Public registration is open for customers only.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        <AccountTypeSelector
          value={selectedRole}
          onChange={(role) => {
            setSelectedRole(role);
            setError(null);
          }}
          disabled={submitting}
        />

        {selectedRole !== "CUSTOMER" ? (
          <div className="space-y-4 rounded-xl border border-border bg-muted/40 p-5 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
              <LockKeyhole className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-foreground">
                {selectedRole === "OPERATOR"
                  ? "Operator registration is disabled"
                  : "Admin registration is disabled"}
              </h2>
              <p className="text-sm text-muted-foreground">
                {selectedRole === "OPERATOR"
                  ? "Operator accounts are created by an authenticated Administrator and assigned to a branch."
                  : "Administrator accounts cannot be created through public registration."}
              </p>
            </div>
            <Button asChild className="w-full">
              <Link href={`/login?role=${selectedRole.toLowerCase()}`}>
                Go to {selectedRole === "OPERATOR" ? "Operator" : "Admin"} Sign In
              </Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block text-sm font-medium text-foreground">
              Full name
              <Input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                autoComplete="name"
                placeholder="Your full name"
                className="mt-1.5"
              />
            </label>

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
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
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

            <label className="block text-sm font-medium text-foreground">
              Confirm password
              <Input
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
                className="mt-1.5"
              />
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
              {submitting ? "Creating account..." : "Create customer account"}
            </Button>
          </form>
        )}

        <p className="border-t border-border pt-4 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link
            href={`/login?role=${selectedRole.toLowerCase()}`}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export default function RegisterPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />
      <main className="flex flex-1 items-center justify-center bg-muted/20 px-4 py-12 sm:px-6">
        <Suspense
          fallback={
            <div className="text-sm text-muted-foreground">Loading registration portal...</div>
          }
        >
          <RegisterForm />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}

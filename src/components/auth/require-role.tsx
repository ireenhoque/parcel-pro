"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { getDashboardPath, isUserRole, type UserRole } from "@/lib/role-routing";

interface RequireRoleProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

/**
 * Client-side route guard for role-scoped pages.
 * Backend `requireAuth` and `requireRole` middlewares remain authoritative.
 */
export function RequireRole({ allowedRoles, children }: RequireRoleProps) {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const user = session?.user as { role?: unknown; status?: unknown } | undefined;
  const actualRole = isUserRole(user?.role) ? user.role : null;
  const isSuspended = user?.status === "SUSPENDED";

  useEffect(() => {
    if (isPending) return;

    if (!session || isSuspended) {
      router.replace("/login");
      return;
    }

    if (!actualRole || !allowedRoles.includes(actualRole)) {
      router.replace(getDashboardPath(actualRole));
    }
  }, [isPending, session, isSuspended, actualRole, allowedRoles, router]);

  if (isPending) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-6 py-16 text-sm text-muted-foreground">
        Checking session...
      </div>
    );
  }

  if (!session || isSuspended || !actualRole || !allowedRoles.includes(actualRole)) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-6 py-16 text-sm text-muted-foreground">
        Redirecting...
      </div>
    );
  }

  return <>{children}</>;
}

"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  BadgeDollarSign,
  Building2,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PackagePlus,
  ScrollText,
  Search,
  TriangleAlert,
  UserRound,
  Users,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { getRoleLabel, type UserRole } from "@/lib/role-routing";
import { cn } from "@/lib/utils";

export type DashboardIconName =
  | "dashboard"
  | "book"
  | "parcels"
  | "payments"
  | "track"
  | "branch"
  | "users"
  | "pricing"
  | "audit"
  | "profile"
  | "alert";

export interface DashboardNavItem {
  label: string;
  href: string;
  icon: DashboardIconName;
}

const ICONS: Record<DashboardIconName, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  book: PackagePlus,
  parcels: ClipboardList,
  payments: CreditCard,
  track: Search,
  branch: Building2,
  users: Users,
  pricing: BadgeDollarSign,
  audit: ScrollText,
  profile: UserRound,
  alert: TriangleAlert,
};

export const CUSTOMER_NAV_ITEMS: DashboardNavItem[] = [
  { label: "Dashboard", href: "/customer", icon: "dashboard" },
  { label: "Book Parcel", href: "/book-parcel", icon: "book" },
  { label: "My Parcels", href: "/my-parcels", icon: "parcels" },
  { label: "Payments", href: "/customer/payments", icon: "payments" },
  { label: "Track Parcel", href: "/track", icon: "track" },
  { label: "Profile", href: "/customer/profile", icon: "profile" },
];

export const OPERATOR_NAV_ITEMS: DashboardNavItem[] = [
  { label: "Dashboard", href: "/operator/dashboard", icon: "dashboard" },
  { label: "Parcels", href: "/operator/parcels", icon: "parcels" },
  { label: "Assigned Branch", href: "/operator/branch", icon: "branch" },
];

export const ADMIN_NAV_ITEMS: DashboardNavItem[] = [
  { label: "Dashboard", href: "/admin", icon: "dashboard" },
  { label: "Users", href: "/admin/users", icon: "users" },
  { label: "Branches", href: "/admin/branches", icon: "branch" },
  { label: "Pricing", href: "/admin/pricing", icon: "pricing" },
  { label: "Parcels", href: "/admin/parcels", icon: "parcels" },
  { label: "Payments", href: "/admin/payments", icon: "payments" },
  { label: "Failed Deliveries", href: "/admin/failed-parcels", icon: "alert" },
  { label: "Audit Logs", href: "/admin/audit-logs", icon: "audit" },
];

interface DashboardShellProps {
  role: UserRole;
  navItems: DashboardNavItem[];
  children: React.ReactNode;
}

export function DashboardShell({ role, navItems, children }: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { data: session } = authClient.useSession();

  const userName = session?.user?.name ?? "User";
  const userEmail = session?.user?.email ?? "";

  const handleLogout = async () => {
    setSigningOut(true);
    await authClient.signOut();
    setMobileOpen(false);
    router.replace("/login");
    router.refresh();
  };

  const activeHref = navItems
    .filter(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
    )
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const renderLinks = (onNavigate?: () => void) =>
    navItems.map((item) => {
      const Icon = ICONS[item.icon];
      const active = item.href === activeHref;
      return (
        <Link
          key={item.href}
          href={item.href}
          onClick={onNavigate}
          className={cn(
            "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
            active
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{item.label}</span>
        </Link>
      );
    });

  return (
    <div className="flex min-h-screen flex-col bg-muted/20 text-foreground md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-card md:flex">
        <div className="flex h-16 items-center justify-between border-b border-border px-5">
          <Link href="/" className="flex items-center gap-2 font-semibold text-foreground">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Package className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-base tracking-tight">ParcelPro</span>
          </Link>
          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-primary">
            {getRoleLabel(role)}
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label={`${getRoleLabel(role)} navigation`}>
          {renderLinks()}
        </nav>

        <div className="border-t border-border p-4">
          <div className="mb-3">
            <p className="truncate text-sm font-medium text-foreground">{userName}</p>
            {userEmail ? (
              <p className="truncate text-xs text-muted-foreground">{userEmail}</p>
            ) : null}
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start gap-2"
            onClick={() => void handleLogout()}
            disabled={signingOut}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            {signingOut ? "Signing out..." : "Logout"}
          </Button>
        </div>
      </aside>

      {/* Mobile Topbar */}
      <header className="sticky top-0 z-40 border-b border-border bg-card md:hidden">
        <div className="flex h-14 items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold text-foreground">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Package className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-base tracking-tight">ParcelPro</span>
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-primary">
              {getRoleLabel(role)}
            </span>
          </Link>

          <Button
            variant="ghost"
            size="icon"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>

        {mobileOpen ? (
          <div className="border-t border-border bg-card px-4 py-3">
            <nav className="space-y-1" aria-label={`${getRoleLabel(role)} mobile navigation`}>
              {renderLinks(() => setMobileOpen(false))}
            </nav>
            <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
              <div className="min-w-0 pr-3">
                <p className="truncate text-sm font-medium text-foreground">{userName}</p>
                {userEmail ? (
                  <p className="truncate text-xs text-muted-foreground">{userEmail}</p>
                ) : null}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleLogout()}
                disabled={signingOut}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                {signingOut ? "Signing out..." : "Logout"}
              </Button>
            </div>
          </div>
        ) : null}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</div>
      </main>
    </div>
  );
}

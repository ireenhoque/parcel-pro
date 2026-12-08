"use client";

import Link from "next/link";
import { Package } from "lucide-react";
import { useEffect, useState } from "react";

const quickLinks = [
  { label: "Home", href: "#home" },
  { label: "Track Parcel", href: "#track" },
  { label: "Branches", href: "#branches" },
  { label: "About Us", href: "#about" },
];

const usefulLinks = [
  { label: "Login", href: "/login" },
  { label: "Register", href: "/register" },
  { label: "Track Parcel", href: "#track" },
  { label: "Branches", href: "#branches" },
];

export function Footer() {
  const [year, setYear] = useState<number | null>(null);

  useEffect(() => {
    setYear(new Date().getFullYear());
  }, []);

  return (
    <footer className="border-t border-border bg-muted/30">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <Link href="/" className="inline-flex items-center gap-2 font-semibold text-foreground">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Package className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-lg tracking-tight">ParcelPro</span>
          </Link>
          <p className="mt-4 max-w-md text-sm leading-6 text-muted-foreground">
            ParcelPro is a courier management platform for Bangla Express Courier Ltd., helping
            customers and staff manage parcel bookings, branch handoffs, and delivery updates.
          </p>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-foreground">Quick Links</h3>
          <ul className="mt-4 space-y-3">
            {quickLinks.map((link) => (
              <li key={link.label}>
                <Link
                  href={link.href}
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-foreground">Useful Links</h3>
          <ul className="mt-4 space-y-3">
            {usefulLinks.map((link) => (
              <li key={`${link.label}-${link.href}`}>
                <Link
                  href={link.href}
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© {year ?? "2026"} ParcelPro. All rights reserved.</p>
          <p>Built for reliable courier operations.</p>
        </div>
      </div>
    </footer>
  );
}

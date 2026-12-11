"use client";

import { ShieldCheck, Truck, User } from "lucide-react";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/lib/role-routing";

type AccountTypeOption = {
  role: UserRole;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
};

const ACCOUNT_TYPES: AccountTypeOption[] = [
  {
    role: "CUSTOMER",
    label: "Customer",
    description: "Book & track parcels",
    icon: User,
  },
  {
    role: "OPERATOR",
    label: "Operator",
    description: "Branch parcel handling",
    icon: Truck,
  },
  {
    role: "ADMIN",
    label: "Admin",
    description: "System management",
    icon: ShieldCheck,
  },
];

interface AccountTypeSelectorProps {
  value: UserRole;
  onChange: (role: UserRole) => void;
  disabled?: boolean;
}

export function AccountTypeSelector({
  value,
  onChange,
  disabled = false,
}: AccountTypeSelectorProps) {
  return (
    <div role="radiogroup" aria-label="Account type" className="grid grid-cols-3 gap-2">
      {ACCOUNT_TYPES.map((option) => {
        const Icon = option.icon;
        const selected = value === option.role;

        return (
          <button
            key={option.role}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(option.role)}
            className={cn(
              "flex flex-col items-center rounded-xl border p-3 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
              selected
                ? "border-primary bg-primary/5 text-foreground shadow-xs"
                : "border-border bg-background text-muted-foreground hover:bg-muted/50 hover:text-foreground"
            )}
          >
            <span
              className={cn(
                "mb-1.5 flex h-8 w-8 items-center justify-center rounded-lg",
                selected
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground"
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-sm font-medium">{option.label}</span>
            <span className="mt-0.5 hidden text-[11px] leading-tight text-muted-foreground sm:block">
              {option.description}
            </span>
          </button>
        );
      })}
    </div>
  );
}

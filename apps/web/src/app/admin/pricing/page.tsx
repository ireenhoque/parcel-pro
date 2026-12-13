"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  BadgeDollarSign,
  CheckCircle2,
  RefreshCw,
  Save,
  TriangleAlert,
} from "lucide-react";

import { RequireRole } from "@/components/auth/require-role";
import {
  ADMIN_NAV_ITEMS,
  DashboardShell,
} from "@/components/dashboard/dashboard-shell";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api";
import type { PricingConfig } from "@/lib/types";
import { cn } from "@/lib/utils";

type PricingFormState = {
  dhakaSameCityBaseCharge: string;
  outsideDhakaBaseCharge: string;
  baseWeightKg: string;
  extraPerKgOrPartial: string;
  maxWeightKg: string;
};

type PricingField = keyof PricingFormState;

type PricingFormValues = {
  dhakaSameCityBaseCharge: number;
  outsideDhakaBaseCharge: number;
  baseWeightKg: number;
  extraPerKgOrPartial: number;
  maxWeightKg: number;
};

type FieldErrors = Partial<Record<PricingField, string>>;

const toFormState = (config: PricingConfig): PricingFormState => ({
  dhakaSameCityBaseCharge: String(config.dhakaSameCityBaseCharge),
  outsideDhakaBaseCharge: String(config.outsideDhakaBaseCharge),
  baseWeightKg: String(config.baseWeightKg),
  extraPerKgOrPartial: String(config.extraPerKgOrPartial),
  maxWeightKg: String(config.maxWeightKg),
});

const validateForm = (
  form: PricingFormState
): { errors: FieldErrors; values: PricingFormValues | null } => {
  const errors: FieldErrors = {};

  const parseField = (field: PricingField, label: string, min: number): number | null => {
    const raw = form[field].trim();
    if (!raw) {
      errors[field] = `${label} is required.`;
      return null;
    }

    const value = Number(raw);
    if (!Number.isFinite(value) || !Number.isInteger(value) || value < min) {
      errors[field] =
        min === 0
          ? `${label} must be a whole number greater than or equal to 0.`
          : `${label} must be a whole number greater than or equal to ${min}.`;
      return null;
    }

    return value;
  };

  const dhakaSameCityBaseCharge = parseField(
    "dhakaSameCityBaseCharge",
    "Dhaka same-city base charge",
    0
  );
  const outsideDhakaBaseCharge = parseField(
    "outsideDhakaBaseCharge",
    "Outside Dhaka base charge",
    0
  );
  const baseWeightKg = parseField("baseWeightKg", "Base weight", 0);
  const extraPerKgOrPartial = parseField(
    "extraPerKgOrPartial",
    "Extra per kg charge",
    0
  );
  const maxWeightKg = parseField("maxWeightKg", "Maximum weight", 1);

  if (
    dhakaSameCityBaseCharge === null ||
    outsideDhakaBaseCharge === null ||
    baseWeightKg === null ||
    extraPerKgOrPartial === null ||
    maxWeightKg === null
  ) {
    return { errors, values: null };
  }

  if (baseWeightKg > maxWeightKg) {
    errors.baseWeightKg = "Base weight must not exceed maximum weight.";
    return { errors, values: null };
  }

  return {
    errors,
    values: {
      dhakaSameCityBaseCharge,
      outsideDhakaBaseCharge,
      baseWeightKg,
      extraPerKgOrPartial,
      maxWeightKg,
    },
  };
};

interface PricingFieldInputProps {
  id: string;
  label: string;
  hint: string;
  value: string;
  min: number;
  prefix?: string;
  suffix?: string;
  error?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

function PricingFieldInput({
  id,
  label,
  hint,
  value,
  min,
  prefix,
  suffix,
  error,
  disabled,
  onChange,
}: PricingFieldInputProps) {
  return (
    <label htmlFor={id} className="block text-sm font-medium text-foreground">
      <span>{label}</span>
      <div className="relative mt-1.5">
        {prefix ? (
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
            {prefix}
          </span>
        ) : null}
        <Input
          id={id}
          type="number"
          min={min}
          step={1}
          inputMode="numeric"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : `${id}-hint`}
          className={cn(prefix ? "pl-7" : undefined, suffix ? "pr-10" : undefined)}
        />
        {suffix ? (
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
            {suffix}
          </span>
        ) : null}
      </div>
      {error ? (
        <span id={`${id}-error`} className="mt-1 block text-xs text-destructive">
          {error}
        </span>
      ) : (
        <span id={`${id}-hint`} className="mt-1 block text-xs text-muted-foreground">
          {hint}
        </span>
      )}
    </label>
  );
}

function AdminPricingContent() {
  const [config, setConfig] = useState<PricingConfig | null>(null);
  const [form, setForm] = useState<PricingFormState>({
    dhakaSameCityBaseCharge: "",
    outsideDhakaBaseCharge: "",
    baseWeightKg: "",
    extraPerKgOrPartial: "",
    maxWeightKg: "",
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadConfig = async () => {
    setLoading(true);
    setLoadError(null);
    setSaveError(null);

    try {
      const data = await apiRequest<PricingConfig>("/api/v1/admin/pricing");
      setConfig(data);
      setForm(toFormState(data));
      setFieldErrors({});
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "Failed to load pricing configuration"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const data = await apiRequest<PricingConfig>("/api/v1/admin/pricing");
        if (cancelled) return;
        setConfig(data);
        setForm(toFormState(data));
      } catch (error) {
        if (cancelled) return;
        setLoadError(
          error instanceof Error ? error.message : "Failed to load pricing configuration"
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const updateField = (field: PricingField, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setSaveError(null);
    setSuccess(null);
  };

  const resetForm = () => {
    if (!config) return;
    setForm(toFormState(config));
    setFieldErrors({});
    setSaveError(null);
    setSuccess(null);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaveError(null);
    setSuccess(null);

    const validation = validateForm(form);
    setFieldErrors(validation.errors);
    if (!validation.values) return;

    setSaving(true);
    try {
      const updated = await apiRequest<PricingConfig>("/api/v1/admin/pricing", {
        method: "PATCH",
        body: JSON.stringify(validation.values),
      });
      setConfig(updated);
      setForm(toFormState(updated));
      setFieldErrors({});
      setSuccess(
        "Pricing updated. New quotes and bookings will use these values; existing parcels keep their saved delivery charge."
      );
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Failed to update pricing configuration"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardShell role="ADMIN" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">
              Admin
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">
              Pricing management
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Configure the single active pricing rule used by new quotes and parcel bookings.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link href="/admin/dashboard">Back to dashboard</Link>
            </Button>
          </div>
        </div>

        {loadError ? (
          <div
            className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
            role="alert"
          >
            <span>{loadError}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void loadConfig()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </Button>
          </div>
        ) : null}

        {loading ? (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              Loading pricing configuration...
            </CardContent>
          </Card>
        ) : !config ? null : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            <Card>
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-xl">
                      <BadgeDollarSign className="h-5 w-5 text-primary" aria-hidden="true" />
                      {config.name}
                    </CardTitle>
                    <CardDescription className="mt-1">
                      All amounts are in BDT. Charges must be whole numbers.
                    </CardDescription>
                  </div>
                  <span className="inline-flex shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800">
                    Active
                  </span>
                </div>
              </CardHeader>
              <CardContent>
                <form className="space-y-6" onSubmit={(event) => void handleSubmit(event)} noValidate>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <PricingFieldInput
                      id="dhakaSameCityBaseCharge"
                      label="Dhaka same-city base charge"
                      hint="Applies when both branches are in Dhaka district."
                      value={form.dhakaSameCityBaseCharge}
                      min={0}
                      prefix="৳"
                      error={fieldErrors.dhakaSameCityBaseCharge}
                      disabled={saving}
                      onChange={(value) => updateField("dhakaSameCityBaseCharge", value)}
                    />
                    <PricingFieldInput
                      id="outsideDhakaBaseCharge"
                      label="Outside Dhaka base charge"
                      hint="Applies to every other origin/destination district pair."
                      value={form.outsideDhakaBaseCharge}
                      min={0}
                      prefix="৳"
                      error={fieldErrors.outsideDhakaBaseCharge}
                      disabled={saving}
                      onChange={(value) => updateField("outsideDhakaBaseCharge", value)}
                    />
                    <PricingFieldInput
                      id="baseWeightKg"
                      label="Weight included in base charge"
                      hint="Extra weight is charged from above this value."
                      value={form.baseWeightKg}
                      min={0}
                      suffix="kg"
                      error={fieldErrors.baseWeightKg}
                      disabled={saving}
                      onChange={(value) => updateField("baseWeightKg", value)}
                    />
                    <PricingFieldInput
                      id="extraPerKgOrPartial"
                      label="Charge per extra/partial kg"
                      hint="Each started kg above the included weight adds this amount."
                      value={form.extraPerKgOrPartial}
                      min={0}
                      prefix="৳"
                      error={fieldErrors.extraPerKgOrPartial}
                      disabled={saving}
                      onChange={(value) => updateField("extraPerKgOrPartial", value)}
                    />
                    <PricingFieldInput
                      id="maxWeightKg"
                      label="Maximum parcel weight"
                      hint="Bookings above this weight are rejected."
                      value={form.maxWeightKg}
                      min={1}
                      suffix="kg"
                      error={fieldErrors.maxWeightKg}
                      disabled={saving}
                      onChange={(value) => updateField("maxWeightKg", value)}
                    />
                  </div>

                  {saveError ? (
                    <div
                      className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
                      role="alert"
                    >
                      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{saveError}</span>
                    </div>
                  ) : null}

                  {success ? (
                    <div
                      className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm text-emerald-800"
                      role="status"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{success}</span>
                    </div>
                  ) : null}

                  <div className="flex flex-col gap-2 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-muted-foreground">
                      Applies only to new quotes and bookings. Existing parcel prices are preserved.
                    </p>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={resetForm}
                        disabled={saving}
                      >
                        <RefreshCw className="h-4 w-4" aria-hidden="true" />
                        Reset
                      </Button>
                      <Button type="submit" disabled={saving}>
                        <Save className="h-4 w-4" aria-hidden="true" />
                        {saving ? "Saving..." : "Save pricing"}
                      </Button>
                    </div>
                  </div>
                </form>
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Calculation rules</CardTitle>
                  <CardDescription>
                    The backend calculates and stores the delivery charge at booking.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-muted-foreground">
                  <p>
                    <span className="font-medium text-foreground">Dhaka → Dhaka:</span>{" "}
                    ৳{config.dhakaSameCityBaseCharge} base for up to {config.baseWeightKg} kg.
                  </p>
                  <p>
                    <span className="font-medium text-foreground">All other routes:</span>{" "}
                    ৳{config.outsideDhakaBaseCharge} base for up to {config.baseWeightKg} kg.
                  </p>
                  <p>
                    <span className="font-medium text-foreground">Extra weight:</span>{" "}
                    ৳{config.extraPerKgOrPartial} per extra or partial kg.
                  </p>
                  <p>
                    <span className="font-medium text-foreground">Maximum weight:</span>{" "}
                    {config.maxWeightKg} kg.
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Price history</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground">
                  Changing these values never rewrites existing parcels. Each parcel keeps the
                  delivery charge calculated and saved when it was booked or last edited.
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}

export default function AdminPricingPage() {
  return (
    <RequireRole allowedRoles={["ADMIN"]}>
      <AdminPricingContent />
    </RequireRole>
  );
}

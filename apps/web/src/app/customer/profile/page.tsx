"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  RefreshCw,
  Save,
  TriangleAlert,
  UserRound,
} from "lucide-react";

import { RequireRole } from "@/components/auth/require-role";
import {
  CUSTOMER_NAV_ITEMS,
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
import type { UserAccount } from "@/lib/types";

type ProfileFormState = {
  name: string;
  phone: string;
};

type ProfileField = keyof ProfileFormState;

type FieldErrors = Partial<Record<ProfileField, string>>;

const PHONE_PATTERN = /^(?:\+?880|0)?1[3-9]\d{8}$/;

const toFormState = (profile: UserAccount): ProfileFormState => ({
  name: profile.name ?? "",
  phone: profile.phone ?? "",
});

const normalizePhone = (value: string): string => {
  let digits = value.trim().replace(/[\s()\-]/g, "");
  if (digits.startsWith("+880")) {
    digits = digits.slice(4);
  } else if (digits.startsWith("880")) {
    digits = digits.slice(3);
  }
  if (digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  return `0${digits}`;
};

const validateForm = (
  form: ProfileFormState
): { errors: FieldErrors; values: ProfileFormState | null } => {
  const errors: FieldErrors = {};

  const name = form.name.trim().replace(/\s+/g, " ");
  if (!name) {
    errors.name = "Full name is required.";
  } else if (name.length > 120) {
    errors.name = "Full name must be at most 120 characters.";
  }

  const phoneInput = form.phone.trim();
  if (!phoneInput) {
    errors.phone = "Phone number is required.";
  } else if (!PHONE_PATTERN.test(phoneInput.replace(/[\s()\-]/g, ""))) {
    errors.phone = "Enter a valid Bangladeshi mobile number, e.g. 01712345678.";
  }

  if (errors.name || errors.phone) {
    return { errors, values: null };
  }

  return {
    errors,
    values: {
      name,
      phone: normalizePhone(phoneInput),
    },
  };
};

function CustomerProfileContent() {
  const [profile, setProfile] = useState<UserAccount | null>(null);
  const [form, setForm] = useState<ProfileFormState>({ name: "", phone: "" });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const data = await apiRequest<UserAccount>("/api/v1/users/me");
        if (cancelled) return;
        setProfile(data);
        setForm(toFormState(data));
      } catch (error) {
        if (cancelled) return;
        setLoadError(
          error instanceof Error ? error.message : "Failed to load your profile"
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const loadProfile = async () => {
    setLoading(true);
    setLoadError(null);
    setSaveError(null);
    setSuccess(null);

    try {
      const data = await apiRequest<UserAccount>("/api/v1/users/me");
      setProfile(data);
      setForm(toFormState(data));
      setFieldErrors({});
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "Failed to load your profile"
      );
    } finally {
      setLoading(false);
    }
  };

  const updateField = (field: ProfileField, value: string) => {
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

  const handleCancel = () => {
    if (!profile) return;
    setForm(toFormState(profile));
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
      const updated = await apiRequest<UserAccount>("/api/v1/customer/me", {
        method: "PATCH",
        body: JSON.stringify(validation.values),
      });
      setProfile(updated);
      setForm(toFormState(updated));
      setFieldErrors({});
      setSuccess("Your profile has been updated.");
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Failed to update your profile"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardShell role="CUSTOMER" navItems={CUSTOMER_NAV_ITEMS}>
      <div className="space-y-6">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-primary">
            Customer
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            My profile
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage the name and phone number shown on your ParcelPro account.
          </p>
        </div>

        {loadError ? (
          <div
            className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
            role="alert"
          >
            <span>{loadError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadProfile()}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </Button>
          </div>
        ) : null}

        {loading ? (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              Loading your profile...
            </CardContent>
          </Card>
        ) : !profile ? null : (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-xl">
                <UserRound
                  className="h-5 w-5 text-primary"
                  aria-hidden="true"
                />
                Account details
              </CardTitle>
              <CardDescription>
                Your email is read-only. Contact support if you need to change
                it.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-5"
                onSubmit={(event) => void handleSubmit(event)}
                noValidate
              >
                <div className="grid gap-5 sm:grid-cols-2">
                  <label
                    htmlFor="profile-name"
                    className="block text-sm font-medium text-foreground"
                  >
                    <span>Full name</span>
                    <Input
                      id="profile-name"
                      type="text"
                      value={form.name}
                      onChange={(event) => updateField("name", event.target.value)}
                      disabled={saving}
                      autoComplete="name"
                      aria-invalid={Boolean(fieldErrors.name)}
                      aria-describedby={
                        fieldErrors.name ? "profile-name-error" : undefined
                      }
                      className="mt-1.5"
                    />
                    {fieldErrors.name ? (
                      <span
                        id="profile-name-error"
                        className="mt-1 block text-xs text-destructive"
                      >
                        {fieldErrors.name}
                      </span>
                    ) : null}
                  </label>

                  <label
                    htmlFor="profile-phone"
                    className="block text-sm font-medium text-foreground"
                  >
                    <span>Phone number</span>
                    <Input
                      id="profile-phone"
                      type="tel"
                      value={form.phone}
                      onChange={(event) => updateField("phone", event.target.value)}
                      disabled={saving}
                      autoComplete="tel"
                      inputMode="tel"
                      placeholder="01712345678"
                      aria-invalid={Boolean(fieldErrors.phone)}
                      aria-describedby={
                        fieldErrors.phone
                          ? "profile-phone-error"
                          : "profile-phone-hint"
                      }
                      className="mt-1.5"
                    />
                    {fieldErrors.phone ? (
                      <span
                        id="profile-phone-error"
                        className="mt-1 block text-xs text-destructive"
                      >
                        {fieldErrors.phone}
                      </span>
                    ) : (
                      <span
                        id="profile-phone-hint"
                        className="mt-1 block text-xs text-muted-foreground"
                      >
                        Bangladeshi mobile number, e.g. 01712345678.
                      </span>
                    )}
                  </label>

                  <label
                    htmlFor="profile-email"
                    className="block text-sm font-medium text-foreground sm:col-span-2"
                  >
                    <span>Email address</span>
                    <Input
                      id="profile-email"
                      type="email"
                      value={profile.email}
                      readOnly
                      aria-readonly="true"
                      aria-describedby="profile-email-hint"
                      className="mt-1.5 bg-muted/50"
                    />
                    <span
                      id="profile-email-hint"
                      className="mt-1 block text-xs text-muted-foreground"
                    >
                      Email changes are not available from this page.
                    </span>
                  </label>
                </div>

                {saveError ? (
                  <div
                    className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
                    role="alert"
                  >
                    <TriangleAlert
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{saveError}</span>
                  </div>
                ) : null}

                {success ? (
                  <div
                    className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm text-emerald-800"
                    role="status"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{success}</span>
                  </div>
                ) : null}

                <div className="flex flex-col gap-2 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-muted-foreground">
                    Only your name and phone number can be changed here.
                  </p>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleCancel}
                      disabled={saving}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" disabled={saving}>
                      <Save className="h-4 w-4" aria-hidden="true" />
                      {saving ? "Saving..." : "Save changes"}
                    </Button>
                  </div>
                </div>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardShell>
  );
}

export default function CustomerProfilePage() {
  return (
    <RequireRole allowedRoles={["CUSTOMER"]}>
      <CustomerProfileContent />
    </RequireRole>
  );
}

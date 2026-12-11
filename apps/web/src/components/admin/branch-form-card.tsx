"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";

import {
  getDistrictsByDivisionId,
  getDivisionByDistrictName,
  SORTED_DIVISIONS,
} from "@/app/data/bd-loactions";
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
import type { Branch } from "@/lib/types";

export type BranchFormState = {
  branchCode: string;
  name: string;
  address: string;
  district: string;
  area: string;
  phone: string;
  isActive: boolean;
};

const EMPTY_BRANCH_FORM: BranchFormState = {
  branchCode: "",
  name: "",
  address: "",
  district: "",
  area: "",
  phone: "",
  isActive: true,
};

const BRANCH_FIELDS: ReadonlyArray<{
  key: Exclude<keyof BranchFormState, "isActive" | "district">;
  label: string;
  placeholder: string;
  fullWidth?: boolean;
}> = [
  { key: "branchCode", label: "Branch code", placeholder: "e.g. DHK-MIR-01" },
  { key: "name", label: "Branch name", placeholder: "Mirpur Branch" },
  { key: "area", label: "Area", placeholder: "Mirpur" },
  { key: "phone", label: "Phone", placeholder: "01XXXXXXXXX" },
  {
    key: "address",
    label: "Address",
    placeholder: "Street address",
    fullWidth: true,
  },
];

function toInitialForm(branch?: Branch | null): BranchFormState {
  if (!branch) return EMPTY_BRANCH_FORM;
  return {
    branchCode: branch.branchCode,
    name: branch.name,
    address: branch.address,
    district: branch.district,
    area: branch.area,
    phone: branch.phone,
    isActive: branch.isActive,
  };
}

interface BranchFormCardProps {
  /** When provided, the form edits this branch instead of creating a new one. */
  branch?: Branch | null;
  className?: string;
  onSuccess: (branch: Branch) => void | Promise<void>;
  onCancel: () => void;
}

/**
 * Reusable card form for creating or editing a ParcelPro branch.
 */
export function BranchFormCard({
  branch = null,
  className,
  onSuccess,
  onCancel,
}: BranchFormCardProps) {
  const [form, setForm] = useState<BranchFormState>(() => toInitialForm(branch));
  const [divisionId, setDivisionId] = useState<string>(() =>
    branch?.district ? (getDivisionByDistrictName(branch.district)?.id ?? "") : ""
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const isEditing = Boolean(branch);

  const availableDistricts = useMemo(
    () => getDistrictsByDivisionId(divisionId),
    [divisionId]
  );

  const handleDivisionChange = (nextDivisionId: string) => {
    setDivisionId(nextDivisionId);
    const nextDistricts = getDistrictsByDivisionId(nextDivisionId);
    if (
      form.district &&
      !nextDistricts.some(
        (d) => d.name.toLowerCase() === form.district.trim().toLowerCase()
      )
    ) {
      setForm((prev) => ({ ...prev, district: "" }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.district.trim()) {
      setFormError("All fields are required.");
      return;
    }

    for (const { key } of BRANCH_FIELDS) {
      if (!form[key].trim()) {
        setFormError("All fields are required.");
        return;
      }
    }

    setSaving(true);
    try {
      const saved = branch
        ? await apiRequest<Branch>(`/api/v1/branches/${branch._id}`, {
            method: "PATCH",
            body: JSON.stringify(form),
          })
        : await apiRequest<Branch>("/api/v1/branches", {
            method: "POST",
            body: JSON.stringify(form),
          });
      await onSuccess(saved);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save branch");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>{isEditing ? "Edit branch" : "Create branch"}</CardTitle>
          <CardDescription>
            {isEditing
              ? "Update branch information. Branch code must remain unique."
              : "Add a new branch to the ParcelPro network."}
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close form"
          onClick={onCancel}
        >
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
          {BRANCH_FIELDS.slice(0, 2).map(({ key, label, placeholder }) => (
            <label key={key} className="text-sm">
              <span className="mb-1 block font-medium text-foreground">
                {label}
              </span>
              <Input
                value={form[key]}
                placeholder={placeholder}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, [key]: e.target.value }))
                }
                required
              />
            </label>
          ))}

          <label className="text-sm">
            <span className="mb-1 block font-medium text-foreground">
              Division
            </span>
            <select
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={divisionId}
              onChange={(e) => handleDivisionChange(e.target.value)}
            >
              <option value="">All divisions</option>
              {SORTED_DIVISIONS.map((div) => (
                <option key={div.id} value={div.id}>
                  {div.name} ({div.bn_name})
                </option>
              ))}
            </select>
          </label>

          <label className="text-sm">
            <span className="mb-1 block font-medium text-foreground">
              District
            </span>
            <select
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={form.district}
              onChange={(e) => {
                const selectedDistrict = e.target.value;
                setForm((prev) => ({ ...prev, district: selectedDistrict }));
                if (selectedDistrict && !divisionId) {
                  const matchedDiv = getDivisionByDistrictName(selectedDistrict);
                  if (matchedDiv) setDivisionId(matchedDiv.id);
                }
              }}
              required
            >
              <option value="">Select district</option>
              {form.district &&
              !availableDistricts.some(
                (d) => d.name.toLowerCase() === form.district.trim().toLowerCase()
              ) ? (
                <option value={form.district}>{form.district}</option>
              ) : null}
              {availableDistricts.map((dist) => (
                <option key={dist.id} value={dist.name}>
                  {dist.name} ({dist.bn_name})
                </option>
              ))}
            </select>
          </label>

          {BRANCH_FIELDS.slice(2).map(({ key, label, placeholder, fullWidth }) => (
            <label
              key={key}
              className={`text-sm ${fullWidth ? "sm:col-span-2" : ""}`}
            >
              <span className="mb-1 block font-medium text-foreground">
                {label}
              </span>
              <Input
                value={form[key]}
                placeholder={placeholder}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, [key]: e.target.value }))
                }
                required
              />
            </label>
          ))}
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, isActive: e.target.checked }))
              }
              className="h-4 w-4 rounded border-input"
            />
            <span>Active (available for new bookings)</span>
          </label>
          {formError ? (
            <p className="text-sm text-destructive sm:col-span-2" role="alert">
              {formError}
            </p>
          ) : null}
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" disabled={saving}>
              {saving
                ? "Saving..."
                : isEditing
                  ? "Save changes"
                  : "Create branch"}
            </Button>
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

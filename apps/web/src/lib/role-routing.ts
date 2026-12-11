export type UserRole = "CUSTOMER" | "OPERATOR" | "ADMIN";

export const USER_ROLES: readonly UserRole[] = ["CUSTOMER", "OPERATOR", "ADMIN"];

export function isUserRole(value: unknown): value is UserRole {
  return value === "CUSTOMER" || value === "OPERATOR" || value === "ADMIN";
}

export function getDashboardPath(role: unknown): string {
  switch (role) {
    case "CUSTOMER":
      return "/customer/dashboard";
    case "OPERATOR":
      return "/operator/dashboard";
    case "ADMIN":
      return "/admin/dashboard";
    default:
      return "/";
  }
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case "CUSTOMER":
      return "Customer";
    case "OPERATOR":
      return "Operator";
    case "ADMIN":
      return "Admin";
  }
}

export function parseRoleParam(value: string | null): UserRole {
  const normalized = value?.trim().toUpperCase();
  return isUserRole(normalized) ? normalized : "CUSTOMER";
}

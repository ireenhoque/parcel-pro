export type UserRole = "CUSTOMER" | "OPERATOR" | "ADMIN";

export type AccountStatus = "ACTIVE" | "SUSPENDED";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string | null;
  employeeId?: string | null;
  branchId?: string | null;
  status: AccountStatus;
  createdAt?: Date;
  updatedAt?: Date;
}

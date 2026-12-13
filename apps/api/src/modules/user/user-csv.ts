export const USER_CSV_HEADERS = [
  "Name",
  "Email",
  "Role",
  "Status",
  "Phone",
  "Employee ID",
  "Assigned Branch",
  "Registration Date",
] as const;

export interface UserCsvSource {
  name: string;
  email: string;
  role: string;
  status: string;
  phone?: string | null;
  employeeId?: string | null;
  branch?: string | null;
  createdAt?: Date | string | null;
}

export const toUserCsvRow = (source: UserCsvSource): unknown[] => [
  source.name,
  source.email,
  source.role,
  source.status,
  source.phone ?? "",
  source.employeeId ?? "",
  source.branch ?? "",
  source.createdAt ?? "",
];

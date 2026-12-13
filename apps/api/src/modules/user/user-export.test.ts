import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { toCsv } from "../../lib/csv.js";
import { UserRoutes } from "./user.route.js";
import { USER_CSV_HEADERS, toUserCsvRow } from "./user-csv.js";
import { buildUserFilter } from "./user.service.js";

interface RouterLayer {
  name: string;
  route?: {
    path: string;
    methods: Record<string, boolean>;
    stack: Array<{ name: string }>;
  };
}

const userStack = (UserRoutes as unknown as { stack: RouterLayer[] }).stack;

describe("user CSV export", () => {
  it("uses stable user export columns", () => {
    assert.deepEqual([...USER_CSV_HEADERS], [
      "Name",
      "Email",
      "Role",
      "Status",
      "Phone",
      "Employee ID",
      "Assigned Branch",
      "Registration Date",
    ]);
  });

  it("formats operator details, branch, and registration date", () => {
    const csv = toCsv(USER_CSV_HEADERS, [
      toUserCsvRow({
        name: "Rahim Uddin",
        email: "rahim@example.com",
        role: "OPERATOR",
        status: "ACTIVE",
        phone: "01700000000",
        employeeId: "OP-001",
        branch: "Dhaka Hub (DHK)",
        createdAt: new Date("2026-12-13T10:20:30.000Z"),
      }),
    ]);

    assert.match(csv, /Rahim Uddin,rahim@example\.com,OPERATOR,ACTIVE,01700000000,OP-001/);
    assert.match(csv, /Dhaka Hub \(DHK\),2026-12-13T10:20:30\.000Z/);
  });

  it("leaves employee and branch fields empty when not applicable", () => {
    const row = toUserCsvRow({
      name: "Asha Rahman",
      email: "asha@example.com",
      role: "CUSTOMER",
      status: "ACTIVE",
      createdAt: new Date("2026-12-13T10:20:30.000Z"),
    });

    assert.deepEqual(row, [
      "Asha Rahman",
      "asha@example.com",
      "CUSTOMER",
      "ACTIVE",
      "",
      "",
      "",
      new Date("2026-12-13T10:20:30.000Z"),
    ]);
  });

  it("neutralizes formula-like user content", () => {
    const csv = toCsv(USER_CSV_HEADERS, [
      toUserCsvRow({
        name: "=HYPERLINK(1)",
        email: "user@example.com",
        role: "CUSTOMER",
        status: "ACTIVE",
      }),
    ]);

    assert.match(csv, /'=HYPERLINK\(1\)/);
  });

  it("reuses the user list filters", () => {
    const filter = buildUserFilter({
      role: "OPERATOR",
      status: "ACTIVE",
      search: "OP-001",
    });

    assert.equal(filter.role, "OPERATOR");
    assert.equal(filter.status, "ACTIVE");
    assert.ok(Array.isArray(filter.$or));
  });

  it("rejects invalid user filters", () => {
    assert.throws(
      () => buildUserFilter({ role: "SUPERADMIN" }),
      /role filter must be CUSTOMER, OPERATOR, or ADMIN/
    );
    assert.throws(
      () => buildUserFilter({ status: "DELETED" }),
      /status filter must be ACTIVE or SUSPENDED/
    );
  });
});

describe("user CSV export authorization", () => {
  it("guards the export route with authentication and ADMIN role checks", () => {
    const layer = userStack.find((entry) => entry.route?.path === "/export");
    assert.ok(layer, "missing user export route");
    assert.equal(layer.route?.methods.get, true);
    assert.equal(layer.route?.stack.length, 3);
    assert.equal(layer.route?.stack[0].name, "requireAuth");
    assert.equal(layer.route?.stack[2].name, "exportUsers");
  });
});

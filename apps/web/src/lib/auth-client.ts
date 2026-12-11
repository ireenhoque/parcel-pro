import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080",
  fetchOptions: {
    credentials: "include",
  },
  plugins: [
    inferAdditionalFields({
      user: {
        role: { type: "string", required: false },
        phone: { type: "string", required: false },
        employeeId: { type: "string", required: false },
        branchId: { type: "string", required: false },
        status: { type: "string", required: false },
      },
    }),
  ],
});

export type Session = typeof authClient.$Infer.Session;

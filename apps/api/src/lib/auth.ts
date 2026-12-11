import mongoose from "mongoose";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { ObjectId, type Db } from "mongodb";
import env from "../config/env.js";
import { sendEmail } from "./email.js";

/**
 * Creates the Better Auth instance against the existing MongoDB connection.
 *
 * The MongoDB adapter is given the database from the connection Mongoose
 * already opened, so the API does not create a second connection. We do not
 * pass `client`, which keeps the adapter compatible with a standalone local
 * MongoDB server (no transactions). MongoDB Atlas is also supported; when
 * transactions are needed later, wrap the client and enable them explicitly.
 */
const buildAuth = (db: Db) =>
  betterAuth({
    database: mongodbAdapter(db),
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: env.CLIENT_ORIGINS,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      requireEmailVerification: false,
      autoSignIn: true,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        // Do not await: avoids leaking whether the account exists via timing.
        void sendEmail({
          to: user.email,
          subject: "Reset your ParcelPro password",
          text: `Use this link to reset your ParcelPro password:\n\n${url}\n\nIf you did not request this, you can ignore this email.`,
        }).catch((error) => console.error("[email] Password reset email failed:", error));
      },
      onPasswordReset: async ({ user }) => {
        console.info(`Password reset completed for ${user.email}`);
      },
    },
    user: {
      additionalFields: {
        // Server-owned fields. `input: false` means the client cannot set them.
        role: {
          type: "string",
          required: false,
          defaultValue: "CUSTOMER",
          input: false,
          index: true,
        },
        phone: {
          type: "string",
          required: false,
          input: true,
        },
        employeeId: {
          type: "string",
          required: false,
          input: false,
          unique: true,
        },
        branchId: {
          type: "string",
          required: false,
          input: false,
          index: true,
        },
        status: {
          type: "string",
          required: false,
          defaultValue: "ACTIVE",
          input: false,
          index: true,
        },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            // Public registration must always create an ACTIVE CUSTOMER,
            // regardless of any extra fields sent to the sign-up endpoint.
            return {
              data: {
                ...user,
                role: "CUSTOMER",
                status: "ACTIVE",
                employeeId: null,
                branchId: null,
              },
            };
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            if (!ObjectId.isValid(session.userId)) {
              return;
            }

            const user = await db
              .collection("user")
              .findOne({ _id: new ObjectId(session.userId) });

            if (user?.status === "SUSPENDED") {
              throw new APIError("FORBIDDEN", {
                message: "This account is suspended",
              });
            }
          },
        },
      },
    },
  });

export type Auth = ReturnType<typeof buildAuth>;

let authInstance: Auth | undefined;

/**
 * Returns the singleton Better Auth instance. Must be called after the Mongoose
 * connection is open.
 */
export const getAuth = (): Auth => {
  if (!authInstance) {
    const client = mongoose.connection.getClient();
    authInstance = buildAuth(client.db());
  }

  return authInstance;
};

export const initAuth = (): void => {
  getAuth();
};

import "dotenv/config";
import mongoose from "mongoose";
import { ObjectId } from "mongodb";
import env from "../config/env.js";
import connectDB from "../config/db.js";
import { getAuth } from "../lib/auth.js";

/**
 * Creates the first ADMIN account from environment variables.
 *
 * Run manually from apps/api:
 *   pnpm seed:admin
 *
 * This script is idempotent: if an ADMIN already exists it does nothing, and it
 * never updates an existing non-admin account.
 */
const seedAdmin = async (): Promise<void> => {
  const name = env.SEED_ADMIN_NAME?.trim();
  const email = env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.SEED_ADMIN_PASSWORD;

  if (!name || !email || !password) {
    throw new Error(
      "SEED_ADMIN_NAME, SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are required"
    );
  }

  if (password.length < 8) {
    throw new Error("SEED_ADMIN_PASSWORD must be at least 8 characters long");
  }

  await connectDB();
  const db = mongoose.connection.getClient().db();
  const users = db.collection("user");

  const existingByEmail = await users.findOne({ email });

  if (existingByEmail) {
    if (existingByEmail.role === "ADMIN") {
      console.info(`ADMIN account already exists for ${email}. No changes made.`);
      return;
    }

    throw new Error(
      `An account with email ${email} already exists but is not an ADMIN. Use a different email.`
    );
  }

  const existingAdmin = await users.findOne({ role: "ADMIN" });
  if (existingAdmin) {
    console.info("An ADMIN account already exists. No changes made.");
    return;
  }

  if (env.SEED_ADMIN_EMPLOYEE_ID) {
    const existingEmployee = await users.findOne({
      employeeId: env.SEED_ADMIN_EMPLOYEE_ID,
    });

    if (existingEmployee) {
      throw new Error("SEED_ADMIN_EMPLOYEE_ID is already used by another account");
    }
  }

  const auth = getAuth();
  const created = await auth.api.signUpEmail({
    body: { name, email, password },
  });

  await users.updateOne(
    { _id: new ObjectId(created.user.id) },
    {
      $set: {
        role: "ADMIN",
        status: "ACTIVE",
        phone: env.SEED_ADMIN_PHONE ?? null,
        employeeId: env.SEED_ADMIN_EMPLOYEE_ID ?? null,
        branchId: null,
        updatedAt: new Date(),
      },
    }
  );

  // Server-side sign-up creates a session; the seed has no use for it.
  await db.collection("session").deleteMany({ userId: new ObjectId(created.user.id) });

  console.info(`ADMIN account created successfully for ${email}.`);
};

seedAdmin()
  .catch((error) => {
    console.error("Admin seed failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });

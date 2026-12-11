import "dotenv/config";

interface EnvConfig {
  PORT: number;
  NODE_ENV: string;
  DATABASE_URL: string;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  CLIENT_ORIGINS: string[];
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  SEED_ADMIN_NAME?: string;
  SEED_ADMIN_EMAIL?: string;
  SEED_ADMIN_PASSWORD?: string;
  SEED_ADMIN_PHONE?: string;
  SEED_ADMIN_EMPLOYEE_ID?: string;
  TRUST_PROXY: boolean | number;
  AUTH_RATE_LIMIT_WINDOW_MS: number;
  AUTH_RATE_LIMIT_MAX: number;
  TRACK_RATE_LIMIT_WINDOW_MS: number;
  TRACK_RATE_LIMIT_MAX: number;
  PAYMENT_RATE_LIMIT_WINDOW_MS: number;
  PAYMENT_RATE_LIMIT_MAX: number;
  APP_URL: string;
  SSLCOMMERZ_STORE_ID?: string;
  SSLCOMMERZ_STORE_PASSWORD?: string;
  SSLCOMMERZ_IS_SANDBOX: boolean;
}

const requiredEnvVars = ["DATABASE_URL", "BETTER_AUTH_SECRET"] as const;

for (const key of requiredEnvVars) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

if ((process.env.BETTER_AUTH_SECRET as string).length < 32) {
  throw new Error("BETTER_AUTH_SECRET must be at least 32 characters long");
}

const nodeEnv = process.env.NODE_ENV || "development";

if (nodeEnv === "production") {
  if (!process.env.BETTER_AUTH_URL) {
    throw new Error("Missing required environment variable in production: BETTER_AUTH_URL");
  }

  if (!process.env.CLIENT_ORIGIN) {
    throw new Error("Missing required environment variable in production: CLIENT_ORIGIN");
  }
}

const clientOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

for (const origin of clientOrigins) {
  try {
    new URL(origin);
  } catch {
    throw new Error(`CLIENT_ORIGIN contains an invalid URL: ${origin}`);
  }

  if (nodeEnv === "production" && !origin.startsWith("https://")) {
    throw new Error("CLIENT_ORIGIN must use https:// in production");
  }
}

if (nodeEnv === "production" && !process.env.BETTER_AUTH_URL?.startsWith("https://")) {
  throw new Error("BETTER_AUTH_URL must use https:// in production so auth cookies are secure");
}

const env: EnvConfig = {
  PORT: Number(process.env.PORT) || 8080,
  NODE_ENV: nodeEnv,
  DATABASE_URL: process.env.DATABASE_URL as string,
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET as string,
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL || "http://localhost:8080",
  CLIENT_ORIGINS: clientOrigins,
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  EMAIL_FROM: process.env.EMAIL_FROM,
  SEED_ADMIN_NAME: process.env.SEED_ADMIN_NAME,
  SEED_ADMIN_EMAIL: process.env.SEED_ADMIN_EMAIL,
  SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD,
  SEED_ADMIN_PHONE: process.env.SEED_ADMIN_PHONE,
  SEED_ADMIN_EMPLOYEE_ID: process.env.SEED_ADMIN_EMPLOYEE_ID,
  TRUST_PROXY:
    process.env.TRUST_PROXY === "true"
      ? true
      : Number.isInteger(Number(process.env.TRUST_PROXY)) && Number(process.env.TRUST_PROXY) > 0
        ? Number(process.env.TRUST_PROXY)
        : false,
  AUTH_RATE_LIMIT_WINDOW_MS: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  AUTH_RATE_LIMIT_MAX: Number(process.env.AUTH_RATE_LIMIT_MAX) || 30,
  TRACK_RATE_LIMIT_WINDOW_MS: Number(process.env.TRACK_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  TRACK_RATE_LIMIT_MAX: Number(process.env.TRACK_RATE_LIMIT_MAX) || 60,
  PAYMENT_RATE_LIMIT_WINDOW_MS: Number(process.env.PAYMENT_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  PAYMENT_RATE_LIMIT_MAX: Number(process.env.PAYMENT_RATE_LIMIT_MAX) || 30,
  APP_URL: process.env.APP_URL || process.env.BETTER_AUTH_URL || "http://localhost:8080",
  SSLCOMMERZ_STORE_ID: process.env.SSLCOMMERZ_STORE_ID?.trim() || undefined,
  SSLCOMMERZ_STORE_PASSWORD: process.env.SSLCOMMERZ_STORE_PASSWORD?.trim() || undefined,
  SSLCOMMERZ_IS_SANDBOX: process.env.SSLCOMMERZ_IS_SANDBOX !== "false",
};

export default env;

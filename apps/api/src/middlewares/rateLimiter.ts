import rateLimit from "express-rate-limit";
import env from "../config/env.js";

export const authRateLimiter = rateLimit({
  windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
  limit: env.AUTH_RATE_LIMIT_MAX,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: (req) => req.method === "GET" && req.path === "/get-session",
  message: {
    success: false,
    message: "Too many authentication requests. Please try again later.",
    error: { code: "RATE_LIMIT_EXCEEDED" },
  },
});

export const trackingRateLimiter = rateLimit({
  windowMs: env.TRACK_RATE_LIMIT_WINDOW_MS,
  limit: env.TRACK_RATE_LIMIT_MAX,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many tracking requests. Please try again later.",
    error: { code: "RATE_LIMIT_EXCEEDED" },
  },
});

export const paymentRateLimiter = rateLimit({
  windowMs: env.PAYMENT_RATE_LIMIT_WINDOW_MS,
  limit: env.PAYMENT_RATE_LIMIT_MAX,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many payment requests. Please try again later.",
    error: { code: "RATE_LIMIT_EXCEEDED" },
  },
});

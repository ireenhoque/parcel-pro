import express, { Application, Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import { toNodeHandler } from "better-auth/node";
import env from "./config/env.js";
import router from "./routes/index.js";
import globalErrorHandler from "./middlewares/globalErrorHandler.js";
import { authRateLimiter } from "./middlewares/rateLimiter.js";
import { getAuth } from "./lib/auth.js";

const app: Application = express();

if (env.TRUST_PROXY) {
  app.set("trust proxy", env.TRUST_PROXY);
}

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

app.use(
  cors({
    origin: env.CLIENT_ORIGINS,
    credentials: true,
  })
);

app.use("/api/auth", authRateLimiter);

// The Better Auth handler must run before express.json(): it reads the raw
// request stream itself. Express 5 wildcard syntax is used here.
app.all("/api/auth/{*any}", (req: Request, res: Response) => {
  return toNodeHandler(getAuth())(req, res);
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api/v1", router);

app.get("/health", (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "ParcelPro API is healthy",
    env: env.NODE_ENV,
  });
});

app.get("/", (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "ParcelPro API is running",
  });
});

app.use(globalErrorHandler);

export default app;

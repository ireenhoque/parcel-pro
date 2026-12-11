import { Router } from "express";
import { paymentRateLimiter } from "../../middlewares/rateLimiter.js";
import { requireAuth, requireRole } from "../../middlewares/requireAuth.js";
import { PaymentController } from "./payment.controller.js";

const router: Router = Router();

// Customer endpoints
router.post(
  "/sslcommerz/initiate",
  paymentRateLimiter,
  requireAuth,
  requireRole("CUSTOMER"),
  PaymentController.initiate
);
router.get("/mine", requireAuth, requireRole("CUSTOMER"), PaymentController.listMine);
router.get(
  "/by-transaction/:transactionId",
  requireAuth,
  requireRole("CUSTOMER"),
  PaymentController.getByTransaction
);

// SSLCommerz gateway callbacks & IPN (verified server-side via Validation API)
router.post("/sslcommerz/success", PaymentController.successCallback);
router.get("/sslcommerz/success", PaymentController.successCallback);
router.post("/sslcommerz/fail", PaymentController.failCallback);
router.get("/sslcommerz/fail", PaymentController.failCallback);
router.post("/sslcommerz/cancel", PaymentController.cancelCallback);
router.get("/sslcommerz/cancel", PaymentController.cancelCallback);
router.post("/sslcommerz/ipn", PaymentController.ipnCallback);

export const PaymentRoutes: Router = router;

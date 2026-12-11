import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/requireAuth.js";
import { trackingRateLimiter } from "../../middlewares/rateLimiter.js";
import { ParcelController } from "./parcel.controller.js";

const router: Router = Router();

router.post("/quote", ParcelController.quotePrice);
router.get("/track/:trackingId", trackingRateLimiter, ParcelController.publicTrack);

router.post("/", requireAuth, requireRole("CUSTOMER"), ParcelController.createBooking);
router.get("/mine", requireAuth, requireRole("CUSTOMER"), ParcelController.listMine);

// Operator processing (branch-scoped in service using server session branchId)
router.get("/operator", requireAuth, requireRole("OPERATOR"), ParcelController.listForOperator);
router.get("/operator/:id", requireAuth, requireRole("OPERATOR"), ParcelController.getForOperator);
router.post("/operator/:id/receive-origin", requireAuth, requireRole("OPERATOR"), ParcelController.receiveOrigin);
router.post("/operator/:id/dispatch", requireAuth, requireRole("OPERATOR"), ParcelController.dispatch);
router.post("/operator/:id/receive-destination", requireAuth, requireRole("OPERATOR"), ParcelController.receiveDestination);
router.post("/operator/:id/out-for-delivery", requireAuth, requireRole("OPERATOR"), ParcelController.outForDelivery);
router.post("/operator/:id/deliver", requireAuth, requireRole("OPERATOR"), ParcelController.deliver);
router.post("/operator/:id/fail-delivery", requireAuth, requireRole("OPERATOR"), ParcelController.failDelivery);

// Admin failed-delivery handling (minimal)
router.get("/admin/problems", requireAuth, requireRole("ADMIN"), ParcelController.adminListProblems);
router.get("/admin/:id", requireAuth, requireRole("ADMIN"), ParcelController.adminGetDetail);
router.post("/admin/:id/resolve", requireAuth, requireRole("ADMIN"), ParcelController.adminResolve);

router.get("/:id", requireAuth, requireRole("CUSTOMER"), ParcelController.getMine);
router.patch("/:id", requireAuth, requireRole("CUSTOMER"), ParcelController.updateMine);
router.post("/:id/cancel", requireAuth, requireRole("CUSTOMER"), ParcelController.cancelMine);

export const ParcelRoutes: Router = router;

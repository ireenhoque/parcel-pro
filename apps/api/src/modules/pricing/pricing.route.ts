import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/requireAuth.js";
import { PricingController } from "./pricing.controller.js";

const router: Router = Router();

router.use(requireAuth, requireRole("ADMIN"));

router.get("/", PricingController.getConfig);
router.patch("/", PricingController.updateConfig);

export const PricingRoutes: Router = router;

import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/requireAuth.js";
import { AdminController } from "./admin.controller.js";

const router: Router = Router();

router.use(requireAuth, requireRole("ADMIN"));

router.get("/stats", AdminController.getStats);
router.get("/parcels", AdminController.listParcels);
router.get("/payments", AdminController.listPayments);

export const AdminRoutes: Router = router;

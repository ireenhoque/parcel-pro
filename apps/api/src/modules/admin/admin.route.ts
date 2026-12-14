import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/requireAuth.js";
import { AuditController } from "../audit/audit.controller.js";
import { ParcelController } from "../parcel/parcel.controller.js";
import { AdminController } from "./admin.controller.js";

const router: Router = Router();

router.use(requireAuth, requireRole("ADMIN"));

router.get("/dashboard", AdminController.getDashboard);
router.get("/stats", AdminController.getStats);
router.get("/audit-logs", AuditController.list);
router.get("/parcels/export", AdminController.exportParcels);
router.get("/parcels/:id", ParcelController.adminGetDetailView);
router.get("/payments/export", AdminController.exportPayments);
router.get("/parcels", AdminController.listParcels);
router.get("/payments", AdminController.listPayments);

export const AdminRoutes: Router = router;

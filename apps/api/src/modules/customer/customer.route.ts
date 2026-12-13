import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/requireAuth.js";
import { CustomerController } from "./customer.controller.js";

const router: Router = Router();

router.use(requireAuth, requireRole("CUSTOMER"));

router.get("/dashboard", CustomerController.getDashboard);

router.patch("/me", CustomerController.updateMyProfile);

export const CustomerRoutes: Router = router;

import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/requireAuth.js";
import { OperatorController } from "./operator.controller.js";

const router: Router = Router();

router.use(requireAuth, requireRole("OPERATOR"));

router.get("/dashboard", OperatorController.getDashboard);

export const OperatorRoutes: Router = router;

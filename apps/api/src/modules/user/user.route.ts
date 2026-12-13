import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/requireAuth.js";
import { UserController } from "./user.controller.js";

const router: Router = Router();

router.get("/me", requireAuth, UserController.getCurrentUser);

router.get("/export", requireAuth, requireRole("ADMIN"), UserController.exportUsers);

router.get("/", requireAuth, requireRole("ADMIN"), UserController.listUsers);

router.post("/staff", requireAuth, requireRole("ADMIN"), UserController.createStaff);

router.patch(
  "/:id/status",
  requireAuth,
  requireRole("ADMIN"),
  UserController.updateStatus
);

router.patch(
  "/:id/branch",
  requireAuth,
  requireRole("ADMIN"),
  UserController.reassignBranch
);

export const UserRoutes: Router = router;

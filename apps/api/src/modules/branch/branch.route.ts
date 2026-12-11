import { BranchController } from "./branch.controller.js";
import express, { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/requireAuth.js";

const router: Router = express.Router();

// Public: active branches only.
router.get("/", BranchController.getAllBranches);

// Admin: includes inactive branches.
router.get(
  "/admin",
  requireAuth,
  requireRole("ADMIN"),
  BranchController.getAllBranchesAdmin
);

// Operator: assigned branch only (branchId comes from the server session).
router.get(
  "/my-assigned",
  requireAuth,
  requireRole("OPERATOR"),
  BranchController.getMyBranch
);

router.get(
  "/admin/:id",
  requireAuth,
  requireRole("ADMIN"),
  BranchController.getBranchByIdAdmin
);

router.get("/:id", BranchController.getBranchById);

router.post(
  "/",
  requireAuth,
  requireRole("ADMIN"),
  BranchController.createBranch
);

router.patch(
  "/:id/status",
  requireAuth,
  requireRole("ADMIN"),
  BranchController.updateBranchStatus
);

router.patch(
  "/:id",
  requireAuth,
  requireRole("ADMIN"),
  BranchController.updateBranch
);

export const BranchRoutes: Router = router;

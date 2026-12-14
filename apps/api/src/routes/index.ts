import { Router } from "express";
import { AdminRoutes } from "../modules/admin/admin.route.js";
import { BranchRoutes } from "../modules/branch/branch.route.js";
import { CustomerRoutes } from "../modules/customer/customer.route.js";
import { OperatorRoutes } from "../modules/operator/operator.route.js";
import { UserRoutes } from "../modules/user/user.route.js";
import { ParcelRoutes } from "../modules/parcel/parcel.route.js";
import { PaymentRoutes } from "../modules/payment/payment.route.js";
import { PricingRoutes } from "../modules/pricing/pricing.route.js";

const router: Router = Router();

router.use("/admin/pricing", PricingRoutes);
router.use("/admin", AdminRoutes);
router.use("/branches", BranchRoutes);
router.use("/customer", CustomerRoutes);
router.use("/operator", OperatorRoutes);
router.use("/users", UserRoutes);
router.use("/parcels", ParcelRoutes);
router.use("/payments", PaymentRoutes);

export default router;

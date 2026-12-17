import { requireUserContext } from "@fruit-management/shared";
import { Router } from "express";
import { managementAccountsController } from "../controllers/management-accounts.controller";

export function staffManagementRoutes() {
    const router = Router();
    router.use(requireUserContext("ADMIN"));
    router.get("/", managementAccountsController.listStaff);
    router.post("/", managementAccountsController.createStaff);
    router.patch("/:id", managementAccountsController.updateStaff);
    router.post("/:id/reset-password", managementAccountsController.resetStaffPassword);
    router.post("/:id/ban", managementAccountsController.banStaff);
    router.post("/:id/unban", managementAccountsController.unbanStaff);
    router.delete("/:id", managementAccountsController.deleteStaff);
    return router;
}

export function customerManagementRoutes() {
    const router = Router();
    router.use(requireUserContext("STAFF", "ADMIN"));
    router.get("/", managementAccountsController.listCustomers);
    router.post("/:id/ban", managementAccountsController.banCustomer);
    router.post("/:id/unban", managementAccountsController.unbanCustomer);
    return router;
}

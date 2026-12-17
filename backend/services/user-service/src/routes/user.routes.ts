import { requireUserContext } from "@fruit-management/shared";
import { Router } from "express";
import { userController } from "../controllers/user.controller";
import { receiveAvatar } from "../middlewares/avatar-upload.middleware";

export const clientUsers = Router();
clientUsers.use(requireUserContext("CUSTOMER"));
clientUsers.get("/me", userController.getProfile);
clientUsers.patch("/me", userController.updateProfile);
clientUsers.put("/me/avatar", receiveAvatar, userController.replaceAvatar);
clientUsers.delete("/me/avatar", userController.removeAvatar);

export const managementUsers = Router();
managementUsers.use(requireUserContext("STAFF", "ADMIN"));
managementUsers.get("/", userController.listForManagement);
managementUsers.get("/:id", userController.getForManagement);

export const serviceUsers = Router();
serviceUsers.post("/", userController.create);
serviceUsers.post("/batch", userController.getBatch);
serviceUsers.get("/by-email", userController.getByEmail);
serviceUsers.get("/:id", userController.getById);
serviceUsers.patch("/:id", userController.updateServiceProfile);
serviceUsers.patch("/:id/phone", userController.updatePhone);
serviceUsers.patch("/:id/email", userController.updateEmail);
serviceUsers.delete("/:id/email", userController.removeEmail);

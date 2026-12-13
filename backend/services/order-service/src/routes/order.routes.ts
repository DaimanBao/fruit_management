import { requireUserContext } from "@fruit-management/shared";
import { Router } from "express";
import { orderController } from "../controllers/order.controller";

export const clientCart = Router();
clientCart.use(requireUserContext("CUSTOMER"));
clientCart.get("/", orderController.getCart);
clientCart.post("/items", orderController.addCartItem);
clientCart.patch("/items/:itemId", orderController.updateCartItem);
clientCart.delete("/items/:itemId", orderController.removeCartItem);
clientCart.delete("/", orderController.clearCart);

export const clientOrders = Router();
clientOrders.use(requireUserContext("CUSTOMER"));
clientOrders.post("/checkout", orderController.checkout);
clientOrders.get("/", orderController.listCustomerOrders);
clientOrders.get("/:id", orderController.getCustomerOrder);
clientOrders.post("/:id/cancel", orderController.cancelCustomerOrder);

export const managementOrders = Router();
managementOrders.use(requireUserContext("STAFF", "ADMIN"));
managementOrders.get("/", orderController.listManagementOrders);
managementOrders.get("/:id", orderController.getManagementOrder);
managementOrders.post("/:id/confirm", orderController.confirmOrder);
managementOrders.post("/:id/ship", orderController.shipOrder);
managementOrders.post("/:id/complete", orderController.completeOrder);
managementOrders.post("/:id/cancel", orderController.cancelManagementOrder);

export const serviceOrders = Router();
serviceOrders.get("/:id", orderController.getServiceOrder);

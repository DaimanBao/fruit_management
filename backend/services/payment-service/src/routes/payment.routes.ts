import { requireUserContext } from "@fruit-management/shared";
import { Router } from "express";
import { paymentController } from "../controllers/payment.controller";

export const servicePayments = Router();
servicePayments.post("/", paymentController.create);
servicePayments.get("/by-order/:orderId", paymentController.getServiceByOrder);
servicePayments.post("/by-order/:orderId/cancel", paymentController.cancelByOrder);
servicePayments.post("/provider-callback", paymentController.providerCallback);

export const clientPayments = Router();
clientPayments.use(requireUserContext("CUSTOMER"));
clientPayments.get("/orders/:orderId", paymentController.getClientByOrder);
clientPayments.post("/orders/:orderId/simulate-pay", paymentController.simulatePay);
clientPayments.post("/orders/:orderId/stripe-checkout", paymentController.createStripeCheckout);
clientPayments.post("/orders/:orderId/stripe-verify", paymentController.verifyStripeCheckout);

export const managementPayments = Router();
managementPayments.use(requireUserContext("STAFF", "ADMIN"));
managementPayments.get("/", paymentController.list);
managementPayments.get("/:id", paymentController.getById);
managementPayments.post("/:id/confirm-cod", paymentController.confirmCod);
managementPayments.post("/:id/confirm-refund", paymentController.confirmRefund);

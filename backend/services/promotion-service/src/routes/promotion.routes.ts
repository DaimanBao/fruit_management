import { requireUserContext } from "@fruit-management/shared";
import { Router } from "express";
import { promotionController } from "../controllers/promotion.controller";

export const clientPromotions = Router();
clientPromotions.get("/active-discount", promotionController.getActiveDiscount);
clientPromotions.get("/vouchers", promotionController.listPublicVouchers);
clientPromotions.post(
    "/vouchers/preview",
    requireUserContext("CUSTOMER"),
    promotionController.previewVoucher,
);

export const managementPromotions = Router();
managementPromotions.use(requireUserContext("STAFF", "ADMIN"));
managementPromotions.get("/product-discounts", promotionController.listProductDiscounts);
managementPromotions.post("/product-discounts", promotionController.createProductDiscount);
managementPromotions.get("/product-discounts/:id", promotionController.getProductDiscount);
managementPromotions.patch("/product-discounts/:id", promotionController.updateProductDiscount);
managementPromotions.delete("/product-discounts/:id", promotionController.deleteProductDiscount);
managementPromotions.post("/product-discounts/:id/restore", promotionController.restoreProductDiscount);
managementPromotions.get("/vouchers", promotionController.listVouchers);
managementPromotions.post("/vouchers", promotionController.createVoucher);
managementPromotions.get("/vouchers/:id", promotionController.getVoucher);
managementPromotions.patch("/vouchers/:id", promotionController.updateVoucher);
managementPromotions.delete("/vouchers/:id", promotionController.deleteVoucher);
managementPromotions.post("/vouchers/:id/restore", promotionController.restoreVoucher);

export const servicePromotions = Router();
servicePromotions.post("/calculate", promotionController.calculatePromotions);
servicePromotions.post("/vouchers/reserve", promotionController.reserveVoucher);
servicePromotions.post("/vouchers/release", promotionController.releaseVoucher);

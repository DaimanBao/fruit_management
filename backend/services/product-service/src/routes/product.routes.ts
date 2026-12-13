import { requireUserContext } from "@fruit-management/shared";
import { Router } from "express";
import { productController } from "../controllers/product.controller";

export const clientProducts = Router();
clientProducts.get("/categories", productController.listClientCategories);
clientProducts.get("/", productController.listClientProducts);
clientProducts.get("/:id", productController.getClientProduct);

export const managementProducts = Router();
managementProducts.use(requireUserContext("STAFF", "ADMIN"));

managementProducts.get("/categories", productController.listCategories);
managementProducts.post("/categories", productController.createCategory);
managementProducts.patch("/categories/:id", productController.updateCategory);
managementProducts.delete("/categories/:id", productController.deleteCategory);

managementProducts.get("/units", productController.listUnits);
managementProducts.post("/units", productController.createUnit);
managementProducts.patch("/units/:id", productController.updateUnit);
managementProducts.delete("/units/:id", productController.deleteUnit);

managementProducts.get("/origins", productController.listOrigins);
managementProducts.post("/origins", productController.createOrigin);
managementProducts.patch("/origins/:id", productController.updateOrigin);
managementProducts.delete("/origins/:id", productController.deleteOrigin);

managementProducts.get("/suppliers", productController.listSuppliers);
managementProducts.post("/suppliers", productController.createSupplier);
managementProducts.patch("/suppliers/:id", productController.updateSupplier);
managementProducts.delete("/suppliers/:id", productController.deleteSupplier);

managementProducts.get("/products", productController.listProducts);
managementProducts.post("/products", productController.createProduct);
managementProducts.patch("/products/:id", productController.updateProduct);
managementProducts.delete("/products/:id", productController.deleteProduct);

managementProducts.get("/supplier-products", productController.listSupplierProducts);
managementProducts.post("/supplier-products", productController.createSupplierProduct);
managementProducts.get("/supplier-products/:id", productController.getSupplierProduct);
managementProducts.patch("/supplier-products/:id", productController.updateSupplierProduct);
managementProducts.delete("/supplier-products/:id", productController.deleteSupplierProduct);
managementProducts.post("/supplier-products/:id/images", productController.createProductImage);
managementProducts.delete("/supplier-products/:id/images/:imageId", productController.deleteProductImage);
managementProducts.put("/supplier-products/:id/inventory", productController.updateInventory);

export const serviceProducts = Router();
serviceProducts.post("/batch", productController.getBatchProducts);
serviceProducts.post("/stock/deduct", productController.deductStock);
serviceProducts.post("/stock/restore", productController.restoreStock);

import { sendPaginated, sendSuccess } from "@fruit-management/shared";
import type { Request, Response } from "express";
import { productService } from "../services/product.service";
import {
    batchProductsBody,
    clientProductListQuery,
    createCategoryBody,
    createOriginBody,
    createProductBody,
    createProductImageBody,
    createSupplierBody,
    createSupplierProductBody,
    createUnitBody,
    productIdParams,
    productImageParams,
    supplierProductIdParams,
    supplierProductListQuery,
    stockItemsBody,
    updateCategoryBody,
    updateInventoryBody,
    updateOriginBody,
    updateProductBody,
    updateSupplierBody,
    updateSupplierProductBody,
    updateUnitBody,
} from "../validators/product.validator";

export const productController = {
    async listClientCategories(_request: Request, response: Response) {
        sendSuccess(response, "Categories retrieved", await productService.listClientCategories());
    },

    async listClientProducts(request: Request, response: Response) {
        const query = clientProductListQuery.parse(request.query);
        const result = await productService.listClientProducts(query);
        sendPaginated(response, "Products retrieved", result.items, result.pagination);
    },

    async getClientProduct(request: Request, response: Response) {
        const { id } = productIdParams.parse(request.params);
        sendSuccess(response, "Product retrieved", await productService.getClientProduct(id));
    },

    async listCategories(_request: Request, response: Response) {
        sendSuccess(response, "Categories retrieved", await productService.listCategories());
    },

    async createCategory(request: Request, response: Response) {
        const input = createCategoryBody.parse(request.body);
        sendSuccess(response, "Category created", await productService.createCategory(input), 201);
    },

    async updateCategory(request: Request, response: Response) {
        const { id } = productIdParams.parse(request.params);
        const input = updateCategoryBody.parse(request.body);
        sendSuccess(response, "Category updated", await productService.updateCategory(id, input));
    },

    async deleteCategory(request: Request, response: Response) {
        const { id } = productIdParams.parse(request.params);
        await productService.deleteCategory(id);
        sendSuccess(response, "Category deleted", null);
    },

    async listUnits(_request: Request, response: Response) {
        sendSuccess(response, "Units retrieved", await productService.listUnits());
    },

    async createUnit(request: Request, response: Response) {
        const input = createUnitBody.parse(request.body);
        sendSuccess(response, "Unit created", await productService.createUnit(input), 201);
    },

    async updateUnit(request: Request, response: Response) {
        const { id } = productIdParams.parse(request.params);
        const input = updateUnitBody.parse(request.body);
        sendSuccess(response, "Unit updated", await productService.updateUnit(id, input));
    },

    async deleteUnit(request: Request, response: Response) {
        const { id } = productIdParams.parse(request.params);
        await productService.deleteUnit(id);
        sendSuccess(response, "Unit deleted", null);
    },

    async listOrigins(_request: Request, response: Response) {
        sendSuccess(response, "Origins retrieved", await productService.listOrigins());
    },

    async createOrigin(request: Request, response: Response) {
        const input = createOriginBody.parse(request.body);
        sendSuccess(response, "Origin created", await productService.createOrigin(input), 201);
    },

    async updateOrigin(request: Request, response: Response) {
        const { id } = productIdParams.parse(request.params);
        const input = updateOriginBody.parse(request.body);
        sendSuccess(response, "Origin updated", await productService.updateOrigin(id, input));
    },

    async deleteOrigin(request: Request, response: Response) {
        const { id } = productIdParams.parse(request.params);
        await productService.deleteOrigin(id);
        sendSuccess(response, "Origin deleted", null);
    },

    async listSuppliers(_request: Request, response: Response) {
        sendSuccess(response, "Suppliers retrieved", await productService.listSuppliers());
    },

    async createSupplier(request: Request, response: Response) {
        const input = createSupplierBody.parse(request.body);
        sendSuccess(response, "Supplier created", await productService.createSupplier(input), 201);
    },

    async updateSupplier(request: Request, response: Response) {
        const { id } = productIdParams.parse(request.params);
        const input = updateSupplierBody.parse(request.body);
        sendSuccess(response, "Supplier updated", await productService.updateSupplier(id, input));
    },

    async deleteSupplier(request: Request, response: Response) {
        const { id } = productIdParams.parse(request.params);
        await productService.deleteSupplier(id);
        sendSuccess(response, "Supplier deleted", null);
    },

    async listProducts(_request: Request, response: Response) {
        sendSuccess(response, "Products retrieved", await productService.listProducts());
    },

    async createProduct(request: Request, response: Response) {
        const input = createProductBody.parse(request.body);
        sendSuccess(response, "Product created", await productService.createProduct(input), 201);
    },

    async updateProduct(request: Request, response: Response) {
        const { id } = productIdParams.parse(request.params);
        const input = updateProductBody.parse(request.body);
        sendSuccess(response, "Product updated", await productService.updateProduct(id, input));
    },

    async deleteProduct(request: Request, response: Response) {
        const { id } = productIdParams.parse(request.params);
        await productService.deleteProduct(id);
        sendSuccess(response, "Product deleted", null);
    },

    async listSupplierProducts(request: Request, response: Response) {
        const query = supplierProductListQuery.parse(request.query);
        const result = await productService.listSupplierProducts(query);
        sendPaginated(response, "Supplier products retrieved", result.items, result.pagination);
    },

    async getSupplierProduct(request: Request, response: Response) {
        const { id } = supplierProductIdParams.parse(request.params);
        sendSuccess(response, "Supplier product retrieved", await productService.getSupplierProduct(id));
    },

    async createSupplierProduct(request: Request, response: Response) {
        const input = createSupplierProductBody.parse(request.body);
        sendSuccess(response, "Supplier product created", await productService.createSupplierProduct(input), 201);
    },

    async updateSupplierProduct(request: Request, response: Response) {
        const { id } = supplierProductIdParams.parse(request.params);
        const input = updateSupplierProductBody.parse(request.body);
        sendSuccess(response, "Supplier product updated", await productService.updateSupplierProduct(id, input));
    },

    async deleteSupplierProduct(request: Request, response: Response) {
        const { id } = supplierProductIdParams.parse(request.params);
        await productService.deleteSupplierProduct(id);
        sendSuccess(response, "Supplier product deleted", null);
    },

    async createProductImage(request: Request, response: Response) {
        const { id } = supplierProductIdParams.parse(request.params);
        const input = createProductImageBody.parse(request.body);
        sendSuccess(response, "Product image created", await productService.addProductImage(id, input), 201);
    },

    async deleteProductImage(request: Request, response: Response) {
        const { id, imageId } = productImageParams.parse(request.params);
        await productService.deleteProductImage(id, imageId);
        sendSuccess(response, "Product image deleted", null);
    },

    async updateInventory(request: Request, response: Response) {
        const { id } = supplierProductIdParams.parse(request.params);
        const input = updateInventoryBody.parse(request.body);
        sendSuccess(response, "Inventory updated", await productService.updateInventory(id, input));
    },

    async getBatchProducts(request: Request, response: Response) {
        const { ids } = batchProductsBody.parse(request.body);
        sendSuccess(response, "Products retrieved", await productService.getBatchProducts(ids));
    },

    async deductStock(request: Request, response: Response) {
        const { items } = stockItemsBody.parse(request.body);
        await productService.deductStock(items);
        sendSuccess(response, "Stock deducted", null);
    },

    async restoreStock(request: Request, response: Response) {
        const { items } = stockItemsBody.parse(request.body);
        await productService.restoreStock(items);
        sendSuccess(response, "Stock restored", null);
    },
};

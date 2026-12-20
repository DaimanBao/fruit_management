export interface StockQuantity {
    supplierProductId: string;
    quantity: number;
}

export interface PromotionCalculationInput {
    userId: string;
    voucherCode?: string;
    items: Array<{
        supplierProductId: string;
        unitPrice: number;
        quantity: number;
    }>;
}

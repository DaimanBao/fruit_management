import type { Order, OrderItem } from "../generated/prisma/client";

interface OrderWithItems extends Order {
    items: OrderItem[];
}

function toOrderItemDto(item: OrderItem) {
    return {
        id: item.id,
        supplierProductId: item.supplierProductId,
        productId: item.productId,
        productName: item.productName,
        supplierId: item.supplierId,
        supplierName: item.supplierName,
        sku: item.sku,
        unitName: item.unitName,
        costPrice: item.costPrice.toNumber(),
        price: item.price.toNumber(),
        quantity: item.quantity.toNumber(),
        discountAmount: item.discountAmount.toNumber(),
        subTotal: item.subTotal.toNumber(),
    };
}

export function toOrderDto(order: Order | OrderWithItems) {
    const base = {
        id: order.id,
        orderCode: order.orderCode,
        userId: order.userId,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        shippingAddress: order.shippingAddress,
        note: order.note,
        status: order.status,
        subTotal: order.subTotal.toNumber(),
        productDiscountAmount: order.productDiscountAmount.toNumber(),
        voucherDiscountAmount: order.voucherDiscountAmount.toNumber(),
        voucherId: order.voucherId,
        voucherCode: order.voucherCode,
        shippingFee: order.shippingFee.toNumber(),
        totalAmount: order.totalAmount.toNumber(),
        cancelReason: order.cancelReason,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
        confirmedAt: order.confirmedAt,
        shippedAt: order.shippedAt,
        completedAt: order.completedAt,
        cancelledAt: order.cancelledAt,
    };

    return "items" in order
        ? { ...base, items: order.items.map(toOrderItemDto) }
        : base;
}

export function toOrderListItemDto(order: Order) {
    return toOrderDto(order);
}

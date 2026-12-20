import { Prisma } from "../generated/prisma/client";

export interface ProductLineDiscount {
    originalLineAmount: number;
    discountAmount: number;
    finalLineAmount: number;
}

export function calculateProductLineDiscount(
    unitPrice: number,
    quantity: number,
    discountPercent: number,
): ProductLineDiscount {
    const originalLineAmount = new Prisma.Decimal(unitPrice).mul(quantity);
    const discountAmount = originalLineAmount
        .mul(discountPercent)
        .div(100)
        .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
    return {
        originalLineAmount: originalLineAmount.toNumber(),
        discountAmount: discountAmount.toNumber(),
        finalLineAmount: originalLineAmount.minus(discountAmount).toNumber(),
    };
}

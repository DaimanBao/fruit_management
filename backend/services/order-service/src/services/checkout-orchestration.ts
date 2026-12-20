import type { StockQuantity } from "./order.types";

export interface CheckoutSideEffects {
    deductStock(): Promise<void>;
    reserveVoucher(): Promise<void>;
    createPayment(): Promise<void>;
    removePurchasedCartItems(): Promise<void>;
    cancelPayment(): Promise<void>;
    releaseVoucher(): Promise<void>;
    restoreStock(items: StockQuantity[]): Promise<void>;
    markOrderCancelled(reason: string): Promise<void>;
    onCompensationFailure(step: string, error: unknown): void;
}

async function attemptCompensation(
    step: string,
    operation: () => Promise<void>,
    onFailure: CheckoutSideEffects["onCompensationFailure"],
): Promise<void> {
    try {
        await operation();
    } catch (error) {
        onFailure(step, error);
    }
}

export async function executeCheckoutSideEffects(
    effects: CheckoutSideEffects,
    purchasedItems: StockQuantity[],
    hasVoucher: boolean,
): Promise<void> {
    let stockDeducted = false;
    let voucherReservationAttempted = false;
    let paymentCreationAttempted = false;
    let cancellationReason = "Checkout failed: stock deduction error";

    try {
        await effects.deductStock();
        stockDeducted = true;

        if (hasVoucher) {
            voucherReservationAttempted = true;
            cancellationReason = "Checkout failed: voucher reservation error";
            await effects.reserveVoucher();
        }

        paymentCreationAttempted = true;
        cancellationReason = "Checkout failed: payment creation error";
        await effects.createPayment();
        cancellationReason = "Checkout failed: cart cleanup error";
        await effects.removePurchasedCartItems();
    } catch (error) {
        if (paymentCreationAttempted) {
            await attemptCompensation("payment-cancel", effects.cancelPayment, effects.onCompensationFailure);
        }
        if (voucherReservationAttempted) {
            await attemptCompensation("voucher-release", effects.releaseVoucher, effects.onCompensationFailure);
        }
        if (stockDeducted) {
            await attemptCompensation(
                "stock-restore",
                () => effects.restoreStock(purchasedItems),
                effects.onCompensationFailure,
            );
        }
        await attemptCompensation(
            "order-cancel",
            () => effects.markOrderCancelled(cancellationReason),
            effects.onCompensationFailure,
        );
        throw error;
    }
}

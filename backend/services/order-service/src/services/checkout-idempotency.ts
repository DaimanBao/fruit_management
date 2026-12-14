import { AppError } from "@fruit-management/shared";

interface InFlightCheckout<Result> {
    state: "in-flight";
    promise: Promise<Result>;
}

interface CompletedCheckout<Result> {
    state: "completed";
    expiresAt: number;
    result: Result;
}

type CheckoutEntry<Result> = InFlightCheckout<Result> | CompletedCheckout<Result>;

const CHECKOUT_IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export class CheckoutIdempotency<Result> {
    private readonly entries = new Map<string, CheckoutEntry<Result>>();

    constructor(
        private readonly ttlMs = CHECKOUT_IDEMPOTENCY_TTL_MS,
        private readonly now: () => number = Date.now,
    ) {}

    async execute(userId: string, idempotencyKey: string, operation: () => Promise<Result>): Promise<Result> {
        const now = this.now();
        this.removeExpiredEntries(now);

        const scopedKey = JSON.stringify([userId, idempotencyKey]);
        const existingEntry = this.entries.get(scopedKey);
        if (existingEntry?.state === "in-flight") {
            throw new AppError(409, "DUPLICATE_REQUEST", "Order checkout is already in progress");
        }
        if (existingEntry?.state === "completed") {
            return existingEntry.result;
        }

        const entry: InFlightCheckout<Result> = {
            state: "in-flight",
            promise: Promise.resolve().then(operation),
        };
        this.entries.set(scopedKey, entry);

        try {
            const result = await entry.promise;
            if (this.entries.get(scopedKey) === entry) {
                this.entries.set(scopedKey, {
                    state: "completed",
                    expiresAt: this.now() + this.ttlMs,
                    result,
                });
            }
            return result;
        } catch (error) {
            if (this.entries.get(scopedKey) === entry) this.entries.delete(scopedKey);
            throw error;
        }
    }

    private removeExpiredEntries(now: number): void {
        for (const [key, entry] of this.entries) {
            if (entry.state === "completed" && entry.expiresAt <= now) this.entries.delete(key);
        }
    }
}

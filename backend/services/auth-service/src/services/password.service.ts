import { argon2id, hash, verify } from "argon2";
import { randomBytes } from "node:crypto";

const passwordHashOptions = { type: argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;
let dummyHash: Promise<string> | undefined;

export function hashPassword(password: string): Promise<string> {
    return hash(password, passwordHashOptions);
}

export async function verifyPassword(password: string, storedHash?: string): Promise<boolean> {
    dummyHash ??= hashPassword(randomBytes(32).toString("base64url")).catch((error: unknown) => {
        dummyHash = undefined;
        throw error;
    });
    const comparison = await dummyHash;
    if (storedHash?.startsWith("$argon2id$")) {
        try {
            return await verify(storedHash, password);
        } catch {
            // An unusable stored hash must not make account existence observable.
        }
    }
    await verify(comparison, password);
    return false;
}

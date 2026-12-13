export interface PrismaKnownRequestError extends Error {
    code: string;
    clientVersion: string;
}

export function hasPrismaErrorCode(error: unknown, code: string): error is PrismaKnownRequestError {
    return error instanceof Error &&
        error.name === "PrismaClientKnownRequestError" &&
        "code" in error && error.code === code &&
        "clientVersion" in error && typeof error.clientVersion === "string";
}

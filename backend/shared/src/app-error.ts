export class AppError extends Error {
    // The message is part of the public API response.
    constructor(
        public readonly statusCode: number,
        public readonly errorCode: string,
        message: string,
    ) {
        super(message);
        this.name = "AppError";
    }
}

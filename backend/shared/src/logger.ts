import pino from "pino";

const defaultLevels = { development: "debug", test: "warn", production: "info" } as const;

interface LoggerOptions {
    service: string;
    environment: keyof typeof defaultLevels;
    level?: pino.LevelWithSilent;
}

export function createLogger({ service, environment, level }: LoggerOptions): pino.Logger {
    return pino({
        base: { service },
        level: level ?? defaultLevels[environment],
    });
}

import { z } from "zod";

export const trimmedProfileText = z.string().trim().regex(/^[^\0]*$/);
// PostgreSQL varchar limits count Unicode code points rather than UTF-16 code units.
export const displayNameSchema = trimmedProfileText.min(1).refine((name) => [...name].length <= 100);
export const phoneSchema = z.string().max(20).regex(/^\+[1-9][0-9]{1,14}$/);

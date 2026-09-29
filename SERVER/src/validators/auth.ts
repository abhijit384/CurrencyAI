import { z } from 'zod';
export const signupSchema = z.object({ name: z.string().trim().min(2).max(80), email: z.email().transform((v) => v.toLowerCase()), password: z.string().min(8).max(128) });
export const loginSchema = z.object({ email: z.email().transform((v) => v.toLowerCase()), password: z.string().min(1).max(128) });

import 'dotenv/config';
import { z } from 'zod';
const schema = z.object({ PORT: z.coerce.number().int().positive().default(5000), NODE_ENV: z.enum(['development', 'test', 'production']).default('development'), AUTH_SECRET: z.string().min(32).default('development-only-secret-change-me-123456'), GEMINI_API_KEY: z.string().optional(), GEMINI_MODEL: z.string().default('gemini-2.5-flash'), DATABASE_URL: z.string().default('./data/currencyai.sqlite') });
export const env = schema.parse(process.env);

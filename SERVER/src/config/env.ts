import 'dotenv/config';
import { z } from 'zod';
const optionalString = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().optional(),
);
const schema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  HOST: z.string().default('0.0.0.0'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  AUTH_SECRET: z.string().min(32).default('development-only-secret-change-me-123456'),
  AI_PROVIDER_PRIMARY: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.literal('gemini').optional(),
  ),
  AI_PROVIDER_SECONDARY: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.literal('groq').optional(),
  ),
  AI_PROVIDER_TERTIARY: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.literal('openrouter').optional(),
  ),
  AI_CLOUD_TIMEOUT_MS: z.coerce.number().int().min(100).max(45000).default(30000),
  GROQ_API_KEY: optionalString,
  GROQ_MODEL: optionalString,
  AI_SECURITY_PROVIDER: z.enum(['gemini', 'openrouter']).optional(),
  OPENROUTER_API_KEY: optionalString,
  OPENROUTER_MODEL: optionalString,
  GEMINI_API_KEY: optionalString,
  GEMINI_MODEL: optionalString,
  // Full Flash only; fallback shares the original two-attempt budget.
  GEMINI_SECURITY_MODEL: optionalString,
  GEMINI_FALLBACK_MODEL: optionalString,
  DATABASE_URL: z.string().default('./data/currencyai.sqlite'),
  SMTP_HOST: optionalString,
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z.stringbool().default(false),
  SMTP_USER: optionalString,
  SMTP_PASS: optionalString,
  EMAIL_FROM: optionalString,
  EMAIL_FROM_NAME: z.string().default('CurrencyAI'),
  EMAIL_PROVIDER: z.enum(['smtp', 'brevo']).optional(),
  BREVO_API_KEY: optionalString,
  GOOGLE_OAUTH_CLIENT_ID: optionalString,
  GOOGLE_OAUTH_CLIENT_SECRET: optionalString,
  GOOGLE_OAUTH_REDIRECT_URI: optionalString,
  MICROSOFT_OAUTH_CLIENT_ID: optionalString,
  MICROSOFT_OAUTH_CLIENT_SECRET: optionalString,
  MICROSOFT_OAUTH_TENANT: z.string().default('common'),
  MICROSOFT_OAUTH_REDIRECT_URI: optionalString,
  CORS_ORIGINS: z.string().default(''),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
});
export function parseEnvironment(input: Record<string, unknown>) {
  const result = schema.safeParse(input);
  if (!result.success)
    throw new Error(
      'Invalid environment variable(s): ' +
        result.error.issues.map((i) => i.path.join('.')).join(', '),
    );
  const config = result.data;
  for (const name of ['GEMINI_MODEL', 'GEMINI_SECURITY_MODEL', 'GEMINI_FALLBACK_MODEL'] as const) {
    const model = config[name];
    if (model && !/^gemini-\d+(?:\.\d+)?-flash$/.test(model))
      throw new Error('Invalid full Flash model configuration: ' + name);
  }
  if (config.GEMINI_FALLBACK_MODEL && config.GEMINI_FALLBACK_MODEL !== 'gemini-3.5-flash')
    throw new Error('GEMINI_FALLBACK_MODEL must be the validated full Flash fallback');
  if (config.OPENROUTER_MODEL && !/^[a-zA-Z0-9_\-./:]+$/.test(config.OPENROUTER_MODEL))
    throw new Error('Invalid OpenRouter model configuration: OPENROUTER_MODEL');
  const ordered = config.AI_PROVIDER_PRIMARY !== undefined || config.NODE_ENV === 'production';
  if (config.GROQ_MODEL && config.GROQ_MODEL !== 'qwen/qwen3.8-27b')
    throw new Error('Invalid validated vision model: GROQ_MODEL');
  if (
    ordered &&
    config.OPENROUTER_MODEL &&
    config.OPENROUTER_MODEL !== 'dots-studio/dots-3-note-preview:free'
  )
    throw new Error('Ordered failover requires the fixed free OPENROUTER_MODEL');
  if (
    config.AI_PROVIDER_PRIMARY &&
    ((config.GEMINI_MODEL && config.GEMINI_MODEL !== 'gemini-3.6-flash') ||
      (config.GEMINI_SECURITY_MODEL && config.GEMINI_SECURITY_MODEL !== 'gemini-3.6-flash'))
  )
    throw new Error('Ordered failover requires gemini-3.6-flash');
  const origins = config.CORS_ORIGINS.split(',')
    .map((v) => v.trim())
    .filter(Boolean);
  for (const origin of origins) {
    let url: URL;
    try {
      url = new URL(origin);
    } catch {
      throw new Error('CORS_ORIGINS must contain exact origins');
    }
    if (
      url.origin !== origin ||
      url.username ||
      url.password ||
      !['http:', 'https:'].includes(url.protocol)
    )
      throw new Error('CORS_ORIGINS must contain exact HTTP(S) origins');
    if (
      config.NODE_ENV === 'production' &&
      (url.protocol !== 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    )
      throw new Error('Production CORS_ORIGINS must contain public HTTPS origins');
  }
  if (config.NODE_ENV === 'production') {
    if (!input.AUTH_SECRET || config.AUTH_SECRET === 'development-only-secret-change-me-123456')
      throw new Error('Production requires a private AUTH_SECRET');
    if (!/^postgres(ql)?:\/\//.test(config.DATABASE_URL))
      throw new Error('Production requires PostgreSQL DATABASE_URL');
    let url: URL;
    try {
      url = new URL(config.DATABASE_URL);
    } catch {
      throw new Error('Invalid DATABASE_URL');
    }
    if (!['require', 'verify-ca', 'verify-full'].includes(url.searchParams.get('sslmode') ?? ''))
      throw new Error('Production DATABASE_URL requires TLS sslmode');
    if (
      (config.EMAIL_PROVIDER ?? 'brevo') !== 'brevo' ||
      !config.BREVO_API_KEY ||
      !config.EMAIL_FROM ||
      !z.email().safeParse(config.EMAIL_FROM).success
    )
      throw new Error('Production requires Brevo and a verified EMAIL_FROM address');
    const provider =
      config.AI_PROVIDER_PRIMARY ??
      config.AI_SECURITY_PROVIDER ??
      (config.OPENROUTER_API_KEY ? 'openrouter' : 'gemini');
    if (provider === 'openrouter') {
      if (!config.OPENROUTER_API_KEY)
        throw new Error(
          'Production requires OPENROUTER_API_KEY when AI_SECURITY_PROVIDER is openrouter',
        );
    } else {
      if (!config.GEMINI_API_KEY || !config.GEMINI_MODEL)
        throw new Error('Production requires GEMINI_API_KEY and the existing GEMINI_MODEL');
    }
    if (config.HOST !== '0.0.0.0') throw new Error('Production HOST must be 0.0.0.0');
  }
  return config;
}
export const env = parseEnvironment(process.env);

export function orderedProvidersEnabled(): boolean {
  // Isolated legacy transport tests vary env.NODE_ENV to test cache behavior.
  // Real processes always use the ordered manager; failover tests explicitly opt in.
  return env.AI_PROVIDER_PRIMARY !== undefined || process.env.NODE_ENV !== 'test';
}
export function getActiveSecurityProvider(): 'openrouter' | 'gemini' {
  if (orderedProvidersEnabled()) return 'gemini';
  if (env.AI_SECURITY_PROVIDER) return env.AI_SECURITY_PROVIDER;
  if (env.NODE_ENV !== 'test' && env.OPENROUTER_API_KEY) return 'openrouter';
  return 'gemini';
}

export function getActiveSecurityModel(): string {
  if (orderedProvidersEnabled()) return 'gemini-3.6-flash';
  const provider = getActiveSecurityProvider();
  if (provider === 'openrouter') return env.OPENROUTER_MODEL ?? 'UNCONFIGURED';
  return env.GEMINI_SECURITY_MODEL ?? env.GEMINI_MODEL ?? 'gemini-3.6-flash';
}

export const getGeminiSecurityModel = () => getActiveSecurityModel();

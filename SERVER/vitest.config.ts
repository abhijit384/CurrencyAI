import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    environment: 'node',
    testTimeout: 30000,
    exclude: ['dist/**', 'node_modules/**'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: ':memory:',
      AUTH_SECRET: 'test-secret-with-more-than-32-characters',
      // Never inherit a developer's real SMTP or AI credentials during tests.
      BREVO_API_KEY: '',
      OPENROUTER_API_KEY: '',
      GEMINI_API_KEY: '',
      GROQ_API_KEY: '',
      AI_PROVIDER_PRIMARY: '',
      AI_PROVIDER_SECONDARY: '',
      AI_PROVIDER_TERTIARY: '',
      AI_SECURITY_PROVIDER: 'gemini',
      EMAIL_PROVIDER: 'smtp',
      CORS_ORIGINS: '',
      TRUST_PROXY_HOPS: '0',
      SMTP_HOST: '',
      SMTP_USER: '',
      SMTP_PASS: '',
      EMAIL_FROM: '',
      GOOGLE_OAUTH_CLIENT_ID: '',
      GOOGLE_OAUTH_CLIENT_SECRET: '',
      MICROSOFT_OAUTH_CLIENT_ID: '',
      MICROSOFT_OAUTH_CLIENT_SECRET: '',
    },
  },
});

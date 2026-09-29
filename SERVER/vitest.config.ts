import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { environment: 'node', exclude: ['dist/**', 'node_modules/**'], env: { NODE_ENV: 'test', DATABASE_URL: ':memory:', AUTH_SECRET: 'test-secret-with-more-than-32-characters' } } });

import { createApp } from './app/createApp.js';
import { database } from './config/database.js';
import { env } from './config/env.js';

console.log('[CurrencyAI Server] bootstrap-start');

process.on('uncaughtException', (error) => {
  console.error('[CurrencyAI Server] uncaughtException', { category: error.name });
  process.exit(1);
});

process.on('unhandledRejection', () => {
  console.error('[CurrencyAI Server] unhandledRejection');
  process.exit(1);
});

process.on('beforeExit', (code) => {
  console.log('[CurrencyAI Server] process-beforeExit', { code });
});

process.on('exit', (code) => {
  console.log('[CurrencyAI Server] process-exit', { code });
});

const app = createApp();
const host = env.HOST || '0.0.0.0';
const port = env.PORT;

const server = app.listen(port, host, () => {
  console.log(`CurrencyAI API listening on ${host}:${port}`);
  console.log('[CurrencyAI Server] listening', { host, port });
});

server.on('error', (error) => {
  console.error('[CurrencyAI Server] server-error', { category: (error as NodeJS.ErrnoException).code ?? 'LISTEN_FAILED' });
  process.exitCode = 1;
});

server.on('close', () => {
  console.log('[CurrencyAI Server] server-close');
});

const handleShutdown = (signal: string) => {
  console.log(`[CurrencyAI Server] received ${signal}, gracefully shutting down...`);
  server.close(async () => {
    await database.close();
    process.exit(0);
  });
};

process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('SIGTERM', () => handleShutdown('SIGTERM'));

export { app, server };

import { createApp } from './app/createApp.js'; import { env } from './config/env.js';
createApp().listen(env.PORT, '0.0.0.0', () => console.log(`CurrencyAI API listening on port ${env.PORT}`));

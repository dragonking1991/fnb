import 'reflect-metadata';
import { createApp } from './bootstrap.js';
import { loadConfig } from './config/config.js';

const config = loadConfig();
const app = await createApp(config);
await app.listen({ host: config.HOST, port: config.PORT });

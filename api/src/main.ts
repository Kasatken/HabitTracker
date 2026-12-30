import { config } from './config.js';
import { createApp } from './create-app.js';

const app = await createApp();
await app.listen(config.PORT, config.HOST);

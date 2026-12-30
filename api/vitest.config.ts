import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: './test/start-database.ts',
    env: {
      NODE_ENV: 'test',
      APP_URL: 'https://tracker.test',
      DATABASE_URL: 'mysql://root@127.0.0.1:33069/tracker',
    },
  },
});

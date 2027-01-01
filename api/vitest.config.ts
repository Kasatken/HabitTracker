import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: './test/start-database.ts',
    env: {
      NODE_ENV: 'test',
      APP_URL: 'https://tracker.test',
      BOT_SECRET: 'secret-for-tests-only-0000000000000',
      SECRET_KEY: 'key-for-tests-only-0000000000000000',
      OPENROUTER_API_KEY: 'test-key',
      OBSIDIAN_DIR: join(tmpdir(), `tracker-vault-${process.pid}`),
      DATABASE_URL: 'mysql://root@127.0.0.1:33069/tracker',
    },
  },
});

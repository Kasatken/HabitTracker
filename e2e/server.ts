import { execFileSync, spawn } from 'node:child_process';
import { join } from 'node:path';
import { createDB } from 'mysql-memory-server';

/** Собранное приложение с чистой временной базой. */

const env = {
  ...process.env,
  NODE_ENV: 'production',
  PORT: '3100',
  APP_URL: 'http://localhost:3100',
  BOT_SECRET: 'secret-for-browser-tests-00000000000',
  SECRET_KEY: 'key-for-browser-tests-00000000000000',
  DATABASE_URL: 'mysql://root@127.0.0.1:33070/tracker',
};
const api = join(import.meta.dirname, '../api');

const database = await createDB({
  version: '8.4.x',
  port: 33070,
  dbName: 'tracker',
});
execFileSync('npx', ['prisma', 'migrate', 'deploy'], { cwd: api, env });
const server = spawn('node', ['dist/main.js'], {
  cwd: api,
  env,
  stdio: 'inherit',
});

process.on('SIGTERM', () => server.kill('SIGTERM'));
server.on('exit', () => {
  void database.stop().then(() => process.exit());
});

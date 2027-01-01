import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { createDB } from 'mysql-memory-server';

/** Запускает для разработки всё сразу: временную базу, миграции, сервер и сайт. */

const root = join(import.meta.dirname, '..');
const environment = {
  ...process.env,
  NODE_ENV: 'development',
  // Сюда Vite перенаправляет запросы к API.
  PORT: '3000',
  APP_URL: 'http://localhost:5173',
  DATABASE_URL: 'mysql://root@127.0.0.1:3307/tracker',
  DEV_LOGIN: 'dev@localhost',
  BOT_SECRET: 'secret-for-development-only-000000',
  SECRET_KEY: 'key-for-development-only-0000000000',
  TRACKER_URL: 'http://127.0.0.1:3000',
};

const database = await createDB({
  version: '8.4.x',
  port: 3307,
  dbName: 'tracker',
});
execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
  cwd: join(root, 'api'),
  env: environment,
  stdio: 'inherit',
});

const programs = [
  start('api', 'npm', ['run', 'dev']),
  start('web', 'npm', ['run', 'dev']),
];
// Бот подключается, если задан токен тестового бота и установлен Go.
if (process.env.TELEGRAM_TOKEN) programs.push(start('bot', 'go', ['run', '.']));
let isStopping = false;

function start(folder: string, command: string, args: string[]): ChildProcess {
  const program = spawn(command, args, {
    cwd: join(root, folder),
    env: environment,
    stdio: 'inherit',
  });
  program.on('exit', () => void stop());
  return program;
}

async function stop() {
  if (isStopping) return;
  isStopping = true;
  const running = programs.filter(
    ({ exitCode, signalCode }) => exitCode === null && signalCode === null,
  );
  const exits = running.map((program) => once(program, 'exit'));
  running.forEach((program) => program.kill('SIGTERM'));
  await Promise.all(exits);
  await database.stop();
  process.exit();
}

process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());

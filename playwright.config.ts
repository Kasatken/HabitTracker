import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  // На GitHub название упавшего сценария видно прямо на странице запуска.
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  webServer: {
    command: 'node e2e/server.ts',
    url: 'http://localhost:3100/api/health',
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
  use: {
    baseURL: 'http://localhost:3100',
    timezoneId: 'Europe/Moscow',
    // Включён только в сценарии про работу без сети, остальным он помешал бы.
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'телефон', use: devices['Pixel 7'] },
    { name: 'компьютер', use: devices['Desktop Chrome'] },
  ],
});

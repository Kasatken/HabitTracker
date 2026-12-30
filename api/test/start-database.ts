import { execFileSync } from 'node:child_process';
import { createDB } from 'mysql-memory-server';
import type { TestProject } from 'vitest/node';

/** Поднимает чистую базу на время тестов, после них она исчезает. */
export default async function setup(project: TestProject) {
  const databaseUrl = project.config.env.DATABASE_URL!;
  const { port, pathname } = new URL(databaseUrl);
  const database = await createDB({
    version: '8.4.x',
    port: Number(port),
    dbName: pathname.slice(1),
  });

  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
  return () => database.stop();
}

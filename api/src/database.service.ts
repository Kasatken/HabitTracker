import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { config } from './config.js';
import { Prisma, PrismaClient } from './generated/prisma/client.js';

/** Подключение к базе или открытая транзакция. */
export type Database = Prisma.TransactionClient;

@Injectable()
export class DatabaseService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super({
      // Драйвер подходит и для MySQL, и для MariaDB.
      adapter: new PrismaMariaDb(config.DATABASE_URL),
      transactionOptions: { isolationLevel: 'ReadCommitted' },
    });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

/** Пускает к данным пользователя только один изменяющий запрос за раз. */
export async function lockUser(database: Database, userId: string) {
  await database.$queryRaw`SELECT id FROM User WHERE id = ${userId} FOR UPDATE`;
}

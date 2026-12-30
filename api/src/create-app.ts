import { join } from 'node:path';
import compress from '@fastify/compress';
import helmet from '@fastify/helmet';
import serveStatic from '@fastify/static';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { AppModule } from './app.module.js';
import { config } from './config.js';

const MAX_BODY_BYTES = 16 * 1024;
const WEBSITE_FOLDER = join(import.meta.dirname, '../../web/dist');

export async function createApp(): Promise<NestFastifyApplication> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ bodyLimit: MAX_BODY_BYTES }),
    { logger: ['warn', 'error'] },
  );

  app.setGlobalPrefix('api');
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.enableShutdownHooks();
  await app.register(compress);
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        // Анимации меняют стили элементов прямо на странице.
        styleSrc: ["'self'", "'unsafe-inline'"],
        fontSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        frameAncestors: ["'none'"],
      },
    },
  });

  // При разработке сайт раздаёт Vite.
  if (config.NODE_ENV === 'production') await serveWebsite(app);
  return app;
}

async function serveWebsite(app: NestFastifyApplication): Promise<void> {
  await app.register(serveStatic, {
    root: WEBSITE_FOLDER,
    wildcard: false,
    cacheControl: false,
    setHeaders(response, path) {
      // В именах файлов из assets есть хеш, поэтому кешировать их можно навсегда.
      const isHashed = path.includes('/assets/');
      response.header(
        'cache-control',
        isHashed ? 'public, max-age=31536000, immutable' : 'no-cache',
      );
    },
  });
  // Остальными адресами управляет сам сайт.
  app
    .getHttpAdapter()
    .getInstance()
    .get('/*', (_request, reply) => reply.sendFile('index.html'));
}

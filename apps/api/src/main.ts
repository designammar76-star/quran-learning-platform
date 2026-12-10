import 'dotenv/config';
import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import type { CorsOptions } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  const allowedOrigins = (process.env.CORS_ORIGINS ?? 'http://localhost:8081')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(helmet());

  const corsOptions: CorsOptions = {
    origin: (origin, callback) => {
      // Native mobile and server-to-server clients may omit Origin.
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(
        new Error('Origin is not allowed by CORS policy'),
        false,
      );
    },
    credentials: true,
  };

  app.enableCors(corsOptions);

  app.setGlobalPrefix(process.env.API_PREFIX?.replace(/^\\/+/, '') || 'api/v1');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );

  app.enableShutdownHooks();

  const port = Number(process.env.API_PORT ?? 4000);
  // Container platforms and reverse proxies need the production API to bind
  // to a non-loopback interface. Keep localhost as the development default.
  const host = process.env.API_HOST?.trim() ||
    (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');

  await app.listen(port, host);
}

void bootstrap();

import { Global, Module } from '@nestjs/common';
import { Pool } from 'pg';
import { DATABASE_POOL, DATABASE_WORKER_POOL } from './database.constants';
import { DatabaseService } from './database.service';

function createPool(
  environmentVariable: string,
  applicationName: string,
  requiredInProduction: boolean,
): Pool | null {
  const connectionString = process.env[environmentVariable]?.trim();
  if (!connectionString) {
    if (requiredInProduction && process.env.NODE_ENV === 'production') {
      throw new Error(environmentVariable + ' is required when NODE_ENV=production.');
    }
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error(environmentVariable + ' is not a valid PostgreSQL connection URL.');
  }
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
    throw new Error(environmentVariable + ' must use the postgres or postgresql protocol.');
  }

  return new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    application_name: applicationName,
  });
}

@Global()
@Module({
  providers: [
    {
      provide: DATABASE_POOL,
      useFactory: (): Pool | null =>
        createPool('DATABASE_URL', 'hifzroom-api', true),
    },
    {
      provide: DATABASE_WORKER_POOL,
      useFactory: (): Pool | null =>
        createPool('WORKER_DATABASE_URL', 'hifzroom-audio-worker', false),
    },
    DatabaseService,
  ],
  exports: [DatabaseService],
})
export class DatabaseModule {}

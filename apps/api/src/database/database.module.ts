import { Global, Module } from '@nestjs/common';
import { Pool } from 'pg';
import { DATABASE_POOL } from './database.constants';
import { DatabaseService } from './database.service';

@Global()
@Module({
  providers: [{
    provide: DATABASE_POOL,
    useFactory: (): Pool | null => {
      const connectionString = process.env.DATABASE_URL?.trim();
      if (!connectionString) {
        if (process.env.NODE_ENV === 'production') {
          throw new Error('DATABASE_URL is required when NODE_ENV=production.');
        }
        return null;
      }
      let parsed: URL;
      try { parsed = new URL(connectionString); }
      catch { throw new Error('DATABASE_URL is not a valid PostgreSQL connection URL.'); }
      if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
        throw new Error('DATABASE_URL must use the postgres or postgresql protocol.');
      }
      return new Pool({
        connectionString,
        max: 10,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 5_000,
        application_name: 'quran-learning-api',
      });
    },
  }, DatabaseService],
  exports: [DatabaseService],
})
export class DatabaseModule {}

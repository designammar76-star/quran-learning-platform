import { Inject, Injectable, Logger, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { Pool } from 'pg';
import { DATABASE_POOL } from './database.constants';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  constructor(@Inject(DATABASE_POOL) private readonly pool: Pool | null) {}

  async query<Row extends QueryResultRow>(statement: string, values: unknown[] = []): Promise<Row[]> {
    if (!this.pool) {
      throw new ServiceUnavailableException({
        code: 'DATABASE_NOT_CONFIGURED',
        message: 'The platform database is not configured.',
      });
    }
    try {
      const result = await this.pool.query<Row>(statement, values as never[]);
      return result.rows;
    } catch {
      this.logger.warn('A database query failed.');
      throw new ServiceUnavailableException({
        code: 'DATABASE_UNAVAILABLE',
        message: 'The platform database is temporarily unavailable.',
      });
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) await this.pool.end();
  }
}

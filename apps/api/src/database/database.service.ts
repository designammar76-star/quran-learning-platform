import {
  HttpException,
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { PoolClient, QueryResultRow } from 'pg';
import { Pool } from 'pg';
import { DATABASE_POOL } from './database.constants';

export interface DatabaseTransaction {
  query<Row extends QueryResultRow>(statement: string, values?: unknown[]): Promise<Row[]>;
}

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

  async transaction<Result>(
    operation: (transaction: DatabaseTransaction) => Promise<Result>,
  ): Promise<Result> {
    if (!this.pool) {
      throw new ServiceUnavailableException({
        code: 'DATABASE_NOT_CONFIGURED',
        message: 'The platform database is not configured.',
      });
    }

    let client: PoolClient | undefined;
    try {
      client = await this.pool.connect();
      await client.query('BEGIN');

      const transaction: DatabaseTransaction = {
        query: async <Row extends QueryResultRow>(
          statement: string,
          values: unknown[] = [],
        ): Promise<Row[]> => {
          const result = await client!.query<Row>(statement, values as never[]);
          return result.rows;
        },
      };

      const result = await operation(transaction);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      if (client) await client.query('ROLLBACK').catch(() => undefined);
      if (error instanceof HttpException) throw error;
      this.logger.warn('A database transaction failed.');
      throw new ServiceUnavailableException({
        code: 'DATABASE_UNAVAILABLE',
        message: 'The platform database is temporarily unavailable.',
      });
    } finally {
      client?.release();
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) await this.pool.end();
  }
}

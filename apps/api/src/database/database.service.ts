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
import { DATABASE_POOL, DATABASE_WORKER_POOL } from './database.constants';

export interface DatabaseTransaction {
  query<Row extends QueryResultRow>(statement: string, values?: unknown[]): Promise<Row[]>;
}

const SUPABASE_SUBJECT_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type DatabaseRole = 'hifzroom_runtime' | 'hifzroom_worker';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);

  constructor(
    @Inject(DATABASE_POOL) private readonly pool: Pool | null,
    @Inject(DATABASE_WORKER_POOL) private readonly workerPool: Pool | null,
  ) {
    this.observeIdlePoolErrors(this.pool, 'API');
    this.observeIdlePoolErrors(this.workerPool, 'worker');
  }

  private observeIdlePoolErrors(pool: Pool | null, poolName: 'API' | 'worker'): void {
    pool?.on('error', () => {
      // Do not log raw driver errors because they may contain internal connection details.
      this.logger.error(`${poolName} PostgreSQL pool reported an idle-client error.`);
    });
  }

  private observeCheckedOutClientErrors(client: PoolClient, role: DatabaseRole): () => void {
    const poolName = role === 'hifzroom_worker' ? 'worker' : 'API';
    const listener = (): void => {
      // Keep checked-out connection diagnostics sanitized as well.
      this.logger.error(`${poolName} PostgreSQL client reported a connection error.`);
    };

    client.on('error', listener);
    return () => client.removeListener('error', listener);
  }

  async query<Row extends QueryResultRow>(
    statement: string,
    values: unknown[],
    verifiedSupabaseSubject: string,
  ): Promise<Row[]> {
    return this.transaction(
      (transaction) => transaction.query<Row>(statement, values),
      verifiedSupabaseSubject,
    );
  }

  async transaction<Result>(
    operation: (transaction: DatabaseTransaction) => Promise<Result>,
    verifiedSupabaseSubject: string,
  ): Promise<Result> {
    if (!SUPABASE_SUBJECT_PATTERN.test(verifiedSupabaseSubject)) {
      throw new ServiceUnavailableException({
        code: 'DATABASE_IDENTITY_CONTEXT_INVALID',
        message: 'A verified Supabase identity is required for this database operation.',
      });
    }

    return this.executeTransaction(
      this.pool,
      'hifzroom_runtime',
      operation,
      verifiedSupabaseSubject,
      'DATABASE_NOT_CONFIGURED',
    );
  }

  // Public readiness exposes no application data: it probes only the API
  // connection with SELECT 1 and does not create an actor context.
  async healthCheck(): Promise<void> {
    if (!this.pool) {
      throw new ServiceUnavailableException({
        code: 'DATABASE_NOT_CONFIGURED',
        message: 'The platform database is not configured.',
      });
    }

    try {
      await this.pool.query('SELECT 1');
    } catch {
      this.logger.warn('Database readiness probe failed.');
      throw new ServiceUnavailableException({
        code: 'DATABASE_UNAVAILABLE',
        message: 'The database is temporarily unavailable.',
      });
    }
  }

  async workerTransaction<Result>(
    operation: (transaction: DatabaseTransaction) => Promise<Result>,
  ): Promise<Result> {
    return this.executeTransaction(
      this.workerPool,
      'hifzroom_worker',
      operation,
      null,
      'WORKER_DATABASE_NOT_CONFIGURED',
    );
  }

  private async executeTransaction<Result>(
    pool: Pool | null,
    role: DatabaseRole,
    operation: (transaction: DatabaseTransaction) => Promise<Result>,
    verifiedSupabaseSubject: string | null,
    missingCode: string,
  ): Promise<Result> {
    if (!pool) {
      throw new ServiceUnavailableException({
        code: missingCode,
        message: role === 'hifzroom_worker'
          ? 'The restricted database worker connection is not configured.'
          : 'The platform database is not configured.',
      });
    }

    let client: PoolClient | undefined;
    let removeClientErrorListener: (() => void) | undefined;
    try {
      client = await pool.connect();
      removeClientErrorListener = this.observeCheckedOutClientErrors(client, role);
      await client.query('BEGIN');

      if (role === 'hifzroom_runtime') {
        // SupabaseAuthGuard verifies this subject with Supabase Auth before it
        // reaches this layer. The claim exists only inside this transaction.
        await client.query(
          "SELECT set_config('request.jwt.claims', $1, true)",
          [JSON.stringify({ sub: verifiedSupabaseSubject, role: 'authenticated' })],
        );
      }

      // Each login role can SET ROLE only to its restricted application role.
      await client.query(
        role === 'hifzroom_runtime'
          ? 'SET LOCAL ROLE hifzroom_runtime'
          : 'SET LOCAL ROLE hifzroom_worker',
      );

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
      this.logger.warn(role + ' database transaction failed.');
      throw new ServiceUnavailableException({
        code: role === 'hifzroom_worker' ? 'WORKER_DATABASE_UNAVAILABLE' : 'DATABASE_UNAVAILABLE',
        message: 'The database operation is temporarily unavailable.',
      });
    } finally {
      removeClientErrorListener?.();
      client?.release();
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([this.pool?.end(), this.workerPool?.end()]);
  }
}

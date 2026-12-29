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

async function assertRestrictedLogin(
  pool: Pool,
  expectedLogin: 'hifzroom_api_login' | 'hifzroom_worker_login',
  targetRole: 'hifzroom_runtime' | 'hifzroom_worker',
): Promise<void> {
  const client = await pool.connect();
  try {
    const result = await client.query<{
      login_role: string;
      rolsuper: boolean;
      rolbypassrls: boolean;
      rolinherit: boolean;
      rolcreatedb: boolean;
      rolcreaterole: boolean;
      rolreplication: boolean;
      can_set_target_role: boolean;
    }>(
      [
        'SELECT current_user::text AS login_role, r.rolsuper, r.rolbypassrls,',
        'r.rolinherit, r.rolcreatedb, r.rolcreaterole, r.rolreplication,',
        "pg_has_role(current_user, $1::name, 'MEMBER') AS can_set_target_role",
        'FROM pg_roles r WHERE r.rolname = current_user',
      ].join(' '),
      [targetRole],
    );
    const role = result.rows[0];
    if (
      !role ||
      role.login_role !== expectedLogin ||
      role.rolsuper ||
      role.rolbypassrls ||
      role.rolinherit ||
      role.rolcreatedb ||
      role.rolcreaterole ||
      role.rolreplication ||
      !role.can_set_target_role
    ) {
      throw new Error(
        expectedLogin + ' must be a NOINHERIT, non-superuser, non-BYPASSRLS, non-REPLICATION login with membership in ' + targetRole + '.',
      );
    }
  } finally {
    client.release();
  }
}

async function createProductionPool(
  environmentVariable: string,
  applicationName: string,
  expectedLogin: 'hifzroom_api_login' | 'hifzroom_worker_login',
  targetRole: 'hifzroom_runtime' | 'hifzroom_worker',
  requiredInProduction: boolean,
): Promise<Pool | null> {
  const pool = createPool(environmentVariable, applicationName, requiredInProduction);
  if (!pool || process.env.NODE_ENV !== 'production') return pool;

  try {
    await assertRestrictedLogin(pool, expectedLogin, targetRole);
    return pool;
  } catch (error) {
    await pool.end();
    throw error;
  }
}

@Global()
@Module({
  providers: [
    {
      provide: DATABASE_POOL,
      useFactory: (): Promise<Pool | null> =>
        createProductionPool(
          'DATABASE_URL',
          'hifzroom-api',
          'hifzroom_api_login',
          'hifzroom_runtime',
          true,
        ),
    },
    {
      provide: DATABASE_WORKER_POOL,
      useFactory: (): Promise<Pool | null> =>
        createProductionPool(
          'WORKER_DATABASE_URL',
          'hifzroom-audio-worker',
          'hifzroom_worker_login',
          'hifzroom_worker',
          process.env.AUDIO_UPLOADS_ENABLED === 'true',
        ),
    },
    DatabaseService,
  ],
  exports: [DatabaseService],
})
export class DatabaseModule {}

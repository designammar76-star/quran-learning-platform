import 'dotenv/config';

import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import pg from 'pg';

const { Pool } = pg;
const LOCK_CLASS_ID = 20261207;
const LOCK_OBJECT_ID = 1;

async function discoverMigrations(repositoryRoot) {
  const baselinePath = join(repositoryRoot, 'infra/database/001_initial_schema.sql');
  const migrationDirectory = join(repositoryRoot, 'infra/database/migrations');
  const migrationFiles = (await readdir(migrationDirectory))
    .filter((name) => name.endsWith('.sql'))
    .sort();

  for (const name of migrationFiles) {
    if (!/^\d{3}_[a-z0-9_-]+\.sql$/.test(name)) {
      throw new Error('Migration filenames must use NNN_lowercase-name.sql.');
    }
  }

  return [
    { version: '001_initial_schema', path: baselinePath },
    ...migrationFiles.map((name) => ({
      version: name.replace(/\.sql$/, ''),
      path: join(migrationDirectory, name),
    })),
  ];
}

export async function runMigrations(options = {}) {
  const connectionString = options.connectionString ?? (
    process.env.NODE_ENV === 'production'
      ? process.env.DATABASE_MIGRATION_URL
      : process.env.DATABASE_MIGRATION_URL ?? process.env.DATABASE_URL
  );
  if (!connectionString) {
    throw new Error('DATABASE_MIGRATION_URL is required in production; development/test may use DATABASE_URL.');
  }

  const parsed = new URL(connectionString);
  if (process.env.NODE_ENV === 'production') {
    const runtimeConnection = process.env.DATABASE_URL?.trim();
    if (!process.env.DATABASE_MIGRATION_URL?.trim() || !runtimeConnection) {
      throw new Error('Production migrations require separate DATABASE_MIGRATION_URL and DATABASE_URL values.');
    }
    const runtimeUser = new URL(runtimeConnection).username;
    if (parsed.username === runtimeUser) {
      throw new Error('DATABASE_MIGRATION_URL must use a different database role from the API runtime connection.');
    }
  }
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
    throw new Error('DATABASE_URL must use the postgres or postgresql protocol.');
  }

  const repositoryRoot =
    options.repositoryRoot ??
    resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
  const migrations = await discoverMigrations(repositoryRoot);
  const pool = new Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
    application_name: 'quran-learning-migrations',
  });

  let client;
  let lockAcquired = false;
  const applied = [];
  const skipped = [];

  try {
    client = await pool.connect();
    await client.query('SELECT pg_advisory_lock($1, $2)', [
      LOCK_CLASS_ID,
      LOCK_OBJECT_ID,
    ]);
    lockAcquired = true;

    await client.query([
      'CREATE TABLE IF NOT EXISTS schema_migrations (',
      'version VARCHAR(120) PRIMARY KEY,',
      'checksum CHAR(64) NOT NULL,',
      'applied_at TIMESTAMPTZ NOT NULL DEFAULT now()',
      ')',
    ].join(' '));

    for (const migration of migrations) {
      const sql = await readFile(migration.path, 'utf8');
      const checksum = createHash('sha256').update(sql, 'utf8').digest('hex');

      await client.query('BEGIN');
      try {
        const previous = await client.query(
          'SELECT checksum FROM schema_migrations WHERE version = $1',
          [migration.version],
        );

        if (previous.rows.length > 0) {
          if (previous.rows[0].checksum !== checksum) {
            throw new Error(
              'Applied migration checksum mismatch: ' + migration.version,
            );
          }
          await client.query('COMMIT');
          skipped.push(migration.version);
          continue;
        }

        await client.query(sql);
        await client.query(
          'INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)',
          [migration.version, checksum],
        );
        await client.query('COMMIT');
        applied.push(migration.version);
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
      }
    }

    return { applied, skipped };
  } finally {
    if (client && lockAcquired) {
      await client
        .query('SELECT pg_advisory_unlock($1, $2)', [
          LOCK_CLASS_ID,
          LOCK_OBJECT_ID,
        ])
        .catch(() => undefined);
    }
    client?.release();
    await pool.end();
  }
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : '';
if (invokedPath && import.meta.url === pathToFileURL(invokedPath).href) {
  runMigrations()
    .then(({ applied, skipped }) => {
      console.log(
        'Database migrations complete. Applied: ' +
          (applied.join(', ') || 'none') +
          '; already applied: ' +
          (skipped.join(', ') || 'none') +
          '.',
      );
    })
    .catch((error) => {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String(error.code)
          : 'MIGRATION_FAILURE';
      console.error(
        'Database migration failed (' +
          code +
          '). The active migration transaction was rolled back.',
      );
      process.exitCode = 1;
    });
}

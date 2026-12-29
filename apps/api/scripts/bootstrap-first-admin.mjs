import 'dotenv/config';

import { Pool } from 'pg';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LOCK_CLASS_ID = 20261209;
const LOCK_OBJECT_ID = 1;

function required(environment, name) {
  const value = environment[name]?.trim();
  if (!value) throw new Error(name + ' is required.');
  return value;
}

export function readBootstrapInput(environment = process.env) {
  const databaseUrl = (() => {
    const configured = environment.DATABASE_BOOTSTRAP_URL?.trim()
      || environment.DATABASE_MIGRATION_URL?.trim()
      || (environment.NODE_ENV === 'production' ? '' : environment.DATABASE_URL?.trim());
    if (!configured) {
      throw new Error('DATABASE_MIGRATION_URL (or DATABASE_BOOTSTRAP_URL) is required for production first-admin bootstrap.');
    }
    if (environment.NODE_ENV === 'production') {
      const runtimeUrl = required(environment, 'DATABASE_URL');
      const runtime = new URL(runtimeUrl);
      const bootstrap = new URL(configured);
      if (runtime.username === bootstrap.username) {
        throw new Error('First-admin bootstrap must use a privileged connection different from the API runtime role.');
      }
    }
    return configured;
  })();
  const subject = required(environment, 'BOOTSTRAP_ADMIN_SUPABASE_SUBJECT');
  const displayName = required(environment, 'BOOTSTRAP_ADMIN_DISPLAY_NAME');
  const confirmation = required(environment, 'BOOTSTRAP_ADMIN_CONFIRM');

  if (!UUID_PATTERN.test(subject)) {
    throw new Error('BOOTSTRAP_ADMIN_SUPABASE_SUBJECT must be the UUID of an existing Supabase Auth user.');
  }
  if (displayName.length < 2 || displayName.length > 120 || /[\u0000-\u001f\u007f]/u.test(displayName)) {
    throw new Error('BOOTSTRAP_ADMIN_DISPLAY_NAME must contain 2–120 printable characters.');
  }
  if (confirmation !== 'CREATE_FIRST_ADMIN:' + subject) {
    throw new Error('Explicit confirmation does not match the admin identity UUID.');
  }

  const parsed = new URL(databaseUrl);
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
    throw new Error('The bootstrap database URL must use the postgres or postgresql protocol.');
  }

  return { databaseUrl, subject, displayName };
}

/**
 * One-time operator command. It does not create a Supabase identity, set a password,
 * or expose a public route. The operator must first create and verify the identity
 * in the trusted Supabase project, then provide that Auth UUID out-of-band.
 */
export async function bootstrapFirstAdmin(options = {}) {
  const input = options.input ?? readBootstrapInput(options.environment ?? process.env);
  const pool = options.pool ?? new Pool({
    connectionString: input.databaseUrl,
    max: 1,
    connectionTimeoutMillis: 5000,
    application_name: 'quran-learning-first-admin-bootstrap',
  });

  let client;
  let committed = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    const privileges = await client.query(
      [
        'SELECT (rolsuper OR rolbypassrls) AS can_bypass_rls',
        'FROM pg_roles WHERE rolname = current_user',
      ].join(' '),
    );
    if (!privileges.rows[0]?.can_bypass_rls) {
      throw new Error('First-admin bootstrap requires a privileged migration connection with SUPERUSER or BYPASSRLS.');
    }
    await client.query('SELECT pg_advisory_xact_lock($1, $2)', [
      LOCK_CLASS_ID,
      LOCK_OBJECT_ID,
    ]);

    const admins = await client.query(
      "SELECT id FROM users WHERE role = 'admin' LIMIT 1 FOR UPDATE",
    );
    if (admins.rowCount > 0) {
      throw new Error('A platform administrator already exists; bootstrap is one-time only.');
    }

    const linked = await client.query(
      "SELECT id FROM users WHERE auth_provider = 'supabase' AND auth_subject = $1 LIMIT 1",
      [input.subject],
    );
    if (linked.rowCount > 0) {
      throw new Error('The supplied Supabase identity is already linked to a platform account.');
    }

    const inserted = await client.query(
      [
        'INSERT INTO users (role, status, display_name, auth_provider, auth_subject)',
        "VALUES ('admin', 'active', $1, 'supabase', $2)",
        'RETURNING id::text AS id',
      ].join(' '),
      [input.displayName, input.subject],
    );
    const adminId = inserted.rows[0]?.id;
    if (!adminId) throw new Error('Admin bootstrap insert returned no account ID.');

    await client.query(
      [
        'INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata)',
        "VALUES ($1::uuid, 'platform.admin.bootstrap.created', 'user', $1::uuid,",
        "jsonb_build_object('auth_provider', 'supabase', 'bootstrap', true))",
      ].join(' '),
      [adminId],
    );

    await client.query('COMMIT');
    committed = true;
    return { adminId };
  } catch (error) {
    if (client && !committed) await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client?.release();
    if (!options.pool) await pool.end();
  }
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath && import.meta.url === pathToFileURL(invokedPath).href) {
  bootstrapFirstAdmin()
    .then(({ adminId }) => {
      process.stdout.write('First platform administrator created: ' + adminId + '\n');
    })
    .catch((error) => {
      process.stderr.write('First admin bootstrap refused: ' + String(error?.message ?? error) + '\n');
      process.exitCode = 1;
    });
}

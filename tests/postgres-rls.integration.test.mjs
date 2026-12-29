import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const enabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('PostgreSQL RLS isolates student rows and denies Data API and worker access to platform data', {
  skip: !enabled,
}, async () => {
  const connectionString = process.env.DATABASE_URL;
  assert.ok(connectionString, 'DATABASE_URL is required for the RLS integration test.');
  assert.match(new URL(connectionString).pathname, /test/i, 'Refusing to run against a non-test database.');

  const apiRequire = createRequire(path.join(root, 'apps/api/package.json'));
  const { Pool } = apiRequire('pg');
  const pool = new Pool({ connectionString, max: 4 });
  const subjects = [randomUUID(), randomUUID()];
  const ids = [];
  const audioAssetIds = [];
  let runtimePool;
  let workerPool;
  let temporaryRoleCredentials = false;

  async function expectDenied(client, statement, values = [], message = 'Expected PostgreSQL to deny this operation.') {
    await client.query('SAVEPOINT expected_rls_denial');
    try {
      await assert.rejects(
        client.query(statement, values),
        error => error.code === '42501',
        message,
      );
    } finally {
      await client.query('ROLLBACK TO SAVEPOINT expected_rls_denial');
      await client.query('RELEASE SAVEPOINT expected_rls_denial');
    }
  }

  async function asRole(role, subject, operation) {
    const rolePool = role === 'hifzroom_runtime'
      ? runtimePool
      : role === 'hifzroom_worker'
        ? workerPool
        : pool;
    assert.ok(rolePool, 'The restricted login pool must be initialized before role-specific assertions.');
    const client = await rolePool.connect();
    try {
      await client.query('BEGIN');
      if (subject) {
        await client.query(
          "SELECT set_config('request.jwt.claims', $1, true)",
          [JSON.stringify({ sub: subject, role: 'authenticated' })],
        );
      }
      await client.query('SET LOCAL ROLE ' + role);
      const result = await operation(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  try {
    for (let i = 0; i < subjects.length; i += 1) {
      const user = await pool.query(
        [
          'INSERT INTO users (role, status, display_name, auth_provider, auth_subject)',
          "VALUES ('student', 'active', $1, 'supabase', $2)",
          'RETURNING id::text AS id',
        ].join(' '),
        ['RLS Isolation Student ' + (i + 1), subjects[i]],
      );
      ids.push(user.rows[0].id);
      await pool.query(
        "INSERT INTO student_profiles (user_id, age_band) VALUES ($1::uuid, '10-13')",
        [user.rows[0].id],
      );
    }

    const tableSecurity = await pool.query(
      [
        'SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity',
        'FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace',
        "WHERE n.nspname = 'public' AND c.relname = ANY($1::text[])",
      ].join(' '),
      [[
        'users', 'student_profiles', 'teacher_profiles', 'guardian_consents',
        'classrooms', 'teacher_student_relationships', 'classroom_memberships',
        'conversations', 'conversation_members', 'media_assets', 'messages',
        'quran_surahs', 'journey_stages', 'student_journey_progress',
        'memorization_attempts', 'tasks', 'task_assignments', 'moderation_reports',
        'audit_logs', 'talent_review_requests', 'talent_review_events',
        'talent_review_assessments', 'recitation_audio_assets',
        'recitation_audio_access_events',
      ]],
    );
    assert.equal(tableSecurity.rows.length, 24, 'All application tables must be covered by the RLS migration.');
    assert.ok(tableSecurity.rows.every(row => row.relrowsecurity && row.relforcerowsecurity));

    const retentionIndex = await pool.query(
      [
        "SELECT indexname FROM pg_indexes",
        "WHERE schemaname = 'public' AND indexname = 'recitation_audio_access_retention_idx'",
      ].join(' '),
    );
    assert.equal(retentionIndex.rowCount, 1, 'Expired audio audit scans must have the bounded-retention index.');

    const loginMembership = await pool.query(
      [
        "SELECT pg_has_role('hifzroom_api_login', 'hifzroom_runtime', 'MEMBER') AS api_runtime_member,",
        "pg_has_role('hifzroom_worker_login', 'hifzroom_worker', 'MEMBER') AS worker_role_member",
      ].join(' '),
    );
    assert.deepEqual(loginMembership.rows[0], {
      api_runtime_member: true,
      worker_role_member: true,
    }, 'The two production login roles must be members only of their restricted target roles.');

    // Use genuine restricted login sessions, not SET ROLE on the superuser test connection.
    // Passwords are random, test-scoped, and reset to NOLOGIN during cleanup.
    const runtimePassword = randomUUID();
    const workerPassword = randomUUID();
    temporaryRoleCredentials = true;
    await pool.query("ALTER ROLE hifzroom_api_login LOGIN PASSWORD '" + runtimePassword + "'");
    await pool.query("ALTER ROLE hifzroom_worker_login LOGIN PASSWORD '" + workerPassword + "'");

    const runtimeUrl = new URL(connectionString);
    runtimeUrl.username = 'hifzroom_api_login';
    runtimeUrl.password = runtimePassword;
    const workerUrl = new URL(connectionString);
    workerUrl.username = 'hifzroom_worker_login';
    workerUrl.password = workerPassword;

    runtimePool = new Pool({ connectionString: runtimeUrl.toString(), max: 4 });
    workerPool = new Pool({ connectionString: workerUrl.toString(), max: 2 });

    const loginSessions = await Promise.all([
      runtimePool.query('SELECT session_user::text AS login'),
      workerPool.query('SELECT session_user::text AS login'),
    ]);
    assert.equal(loginSessions[0].rows[0].login, 'hifzroom_api_login');
    assert.equal(loginSessions[1].rows[0].login, 'hifzroom_worker_login');

    const restrictedRoleAttributes = await pool.query(
      [
        'SELECT rolname, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls, rolinherit',
        'FROM pg_roles WHERE rolname = ANY($1::text[]) ORDER BY rolname',
      ].join(' '),
      [['hifzroom_api_login', 'hifzroom_worker_login', 'hifzroom_runtime', 'hifzroom_worker']],
    );
    assert.equal(restrictedRoleAttributes.rows.length, 4, 'All restricted database roles must exist.');
    for (const role of restrictedRoleAttributes.rows) {
      assert.equal(role.rolsuper, false, role.rolname + ' must not be SUPERUSER.');
      assert.equal(role.rolcreatedb, false, role.rolname + ' must not have CREATEDB.');
      assert.equal(role.rolcreaterole, false, role.rolname + ' must not have CREATEROLE.');
      assert.equal(role.rolreplication, false, role.rolname + ' must not have REPLICATION.');
      assert.equal(role.rolbypassrls, false, role.rolname + ' must not have BYPASSRLS.');
      assert.equal(role.rolinherit, false, role.rolname + ' must be NOINHERIT.');
    }

    const schemaCreatePrivileges = await pool.query(
      [
        "SELECT has_schema_privilege('anon', 'public', 'CREATE') AS anon_create,",
        "has_schema_privilege('authenticated', 'public', 'CREATE') AS authenticated_create,",
        "has_schema_privilege('hifzroom_runtime', 'public', 'CREATE') AS runtime_create,",
        "has_schema_privilege('hifzroom_worker', 'public', 'CREATE') AS worker_create",
      ].join(' '),
    );
    assert.deepEqual(schemaCreatePrivileges.rows[0], {
      anon_create: false,
      authenticated_create: false,
      runtime_create: false,
      worker_create: false,
    });

    await asRole('hifzroom_runtime', subjects[0], async client => {
      const context = await client.query(
        'SELECT current_user AS role, private.current_actor_id()::text AS actor_id',
      );
      assert.equal(context.rows[0].role, 'hifzroom_runtime');
      assert.equal(context.rows[0].actor_id, ids[0]);

      const login = await client.query('SELECT session_user::text AS login');
      assert.equal(login.rows[0].login, 'hifzroom_api_login');
      await expectDenied(
        client,
        'SET LOCAL ROLE hifzroom_worker',
        [],
        'The API login must not be able to assume the isolated worker role.',
      );

      await client.query(
        "SELECT set_config('app.actor_id', $1, true)",
        [ids[1]],
      );
      const trustedActor = await client.query(
        'SELECT private.current_actor_id()::text AS actor_id',
      );
      assert.equal(
        trustedActor.rows[0].actor_id,
        ids[0],
        'Legacy app.actor_id must not override the verified transaction identity.',
      );

      await client.query(
        "SELECT set_config('app.audio_audit_retention_purge', 'true', true)",
      );
      await expectDenied(
        client,
        'DELETE FROM public.recitation_audio_access_events WHERE false',
        [],
        'The runtime role must not delete audit events even when the legacy retention GUC is set.',
      );

      await expectDenied(
        client,
        'SELECT private.purge_recitation_audio_access_events($1::integer, $2::integer)',
        [90, 100],
        'The API runtime must not execute the privileged audio audit retention procedure.',
      );
      await expectDenied(
        client,
        "UPDATE public.recitation_audio_access_events SET event_type = event_type WHERE false",
        [],
        'The runtime role must not mutate immutable audio audit events.',
      );

      const visibleUsers = await client.query(
        'SELECT id::text AS id FROM public.users ORDER BY id',
      );
      assert.deepEqual(visibleUsers.rows.map(row => row.id), [ids[0]]);

      const visibleProfiles = await client.query(
        'SELECT user_id::text AS user_id FROM public.student_profiles ORDER BY user_id',
      );
      assert.deepEqual(visibleProfiles.rows.map(row => row.user_id), [ids[0]]);

      await expectDenied(
        client,
        'SELECT auth_subject FROM public.users WHERE id = $1::uuid',
        [ids[0]],
        'The runtime role must not read Supabase subject identifiers.',
      );
      await expectDenied(
        client,
        'SELECT email_normalized FROM public.users WHERE id = $1::uuid',
        [ids[0]],
        'The runtime role must not read normalized email addresses.',
      );

      await expectDenied(
        client,
        'SELECT learning_preferences FROM public.student_profiles WHERE user_id = $1::uuid',
        [ids[0]],
        'The runtime role must not read private student learning preferences.',
      );
      await expectDenied(
        client,
        'SELECT verification_notes_private FROM public.teacher_profiles WHERE user_id = $1::uuid',
        [ids[0]],
        'The runtime role must not read private teacher verification notes.',
      );

      const visibleConsentCount = await client.query(
        'SELECT count(*)::int AS count FROM public.guardian_consents',
      );
      assert.equal(visibleConsentCount.rows[0].count, 0);

      const update = await client.query(
        "UPDATE public.users SET status = 'suspended' WHERE id = $1::uuid RETURNING id",
        [ids[0]],
      );
      assert.equal(update.rowCount, 0, 'Students must not change account lifecycle state.');

      await expectDenied(
        client,
        [
          'INSERT INTO public.users (role, status, display_name, auth_provider, auth_subject)',
          "VALUES ('student', 'pending', 'Spoofed Subject', 'supabase', $1)",
        ].join(' '),
        [subjects[1]],
        'A student must not provision an account for another verified identity.',
      );

      const flags = await client.query(
        'SELECT r.rolsuper, r.rolbypassrls FROM pg_roles r WHERE r.rolname = current_user',
      );
      assert.equal(flags.rows[0].rolsuper, false);
      assert.equal(flags.rows[0].rolbypassrls, false);
    });

    const concurrentActors = await Promise.all(
      subjects.map(subject =>
        asRole('hifzroom_runtime', subject, async client => {
          const actor = await client.query(
            'SELECT private.current_actor_id()::text AS actor_id',
          );
          const visible = await client.query(
            'SELECT id::text AS id FROM public.users ORDER BY id',
          );
          return { actorId: actor.rows[0].actor_id, visibleIds: visible.rows.map(row => row.id) };
        }),
      ),
    );
    assert.equal(concurrentActors[0].actorId, ids[0]);
    assert.deepEqual(concurrentActors[0].visibleIds, [ids[0]]);
    assert.equal(concurrentActors[1].actorId, ids[1]);
    assert.deepEqual(concurrentActors[1].visibleIds, [ids[1]]);

    // Reuse one physical connection across commit and rollback boundaries.
    // Transaction-local claims must never bleed from one authenticated request to the next.
    const reusedClient = await pool.connect();
    try {
      await reusedClient.query('BEGIN');
      await reusedClient.query(
        "SELECT set_config('request.jwt.claims', $1, true)",
        [JSON.stringify({ sub: subjects[0], role: 'authenticated' })],
      );
      await reusedClient.query('SET LOCAL ROLE hifzroom_runtime');
      const firstActor = await reusedClient.query(
        'SELECT private.current_actor_id()::text AS actor_id',
      );
      assert.equal(firstActor.rows[0].actor_id, ids[0]);
      await reusedClient.query('COMMIT');

      await reusedClient.query('BEGIN');
      await reusedClient.query(
        "SELECT set_config('request.jwt.claims', $1, true)",
        [JSON.stringify({ sub: subjects[1], role: 'authenticated' })],
      );
      await reusedClient.query('SET LOCAL ROLE hifzroom_runtime');
      const secondActor = await reusedClient.query(
        'SELECT private.current_actor_id()::text AS actor_id',
      );
      assert.equal(secondActor.rows[0].actor_id, ids[1]);
      const secondVisible = await reusedClient.query(
        'SELECT id::text AS id FROM public.users ORDER BY id',
      );
      assert.deepEqual(secondVisible.rows.map(row => row.id), [ids[1]]);
      await reusedClient.query('ROLLBACK');

      await reusedClient.query('BEGIN');
      await reusedClient.query(
        "SELECT set_config('request.jwt.claims', $1, true)",
        [JSON.stringify({ sub: subjects[0], role: 'authenticated' })],
      );
      await reusedClient.query('SET LOCAL ROLE hifzroom_runtime');
      const afterRollback = await reusedClient.query(
        'SELECT private.current_actor_id()::text AS actor_id',
      );
      assert.equal(afterRollback.rows[0].actor_id, ids[0]);
      await reusedClient.query('COMMIT');
    } finally {
      reusedClient.release();
    }

    // Created after the identity-only assertions so expected row visibility stays unchanged.
    // A real verified teacher relationship is required by the memorization-audio RLS policy.
    const teacherSubject = randomUUID();
    const teacher = await pool.query(
      [
        'INSERT INTO public.users (role, status, display_name, auth_provider, auth_subject)',
        "VALUES ('teacher', 'active', 'RLS Verified Teacher', 'supabase', $1)",
        'RETURNING id::text AS id',
      ].join(' '),
      [teacherSubject],
    );
    const teacherId = teacher.rows[0].id;
    ids.push(teacherId);
    await pool.query(
      "INSERT INTO public.teacher_profiles (user_id, verification_status, verified_at) VALUES ($1::uuid, 'approved', now())",
      [teacherId],
    );
    await pool.query(
      "INSERT INTO public.teacher_student_relationships (student_id, teacher_id, status, started_at) VALUES ($1::uuid, $2::uuid, 'active', now())",
      [ids[0], teacherId],
    );

    await asRole('hifzroom_worker', null, async client => {
      const workerFlags = await client.query(
        'SELECT current_user AS role, r.rolsuper, r.rolbypassrls FROM pg_roles r WHERE r.rolname = current_user',
      );
      assert.equal(workerFlags.rows[0].role, 'hifzroom_worker');
      assert.equal(workerFlags.rows[0].rolsuper, false);
      assert.equal(workerFlags.rows[0].rolbypassrls, false);
      const login = await client.query('SELECT session_user::text AS login');
      assert.equal(login.rows[0].login, 'hifzroom_worker_login');

      await expectDenied(
        client,
        'SELECT id FROM public.users LIMIT 1',
        [],
        'The audio worker must not read platform user records.',
      );
      await expectDenied(
        client,
        'SELECT id FROM public.messages LIMIT 1',
        [],
        'The audio worker must not read classroom messages.',
      );
      const audioRows = await client.query('SELECT id FROM public.recitation_audio_assets LIMIT 1');
      assert.equal(audioRows.rowCount, 0);

      await client.query(
        "SELECT set_config('app.audio_audit_retention_purge', 'true', true)",
      );
      await expectDenied(
        client,
        'DELETE FROM public.recitation_audio_access_events WHERE false',
        [],
        'The audio worker must not delete append-only audit events, even with the legacy purge GUC.',
      );

      const noOpPurge = await client.query(
        'SELECT private.purge_recitation_audio_access_events($1::integer, $2::integer)::int AS deleted',
        [90, 100],
      );
      assert.equal(noOpPurge.rows[0].deleted, 0, 'The restricted worker procedure should safely return zero when no events have expired.');
    });

    // Exercise the only supported audit deletion path end to end.
    const stage = await pool.query(
      'SELECT id::text AS id FROM public.journey_stages WHERE stage_number = 1 ORDER BY id LIMIT 1',
    );
    assert.ok(stage.rows[0]?.id, 'The first memorization stage must be seeded.');
    const progress = await pool.query(
      "INSERT INTO public.student_journey_progress (student_id, stage_id, status, started_at) VALUES ($1::uuid, $2::uuid, 'in_progress', now()) RETURNING id::text AS id",
      [ids[0], stage.rows[0].id],
    );
    const audioClient = await runtimePool.connect();
    let audioAssetId;
    try {
      await audioClient.query('BEGIN');
      await audioClient.query(
        "SELECT set_config('request.jwt.claims', $1, true)",
        [JSON.stringify({ sub: subjects[0], role: 'authenticated' })],
      );
      await audioClient.query('SET LOCAL ROLE hifzroom_runtime');
      const asset = await audioClient.query(
        [
          'INSERT INTO public.recitation_audio_assets',
          '(student_id, assigned_teacher_id, purpose, object_key, mime_type, size_bytes, status, progress_id, upload_expires_at, retention_expires_at)',
          "VALUES ($1::uuid, $2::uuid, 'memorization', $3, 'audio/wav', 1024, 'upload_pending', $4::uuid, now() - interval '100 days', now() - interval '100 days')",
          'RETURNING id::text AS id',
        ].join(' '),
        [ids[0], teacherId, 'rls-test/' + randomUUID() + '.wav', progress.rows[0].id],
      );
      audioAssetId = asset.rows[0].id;
      audioAssetIds.push(audioAssetId);
      await audioClient.query('COMMIT');
    } catch (error) {
      await audioClient.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      audioClient.release();
    }

    await asRole('hifzroom_worker', null, async client => {
      const markedDeleted = await client.query(
        "UPDATE public.recitation_audio_assets SET status = 'deleted', deleted_at = now(), updated_at = now() WHERE id = $1::uuid RETURNING id",
        [audioAssetId],
      );
      assert.equal(markedDeleted.rowCount, 1);
      await client.query(
        [
          'INSERT INTO public.recitation_audio_access_events (asset_id, actor_user_id, event_type, created_at)',
          "VALUES ($1::uuid, NULL, 'retention_purge', now() - interval '100 days')",
        ].join(' '),
        [audioAssetId],
      );
      const purge = await client.query(
        'SELECT private.purge_recitation_audio_access_events($1::integer, $2::integer)::int AS deleted',
        [90, 10],
      );
      assert.equal(purge.rows[0].deleted, 1, 'The worker procedure must delete only expired audit events.');
      const remaining = await client.query(
        'SELECT count(*)::int AS count FROM public.recitation_audio_access_events WHERE asset_id = $1::uuid',
        [audioAssetId],
      );
      assert.equal(remaining.rows[0].count, 0);
      const metadata = await client.query(
        'DELETE FROM public.recitation_audio_assets WHERE id = $1::uuid RETURNING id',
        [audioAssetId],
      );
      assert.equal(metadata.rowCount, 1, 'Deleted audio metadata becomes eligible only after its audit history expires.');
    });

    await asRole('anon', null, async client => {
      await expectDenied(
        client,
        'SELECT id FROM public.users LIMIT 1',
        [],
        'The Supabase anon role must not access platform application tables directly.',
      );
    });
  } finally {
    if (audioAssetIds.length) {
      const cleanup = await pool.connect();
      try {
        await cleanup.query('BEGIN');
        await cleanup.query("SELECT set_config('app.audio_audit_retention_purge', 'true', true)");
        await cleanup.query(
          'DELETE FROM public.recitation_audio_access_events WHERE asset_id = ANY($1::uuid[])',
          [audioAssetIds],
        );
        await cleanup.query(
          'DELETE FROM public.recitation_audio_assets WHERE id = ANY($1::uuid[])',
          [audioAssetIds],
        );
        await cleanup.query('COMMIT');
      } catch (error) {
        await cleanup.query('ROLLBACK').catch(() => undefined);
        throw error;
      } finally {
        cleanup.release();
      }
    }
    if (ids.length) {
      await pool.query('DELETE FROM public.student_profiles WHERE user_id = ANY($1::uuid[])', [ids]);
      await pool.query('DELETE FROM public.users WHERE id = ANY($1::uuid[])', [ids]);
    }
    await Promise.all([runtimePool?.end(), workerPool?.end()]);
    if (temporaryRoleCredentials) {
      await pool.query('ALTER ROLE hifzroom_api_login NOLOGIN PASSWORD NULL');
      await pool.query('ALTER ROLE hifzroom_worker_login NOLOGIN PASSWORD NULL');
    }
    await pool.end();
  }
});

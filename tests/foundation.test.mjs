import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');

const expectedSurahOrder = [
  1,
  ...Array.from({ length: 113 }, (_, index) => 114 - index),
];

test('runtime contract is pinned and npm enforces engine compatibility', () => {
  const packageManifest = JSON.parse(read('package.json'));
  assert.equal(read('.nvmrc').trim(), '24.18.0');
  assert.equal(read('.npmrc').trim(), 'engine-strict=true');
  assert.equal(packageManifest.engines.node, '^22.22.3 || ^24.15.0 || >=26.0.0');
});

test('shell entrypoints use portable Bash shebangs', () => {
  for (const script of ['scripts/check-environment.sh', 'scripts/termux-install.sh']) {
    assert.equal(read(script).split(/\r?\n/, 1)[0], '#!/usr/bin/env bash', `${script} must use a portable Bash shebang.`);
  }
});

test('canonical memorization journey has 114 unique, ordered stages', () => {
  const stages = JSON.parse(read('infra/database/seeds/journey-stage-map.json'));

  assert.equal(stages.length, 114);
  assert.deepEqual(
    stages.map((stage) => stage.stageNumber),
    Array.from({ length: 114 }, (_, index) => index + 1),
  );
  assert.deepEqual(stages.map((stage) => stage.surahNumber), expectedSurahOrder);
  assert.equal(new Set(stages.map((stage) => stage.surahNumber)).size, 114);
});

test('CSV and SQL journey seeds remain aligned with canonical JSON', () => {
  const stages = JSON.parse(read('infra/database/seeds/journey-stage-map.json'));
  const csvRows = read('infra/database/seeds/journey-stage-map.csv')
    .trim()
    .split(/\r?\n/);
  assert.equal(csvRows[0], 'stage_number,surah_number');
  assert.equal(csvRows.length, 115);

  const csvStages = csvRows.slice(1).map((row) => row.split(',').map(Number));
  assert.deepEqual(
    csvStages,
    stages.map((stage) => [stage.stageNumber, stage.surahNumber]),
  );

  const sqlTuples = [...read('infra/database/seeds/001_journey_stages.sql').matchAll(/\((\d+),\s*(\d+)\)/g)]
    .map((match) => [Number(match[1]), Number(match[2])]);
  assert.deepEqual(
    sqlTuples,
    stages.map((stage) => [stage.stageNumber, stage.surahNumber]),
  );
});

test('database foundation retains identity, consent, classroom, conversation, and audit structures', () => {
  const sql = read('infra/database/001_initial_schema.sql');
  const requiredTables = [
    'users',
    'student_profiles',
    'teacher_profiles',
    'guardian_consents',
    'classrooms',
    'teacher_student_relationships',
    'classroom_memberships',
    'conversations',
    'conversation_members',
    'media_assets',
    'messages',
    'quran_surahs',
    'journey_stages',
    'student_journey_progress',
    'memorization_attempts',
    'tasks',
    'task_assignments',
    'moderation_reports',
    'audit_logs',
  ];

  for (const table of requiredTables) {
    assert.match(
      sql,
      new RegExp(`CREATE\\s+TABLE\\s+IF\\s+NOT\\s+EXISTS\\s+${table}\\s*\\(`, 'i'),
      `Missing foundational table: ${table}`,
    );
  }

  const requiredInvariants = [
    "age_band IN ('6-9','10-13','14-18')",
    "consent_status IN ('pending','verified','rejected','revoked')",
    'student_id <> teacher_id',
    'CONSTRAINT conversation_context_check CHECK',
    'NULLIF(BTRIM(body), \'\') IS NOT NULL OR media_asset_id IS NOT NULL',
    'UNIQUE (student_id, stage_id)',
    'CREATE TABLE IF NOT EXISTS audit_logs',
  ];
  for (const invariant of requiredInvariants) {
    assert.ok(sql.includes(invariant), `Missing database invariant: ${invariant}`);
  }
});

test('secret ignore rules protect local environment files but retain the safe template', () => {
  const ignore = read('.gitignore').split(/\r?\n/);
  assert.ok(ignore.includes('.env'));
  assert.ok(ignore.includes('.env.*'));
  assert.ok(ignore.includes('!.env.example'));
  assert.ok(ignore.includes('apps/api/.env'));
});

test('release safety check allows ignored local environment configuration', () => {
  const fixtureFile = path.join(root, `.env.local-fixture-${process.pid}`);

  try {
    fs.writeFileSync(fixtureFile, 'FIXTURE_ONLY=true\n', { flag: 'wx' });
    const result = spawnSync(process.execPath, ['scripts/check-release-safety.mjs'], {
      cwd: root,
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, 'Ignored local configuration must not break normal development checks.');
  } finally {
    fs.rmSync(fixtureFile, { force: true });
  }
});

test('release safety check rejects a force-tracked .env file in a Git repository', () => {
  const fixtureDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'quran-release-safety-git-'));
  const scriptsDirectory = path.join(fixtureDirectory, 'scripts');
  fs.mkdirSync(scriptsDirectory, { recursive: true });
  fs.copyFileSync(
    path.join(root, 'scripts', 'check-release-safety.mjs'),
    path.join(scriptsDirectory, 'check-release-safety.mjs'),
  );
  fs.writeFileSync(path.join(fixtureDirectory, '.env'), 'FIXTURE_ONLY=true\n', { flag: 'wx' });

  try {
    const init = spawnSync('git', ['init', '--quiet'], { cwd: fixtureDirectory, encoding: 'utf8' });
    assert.equal(init.status, 0, `Git fixture initialization failed: ${init.stderr}`);
    const add = spawnSync('git', ['add', '-f', '.env'], { cwd: fixtureDirectory, encoding: 'utf8' });
    assert.equal(add.status, 0, `Could not force-track the fixture environment file: ${add.stderr}`);

    const result = spawnSync(process.execPath, ['scripts/check-release-safety.mjs'], {
      cwd: fixtureDirectory,
      encoding: 'utf8',
    });
    assert.equal(result.status, 1, 'Release safety scan must reject a force-tracked .env file.');
    assert.match(result.stderr, /Environment file must not be tracked or included/);
  } finally {
    fs.rmSync(fixtureDirectory, { recursive: true, force: true });
  }
});

test('release safety check rejects private signing material', () => {
  const fixtureDirectory = path.join(root, `.release-safety-fixture-${process.pid}`);
  const fixtureFile = path.join(fixtureDirectory, 'test-signing-key.key');
  fs.mkdirSync(fixtureDirectory, { recursive: false });

  try {
    fs.writeFileSync(fixtureFile, 'FIXTURE_ONLY_NOT_A_REAL_KEY\n', { flag: 'wx' });
    const result = spawnSync(process.execPath, ['scripts/check-release-safety.mjs'], {
      cwd: root,
      encoding: 'utf8',
    });

    assert.equal(result.status, 1, 'Release safety scan must reject signing material.');
    assert.match(result.stderr, /Private key or signing file must not be included/);
  } finally {
    fs.rmSync(fixtureDirectory, { recursive: true, force: true });
  }
});

test('mobile app configuration is a native React Native Community CLI app', () => {
  const appConfig = JSON.parse(read('apps/mobile/app.json'));
  const mobile = JSON.parse(read('apps/mobile/package.json'));
  assert.deepEqual(appConfig, { name: 'Hifzroom', displayName: 'Hifzroom' });
  assert.equal(mobile.main, 'index.js');
  assert.equal(mobile.dependencies['react-native'], '0.88.2');
  assert.ok(!Object.keys(mobile.dependencies).some((name) => /^expo($|-)/i.test(name)));
});

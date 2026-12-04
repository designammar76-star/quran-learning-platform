import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const required = [
  'README_AR.md',
  'docs/00-product/02-prd.md',
  'docs/01-architecture/03-permission-matrix.md',
  'docs/02-policies/03-child-safety-policy.md',
  'docs/03-scenarios/04-memorization-journey.md',
  'apps/mobile/package.json',
  'apps/api/package.json',
  'infra/database/001_initial_schema.sql',
  'infra/database/seeds/journey-stage-map.json',
  'infra/database/seeds/journey-stage-map.csv',
  'infra/database/seeds/001_journey_stages.sql',
];
const errors = [];
for (const file of required) {
  if (!fs.existsSync(path.join(root, file))) errors.push(`Missing required file: ${file}`);
}

function parseJson(relativePath) {
  try { return JSON.parse(fs.readFileSync(path.join(root, relativePath), 'utf8')); }
  catch (error) { errors.push(`Invalid JSON ${relativePath}: ${error.message}`); return null; }
}

const rootPackage = parseJson('package.json');
parseJson('apps/mobile/package.json');
parseJson('apps/api/package.json');
const stages = parseJson('infra/database/seeds/journey-stage-map.json');
if (stages) {
  if (!Array.isArray(stages) || stages.length !== 114) errors.push('Journey map must contain exactly 114 stages.');
  else {
    const expected = [1, ...Array.from({ length: 113 }, (_, index) => 114 - index)];
    stages.forEach((stage, index) => {
      if (stage.stageNumber !== index + 1 || stage.surahNumber !== expected[index]) {
        errors.push(`Journey stage mismatch at stage ${index + 1}.`);
      }
    });
  }
}

const csvPath = path.join(root, 'infra/database/seeds/journey-stage-map.csv');
if (fs.existsSync(csvPath) && stages) {
  const lines = fs.readFileSync(csvPath, 'utf8').trim().split(/\r?\n/);
  if (lines.length !== 115 || lines[0] !== 'stage_number,surah_number') {
    errors.push('Journey CSV must have a header and exactly 114 data rows.');
  } else {
    for (let index = 1; index < lines.length; index += 1) {
      const [stage, surah] = lines[index].split(',').map(Number);
      if (stage !== stages[index - 1].stageNumber || surah !== stages[index - 1].surahNumber) {
        errors.push(`Journey CSV does not match JSON at row ${index + 1}.`);
      }
    }
  }
}

const schemaPath = path.join(root, 'infra/database/001_initial_schema.sql');
if (fs.existsSync(schemaPath)) {
  const schema = fs.readFileSync(schemaPath, 'utf8');
  if (!schema.includes("OR media_asset_id IS NOT NULL")) errors.push('Messages must reference media_assets through media_asset_id.');
  if (/media_object_key|media_duration_seconds/.test(schema)) errors.push('Schema contains stale message media columns.');
}

const journeySqlPath = path.join(root, 'infra/database/seeds/001_journey_stages.sql');
if (fs.existsSync(journeySqlPath) && stages) {
  const sql = fs.readFileSync(journeySqlPath, 'utf8');
  const tuples = [...sql.matchAll(/\((\d+),\s*(\d+)\)/g)].map((match) => [Number(match[1]), Number(match[2])]);
  if (tuples.length !== stages.length || tuples.some(([stage, surah], index) => stage !== stages[index].stageNumber || surah !== stages[index].surahNumber)) {
    errors.push('Journey SQL seed does not match the canonical JSON map.');
  }
}

if (rootPackage && !rootPackage.scripts?.validate) errors.push('Root package is missing the validate script.');
if (errors.length) {
  console.error('Foundation validation failed:');
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log('Foundation validation passed.');
  console.log('- Required files: present');
  console.log('- JSON manifests: valid');
  console.log('- Memorization journey: 114 stages; CSV, JSON, and SQL seed match');
  console.log('- SQL media reference constraints: consistent');
}

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const excludedDirectories = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  '.expo',
  '.expo-shared',
  'coverage',
]);
const allowedEnvironmentTemplates = new Set([
  '.env.example',
  '.env.sample',
  '.env.template',
]);
const forbiddenNames = new Set([
  'id_rsa',
  'id_ed25519',
  'credentials.json',
  'service-account.json',
]);
const forbiddenExtensions = new Set([
  '.pem',
  '.key',
  '.p12',
  '.pfx',
  '.jks',
  '.keystore',
]);

const findings = [];

function isEnvironmentFile(baseName) {
  return baseName === '.env' || baseName.startsWith('.env.');
}

function walkWithoutGit(directory, files = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory() && excludedDirectories.has(entry.name)) continue;

    const absolutePath = path.join(directory, entry.name);
    const relativePath = path.relative(root, absolutePath).split(path.sep).join('/');

    if (entry.isSymbolicLink()) {
      files.push(relativePath);
      continue;
    }
    if (entry.isDirectory()) {
      walkWithoutGit(absolutePath, files);
      continue;
    }
    if (!entry.isFile()) continue;

    // A source ZIP has no Git index. Locally ignored .env files are runtime
    // configuration, not release source; the packaging step excludes them.
    if (isEnvironmentFile(entry.name.toLowerCase()) && !allowedEnvironmentTemplates.has(entry.name.toLowerCase())) {
      continue;
    }
    files.push(relativePath);
  }
  return files;
}

function getReleaseFileList() {
  if (fs.existsSync(path.join(root, '.git'))) {
    const result = spawnSync('git', [
      'ls-files', '--cached', '--others', '--exclude-standard', '--full-name', '-z',
    ], { cwd: root, encoding: 'utf8' });

    if (result.status !== 0) {
      throw new Error(`Could not enumerate Git release files: ${result.stderr || 'git ls-files failed'}`);
    }
    return result.stdout.split('\0').filter(Boolean);
  }

  return walkWithoutGit(root);
}

for (const relativePath of getReleaseFileList()) {
  const absolutePath = path.join(root, relativePath);
  const stat = fs.lstatSync(absolutePath);

  if (stat.isSymbolicLink()) {
    findings.push(`Symbolic links are not allowed in release source: ${relativePath}`);
    continue;
  }
  if (!stat.isFile()) continue;

  const baseName = path.basename(relativePath).toLowerCase();
  const extension = path.extname(baseName);
  const isAllowedTemplate = allowedEnvironmentTemplates.has(baseName);

  if (isEnvironmentFile(baseName) && !isAllowedTemplate) {
    findings.push(`Environment file must not be tracked or included in release source: ${relativePath}`);
  }
  if (forbiddenNames.has(baseName)) {
    findings.push(`Sensitive credential filename must not be included: ${relativePath}`);
  }
  if (forbiddenExtensions.has(extension)) {
    findings.push(`Private key or signing file must not be included: ${relativePath}`);
  }
}

if (findings.length > 0) {
  console.error('Release safety check failed:');
  for (const finding of findings) console.error(`- ${finding}`);
  process.exitCode = 1;
} else {
  console.log('Release safety check passed.');
  console.log('- No release-bound environment files found');
  console.log('- No private keys or Android signing files found');
  console.log('- Environment templates are allowed');
}

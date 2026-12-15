#!/usr/bin/env bash
set -euo pipefail

printf 'Node: '
node --version
printf 'npm: '
npm --version

node <<'NODE'
const [major, minor, patch] = process.versions.node.split('.').map(Number);
const supported =
  (major === 22 && (minor > 22 || (minor === 22 && patch >= 3))) ||
  (major === 24 && (minor > 15 || (minor === 15 && patch >= 0))) ||
  major >= 26;
if (!supported) {
  console.error('Unsupported Node.js version. Use 22.22.3+ on Node 22, 24.15.0+ on Node 24, or Node 26+.');
  process.exit(1);
}
console.log('Node.js version requirement: OK');
NODE

printf '\nWorkspace files:\n'
for file in package.json apps/mobile/package.json apps/api/package.json packages/contracts/package.json; do
  test -f "$file" || { echo "Missing: $file"; exit 1; }
  echo "OK: $file"
done

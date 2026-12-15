import { createRequire } from 'node:module';
import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const lock = JSON.parse(readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
const rootPackage = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const mobilePackage = JSON.parse(readFileSync(path.join(root, 'apps/mobile/package.json'), 'utf8'));

function lockEntries(name) {
  return Object.entries(lock.packages).filter(([packagePath]) =>
    packagePath === 'node_modules/' + name || packagePath.endsWith('/node_modules/' + name),
  );
}

function assertSingleInstall(name, expectedVersion) {
  const entries = lockEntries(name);
  if (entries.length !== 1) {
    throw new Error(name + ' must have exactly one lockfile installation; found ' + entries.length + '.');
  }
  if (entries[0][1].version !== expectedVersion) {
    throw new Error(name + ' lockfile version mismatch: expected ' + expectedVersion + ', found ' + entries[0][1].version + '.');
  }
}

function assertSameResolution(name) {
  const rootRequire = createRequire(path.join(root, 'package.json'));
  const mobileRequire = createRequire(path.join(root, 'apps/mobile/package.json'));
  const rootPath = realpathSync(rootRequire.resolve(name));
  const mobilePath = realpathSync(mobileRequire.resolve(name));
  if (rootPath !== mobilePath) {
    throw new Error(name + ' resolves to different runtime files from workspace root and mobile app: ' + rootPath + ' vs ' + mobilePath);
  }
}

const reactLock = lockEntries('react');
const svgLock = lockEntries('react-native-svg');
const reactNative = lock.packages['node_modules/react-native'];
if (reactLock.length !== 1 || svgLock.length !== 1) {
  throw new Error('React and react-native-svg must each have exactly one physical lockfile installation. React=' + reactLock.length + ', SVG=' + svgLock.length + '.');
}

assertSingleInstall('react', mobilePackage.dependencies.react);
assertSingleInstall('react-native-svg', mobilePackage.dependencies['react-native-svg']);
if (rootPackage.overrides?.['react-native-svg'] !== mobilePackage.dependencies['react-native-svg']) {
  throw new Error('Root react-native-svg override must match the mobile app dependency.');
}
if (!reactNative?.peerDependencies?.react) {
  throw new Error('React Native lockfile entry is missing its React peer dependency.');
}
if (reactLock[0][1].version !== '19.3.1' || reactNative.peerDependencies.react !== '^19.3.0') {
  throw new Error('React version does not match the validated React Native 0.88 peer range.');
}

assertSameResolution('react');
assertSameResolution('react-native-svg');

const metroConfig = readFileSync(path.join(root, 'apps/mobile/metro.config.js'), 'utf8');
if (!metroConfig.includes("'react-native-svg': path.join(workspaceNodeModules, 'react-native-svg')")) {
  throw new Error('Metro must alias react-native-svg to the single workspace-root installation.');
}

console.log('Native runtime verified: one React 19.3.1 runtime and one react-native-svg 15.16.0 runtime; Metro and Node resolve both to the same workspace copies.');

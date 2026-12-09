import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const android = path.join(root, 'apps/mobile/android');
const settingsPath = path.join(android, 'settings.gradle');
const gradlePath = path.join(android, 'app/build.gradle');
const manifestPath = path.join(android, 'app/src/main/AndroidManifest.xml');

function read(file) {
  if (!fs.existsSync(file)) throw new Error('Missing Android file: ' + path.relative(root, file));
  return fs.readFileSync(file, 'utf8');
}

let settings = read(settingsPath);
settings = settings.replace(
  /includeBuild\(["'][^"']*node_modules\\/@react-native\\/gradle-plugin["']\)/g,
  'includeBuild("../../../node_modules/@react-native/gradle-plugin")',
);
const pluginBuilds = settings.match(/includeBuild\(["'][^"']*node_modules\\/@react-native\\/gradle-plugin["']\)/g) ?? [];
if (pluginBuilds.length !== 2) {
  throw new Error('Expected exactly two React Native Gradle plugin includeBuild entries.');
}
const pluginPath = path.resolve(android, '../../../node_modules/@react-native/gradle-plugin');
if (!fs.existsSync(pluginPath)) {
  throw new Error('React Native Gradle plugin not found at repository-root node_modules.');
}
fs.writeFileSync(settingsPath, settings);

let gradle = read(gradlePath);
if (!gradle.includes('react {')) throw new Error('React Gradle block is missing.');
gradle = gradle.replace('react {', `react {
    root = file("../..")
    reactNativeDir = file("../../../../node_modules/react-native")
    codegenDir = file("../../../../node_modules/@react-native/codegen")
    cliFile = file("../../../../node_modules/react-native/cli.js")
`);
gradle = gradle.replace(
  /storeFile file\(['"]debug\.keystore['"]\)/g,
  'storeFile file("\u0024{System.getProperty(\'user.home\')}/.android/debug.keystore")',
);
gradle = gradle.replace(/applicationId\s+"[^"]+"/, 'applicationId "com.hifzroom.app"');
gradle = gradle.replace(/namespace\s+"[^"]+"/, 'namespace "com.hifzroom.app"');
fs.writeFileSync(gradlePath, gradle);

const repoKey = path.join(android, 'app/debug.keystore');
if (fs.existsSync(repoKey)) fs.rmSync(repoKey, {force: true});

if (fs.existsSync(manifestPath)) {
  const manifest = read(manifestPath).replace(
    /android:usesCleartextTraffic="\$\{usesCleartextTraffic\}"/,
    'android:usesCleartextTraffic="false"',
  );
  fs.writeFileSync(manifestPath, manifest);
}
for (const required of [
  'applicationId "com.hifzroom.app"',
  'namespace "com.hifzroom.app"',
  '../../../../node_modules/react-native',
  '../../../../node_modules/@react-native/codegen',
  '/.android/debug.keystore',
]) {
  if (!read(gradlePath).includes(required)) throw new Error('Missing Gradle setting: ' + required);
}
if (fs.existsSync(repoKey)) throw new Error('Signing material must remain outside Git.');
console.log('Native Gradle paths and Android package validated.');

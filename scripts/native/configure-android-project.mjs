import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const android = path.join(root, 'apps/mobile/android');
const settingsPath = path.join(android, 'settings.gradle');
const gradlePath = path.join(android, 'app/build.gradle');
const manifestPath = path.join(android, 'app/src/main/AndroidManifest.xml');

export function normalizeGradleSettings(settings) {
  const pluginIncludePattern =
    /includeBuild\(\s*["'][^"']*@react-native\/gradle-plugin["']\s*\)/g;
  const pluginBuilds = [...settings.matchAll(pluginIncludePattern)];

  // The RN template has one includeBuild nested inside pluginManagement and
  // another top-level includeBuild. Count calls, not entire lines.
  if (pluginBuilds.length !== 2) {
    throw new Error('Expected exactly two React Native Gradle plugin includeBuild entries.');
  }

  const normalized = settings.replace(
    pluginIncludePattern,
    'includeBuild("../../../node_modules/@react-native/gradle-plugin")',
  );
  const verifiedBuilds = [...normalized.matchAll(pluginIncludePattern)];

  if (
    verifiedBuilds.length !== 2 ||
    verifiedBuilds.some((match) =>
      match[0] !== 'includeBuild("../../../node_modules/@react-native/gradle-plugin")',
    )
  ) {
    throw new Error('React Native Gradle plugin includeBuild normalization failed.');
  }

  return normalized;
}

function read(file) {
  if (!fs.existsSync(file)) {
    throw new Error('Missing Android file: ' + path.relative(root, file));
  }
  return fs.readFileSync(file, 'utf8');
}

function setGradleProperty(block, property, value) {
  const lines = block.split('\n');
  const matcher = new RegExp('^\\s*' + property + '\\s*=');
  const output = [];
  let inserted = false;

  for (const line of lines) {
    if (!matcher.test(line)) {
      output.push(line);
      continue;
    }
    if (!inserted) {
      output.push('    ' + property + ' = ' + value);
      inserted = true;
    }
  }

  if (!inserted) {
    const commentsStart = output.findIndex((line) => /^\s*\/\*/.test(line));
    output.splice(
      commentsStart === -1 ? output.length : commentsStart,
      0,
      '    ' + property + ' = ' + value,
    );
  }

  return output.join('\n');
}

export function configureAndroidProject() {
  const settings = normalizeGradleSettings(read(settingsPath));
  const pluginPath = path.resolve(android, '../../../node_modules/@react-native/gradle-plugin');

  if (!fs.existsSync(pluginPath)) {
    throw new Error('React Native Gradle plugin not found at repository-root node_modules.');
  }

  const hermesCompilerRoot = path.join(root, 'node_modules/hermes-compiler');
  const hermesCompilerManifest = path.join(hermesCompilerRoot, 'package.json');
  const reactNativeManifest = path.join(root, 'node_modules/react-native/package.json');
  if (!fs.existsSync(hermesCompilerManifest) || !fs.existsSync(reactNativeManifest)) {
    throw new Error('React Native or Hermes compiler is missing from repository-root node_modules. Run npm ci from the repository root.');
  }
  const hermesVersion = JSON.parse(fs.readFileSync(hermesCompilerManifest, 'utf8')).version;
  const reactNativePackage = JSON.parse(fs.readFileSync(reactNativeManifest, 'utf8'));
  if (reactNativePackage.dependencies?.['hermes-compiler'] !== hermesVersion) {
    throw new Error('hermes-compiler version does not match the version pinned by React Native.');
  }
  const hermesHostDirectory = process.platform === 'win32'
    ? 'win64-bin'
    : process.platform === 'darwin'
      ? 'osx-bin'
      : process.platform === 'linux' && process.arch === 'x64'
        ? 'linux64-bin'
        : null;
  if (hermesHostDirectory) {
    const hermesBinaryName = process.platform === 'win32' ? 'hermesc.exe' : 'hermesc';
    const hermesBinary = path.join(hermesCompilerRoot, 'hermesc', hermesHostDirectory, hermesBinaryName);
    if (!fs.existsSync(hermesBinary)) {
      throw new Error('Hermes compiler binary is missing at ' + path.relative(root, hermesBinary) + '. Reinstall locked dependencies with npm ci.');
    }
  } else if (process.env.CI === 'true') {
    throw new Error('The prebuilt Hermes compiler is unsupported on CI host ' + process.platform + '/' + process.arch + '. Use a supported x64 GitHub runner.');
  }
  fs.writeFileSync(settingsPath, settings);

  let gradle = read(gradlePath);
  if (!gradle.includes('react {')) {
    throw new Error('React Gradle block is missing.');
  }
  const reactBlock = /react\s*\{([\s\S]*?)\n\}/;
  const match = gradle.match(reactBlock);
  if (!match) {
    throw new Error('React Gradle block is missing.');
  }

  let body = match[1];
  body = setGradleProperty(body, 'root', 'file("../..")');
  body = setGradleProperty(
    body,
    'reactNativeDir',
    'file("../../../../node_modules/react-native")',
  );
  body = setGradleProperty(
    body,
    'codegenDir',
    'file("../../../../node_modules/@react-native/codegen")',
  );
  body = setGradleProperty(
    body,
    'cliFile',
    'file("../../../../node_modules/react-native/cli.js")',
  );
  body = setGradleProperty(
    body,
    'hermesCommand',
    'file("../../../../node_modules/hermes-compiler/hermesc/%OS-BIN%/${hermesCompilerExecutable}").absolutePath',
  );
  gradle = gradle.replace(reactBlock, 'react {' + body + '\n}');
  gradle = gradle.replace(
    /storeFile file\(['"]debug\.keystore['"]\)/g,
    'storeFile file("\u0024{System.getProperty(\'user.home\')}/.android/debug.keystore")',
  );
  gradle = gradle.replace(
    /applicationId\s+"[^"]+"/,
    'applicationId "com.hifzroom.app"',
  );
  gradle = gradle.replace(
    /namespace\s+"[^"]+"/,
    'namespace "com.hifzroom.app"',
  );
  fs.writeFileSync(gradlePath, gradle);

  const repoKey = path.join(android, 'app/debug.keystore');
  if (fs.existsSync(repoKey)) {
    fs.rmSync(repoKey, { force: true });
  }

  if (fs.existsSync(manifestPath)) {
    const manifest = read(manifestPath).replace(
      /android:usesCleartextTraffic="\u0024{usesCleartextTraffic}"/,
      'android:usesCleartextTraffic="false"',
    );
    fs.writeFileSync(manifestPath, manifest);
  }

  for (const required of [
    'applicationId "com.hifzroom.app"',
    'namespace "com.hifzroom.app"',
    'reactNativeDir = file("../../../../node_modules/react-native")',
    'codegenDir = file("../../../../node_modules/@react-native/codegen")',
    'cliFile = file("../../../../node_modules/react-native/cli.js")',
    'hermesCommand = file("../../../../node_modules/hermes-compiler/hermesc/%OS-BIN%/${hermesCompilerExecutable}").absolutePath',
    '/.android/debug.keystore',
  ]) {
    if (!read(gradlePath).includes(required)) {
      throw new Error('Missing Gradle setting: ' + required);
    }
  }

  for (const property of ['root', 'reactNativeDir', 'codegenDir', 'cliFile', 'hermesCommand']) {
    const matches =
      read(gradlePath).match(new RegExp('^\\s*' + property + '\\s*=', 'gm')) ?? [];
    if (matches.length !== 1) {
      throw new Error('Expected exactly one React Gradle property: ' + property);
    }
  }

  if (fs.existsSync(repoKey)) {
    throw new Error('Signing material must remain outside Git.');
  }

  console.log('Native Gradle paths and Android package validated.');
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath && import.meta.url === pathToFileURL(invokedPath).href) {
  configureAndroidProject();
}

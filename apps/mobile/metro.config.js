const path = require('node:path');
const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');
const mobileNodeModules = path.resolve(projectRoot, 'node_modules');

/** @type {import('@react-native/metro-config').MetroConfig} */
const config = {
  watchFolders: [workspaceRoot],
  resolver: {
    // Resolve every react-native-svg import (including Lucide's peer import)
    // to the mobile workspace copy. This prevents Metro from loading a second
    // copy from the repository root and registering native SVG views twice.
    extraNodeModules: {
      'react-native-svg': path.join(mobileNodeModules, 'react-native-svg'),
    },
    nodeModulesPaths: [
      mobileNodeModules,
      path.resolve(workspaceRoot, 'node_modules'),
    ],
  },
};

module.exports = mergeConfig(getDefaultConfig(projectRoot), config);

const path = require('node:path');
const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');
const mobileNodeModules = path.resolve(projectRoot, 'node_modules');
const workspaceNodeModules = path.resolve(workspaceRoot, 'node_modules');

/** @type {import('@react-native/metro-config').MetroConfig} */
const config = {
  watchFolders: [workspaceRoot],
  resolver: {
    // Resolve every react-native-svg import (including Lucide's peer import)
    // to the workspace-root singleton copy. Disabling hierarchical lookup prevents
    // Metro from finding a second copy beside the hoisted Lucide package.
    disableHierarchicalLookup: true,
    extraNodeModules: {
      'react-native-svg': path.join(workspaceNodeModules, 'react-native-svg'),
    },
    nodeModulesPaths: [mobileNodeModules, workspaceNodeModules],
  },
};

module.exports = mergeConfig(getDefaultConfig(projectRoot), config);

const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const contractsRoot = path.resolve(projectRoot, '../contracts');

const config = getDefaultConfig(projectRoot);

// Watch the sibling @bingo/contracts package for updates
config.watchFolders = [contractsRoot];

// Resolve dependencies from mobile's own node_modules first, then contracts'
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(contractsRoot, 'node_modules'),
];

module.exports = config;

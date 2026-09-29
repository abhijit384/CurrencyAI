const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/**', 'coverage/**', 'SERVER/dist/**', 'src/components/animated-icon*', 'src/components/external-link.tsx', 'src/components/ui/collapsible.tsx'] },
]);

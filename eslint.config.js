// Root ESLint config. Each package runs `eslint src` and picks this file up
// from the repo root.
const reactNative = require('@react-native/eslint-config/flat');
const prettier = require('eslint-config-prettier');

module.exports = [
  {
    ignores: [
      '**/node_modules/**',
      '**/build/**',
      '**/plugin/build/**',
      '**/cli/build/**',
      '**/nitrogen/generated/**',
      'example/android/**',
      'example/ios/**',
      '.vendor/**',
      'vendor/**',
      'docs-site/**',
    ],
  },
  ...reactNative,
  prettier,
  {
    // app-kit probes optional peer SDKs by reflection, so `any` is the
    // honest type at that boundary; the typed surface is re-established
    // immediately after. Everywhere else `any` stays an error.
    files: ['packages/expo-pico-app-kit/src/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
];

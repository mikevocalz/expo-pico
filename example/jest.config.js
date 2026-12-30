/**
 * Unit tests for the example's pure layout logic. Node environment, no
 * renderer: components under test are called as plain functions.
 */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__tests__/**/*.test.ts'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'json'],
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: 'tsconfig.test.json' }],
  },
  moduleNameMapper: {
    '^expo$': '<rootDir>/../packages/__jest_stubs__/expo.js',
    '^expo-asset$': '<rootDir>/../packages/__jest_stubs__/expo-asset.js',
    '^@viro-external/splat-pass$':
      '<rootDir>/../packages/__jest_stubs__/viro-external-splat-pass.js',
    '^react-native$': '<rootDir>/../packages/__jest_stubs__/react-native.js',
    '^react-native-nitro-modules$':
      '<rootDir>/../packages/__jest_stubs__/react-native-nitro-modules.js',
    '^react-native-audio-api$':
      '<rootDir>/../packages/__jest_stubs__/react-native-audio-api.js',
  },
};

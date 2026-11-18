const { availableParallelism } = require('node:os');
const { globSync } = require('node:fs');

// On Windows, workers spawned beyond the number of suites sit idle and get force-killed at the
// end ("A worker process has failed to exit gracefully"). Never start more workers than suites.
const suiteCount = globSync('src/**/*.spec.ts', { cwd: __dirname }).length;
const maxWorkers = Math.max(1, Math.min(availableParallelism() - 1, suiteCount));

/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  rootDir: '.',
  roots: ['<rootDir>/src'],
  testMatch: ['**/*.spec.ts'],
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json' }],
  },
  moduleFileExtensions: ['ts', 'js', 'json'],
  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.spec.ts', '!src/main.ts', '!src/**/index.ts'],
  coverageDirectory: 'coverage',
  clearMocks: true,
  maxWorkers,
};

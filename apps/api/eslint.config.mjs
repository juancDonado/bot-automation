// @ts-check
import eslint from '@eslint/js';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

/** Vendor/framework packages the domain layer must never depend on. */
const VENDOR_PACKAGES = ['@nestjs/*', '@prisma/*', 'bullmq', 'ioredis', 'openai', 'express', 'rxjs'];

export default tseslint.config(
  { ignores: ['dist/', 'coverage/', 'node_modules/', 'prisma/migrations/', '.claude/', '*.config.*', 'scripts/dev/'] }, // scripts/dev: plain Node helpers, not part of the TS project

  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        // prisma/seed.ts lives outside tsconfig.json's rootDir (src/), so it uses the default project.
        projectService: { allowDefaultProject: ['prisma/seed.ts'] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'separate-type-imports' }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // A `default` branch is an explicit fallback (e.g. unsupported channel content); without one,
      // every union member must be handled.
      '@typescript-eslint/switch-exhaustiveness-check': ['error', { considerDefaultExhaustiveForUnions: true }],
      // Adapters implement async ports; some implementations are synchronous by nature.
      '@typescript-eslint/require-await': 'off',
    },
  },

  // Dependency rule (see .claude/knowledge/arquitectura.md): layers only depend inward.
  {
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: VENDOR_PACKAGES, message: 'domain/ is pure TypeScript: no framework or vendor SDKs.' },
            {
              group: ['**/application', '**/application/**', '**/infrastructure/**', '**/interfaces/**'],
              message: 'domain/ must not import outer layers.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/application/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [{ name: '@nestjs/core', message: 'application/ only uses @nestjs/common DI decorators.' }],
          patterns: [
            {
              group: VENDOR_PACKAGES.filter((p) => p !== '@nestjs/*'),
              message: 'application/ depends only on domain/ ports, not on vendor SDKs.',
            },
            {
              group: ['**/infrastructure/**', '**/interfaces/**'],
              message: 'application/ must not import infrastructure/ or interfaces/.',
            },
          ],
        },
      ],
    },
  },

  // Tests: Jest mocks make some unsafe-* rules noisy without catching real bugs.
  {
    files: ['**/*.spec.ts', 'test/**/*.ts'],
    rules: {
      '@typescript-eslint/unbound-method': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
    },
  },

  prettier,
);

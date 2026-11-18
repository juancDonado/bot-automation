import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Layer rule: `files` may not import anything matching `groups`. Cross-layer imports use the `@/` alias. */
const forbid = (files, message, groups, ignores = []) => ({
  files,
  ignores,
  rules: { 'no-restricted-imports': ['error', { patterns: [{ group: groups, message }] }] },
});

const REACT_STACK = ['react', 'react-dom', 'react-dom/*', '@tanstack/*', 'react-hook-form', 'recharts', 'sonner'];
const layerPaths = (...layers) => layers.flatMap((layer) => [`@/${layer}`, `@/${layer}/**`, `**/${layer}/**`]);

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'node_modules', '.claude', '.superpowers', '*.config.js', 'eslint.config.mjs'] },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      // TanStack Router control flow: route guards `throw redirect(...)`.
      '@typescript-eslint/only-throw-error': [
        'error',
        { allow: [{ from: 'package', package: '@tanstack/router-core', name: 'Redirect' }] },
      ],
    },
  },
  // Dependencies point inward: ui → application → domain; infrastructure implements application ports.
  forbid(['src/domain/**'], 'domain/ is pure TypeScript: no React, no libraries, no outer layers.', [
    ...REACT_STACK,
    'zod',
    'msw',
    'msw/*',
    ...layerPaths('application', 'infrastructure', 'ui', 'test'),
  ]),
  forbid(['src/application/**'], 'application/ only depends on domain/.', [
    ...REACT_STACK,
    'zod',
    ...layerPaths('infrastructure', 'ui', 'test'),
  ]),
  forbid(['src/infrastructure/**'], 'infrastructure/ implements application ports; it never imports ui/ or React.', [
    ...REACT_STACK,
    ...layerPaths('ui'),
  ], ['src/infrastructure/**/*.test.ts']),
  forbid(
    ['src/ui/**'],
    'ui/ talks to the API through application ports (useServices); only main.tsx wires infrastructure.',
    layerPaths('infrastructure'),
    ['src/ui/main.tsx'],
  ),
  { files: ['src/**/*.test.{ts,tsx}', 'src/test/**'], rules: { 'react-refresh/only-export-components': 'off' } },
  prettier,
);

import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const poolImports = {
  group: ['**/db/pools', 'pg', 'drizzle-orm/node-postgres'],
  message: 'Kiracı kodu DB’ye yalnızca withTenant ile erişir.',
  allowTypeImports: true,
};
const platformImports = {
  group: ['**/db/withPlatform'],
  message: 'withPlatform yalnızca platform/public modülleri, jobs, cli ve eklentiler içindir.',
};
const HEX = '/#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\\b/';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', '**/playwright-report/**', '**/test-results/**', 'docs/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['apps/api/src/modules/**', 'apps/api/src/lib/**'],
    ignores: ['apps/api/src/modules/platform/**', 'apps/api/src/modules/public/**'],
    rules: { '@typescript-eslint/no-restricted-imports': ['error', { patterns: [poolImports, platformImports] }] },
  },
  {
    files: ['apps/api/src/modules/public/**'],
    rules: { '@typescript-eslint/no-restricted-imports': ['error', { patterns: [poolImports] }] },
  },
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'no-restricted-syntax': [
        'error',
        { selector: `Literal[value=${HEX}]`, message: 'Renkler yalnızca CSS değişkeni; hex yasak.' },
        { selector: `TemplateElement[value.raw=${HEX}]`, message: 'Renkler yalnızca CSS değişkeni; hex yasak.' },
      ],
    },
  },
);

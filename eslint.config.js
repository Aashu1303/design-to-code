import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/node_modules/**',
      'actions-runner/**',
      'packages/tree-sitter-dac/grammar.js',
      'packages/zed/target/**',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  prettier,
);

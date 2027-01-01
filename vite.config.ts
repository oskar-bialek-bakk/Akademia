import { defineConfig } from 'vitest/config';

// JSX dla Preacta ustawia tsconfig.json (jsx: react-jsx, jsxImportSource: preact),
// więc nie potrzeba osobnej wtyczki.
export default defineConfig({
  base: './',
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});

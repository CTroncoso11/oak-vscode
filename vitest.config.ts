import { defineConfig } from 'vitest/config';
import { engine } from './build/engine.ts';

export default defineConfig({
  plugins: [engine()],
  // Vite only changes the imports of what it reads itself.
  test: { include: ['test/*.test.ts'], server: { deps: { inline: [/oak-format/, /jsonc-parser/] } } },
});

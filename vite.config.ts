import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  base: '/J-Graph/',
  plugins: [svelte()],
  test: { include: ['tests/**/*.test.ts'] },
});

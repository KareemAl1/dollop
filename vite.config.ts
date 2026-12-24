import react from '@vitejs/plugin-react';
import { defineConfig, runnerImport, type Plugin } from 'vite';

const still: Plugin = {
  name: 'still',
  apply: 'build',
  async transformIndexHtml(html) {
    const { module } = await runnerImport<{ still: () => string }>('/src/still.tsx', { root: import.meta.dirname, plugins: [react()] });
    return html.replace('<div id="root"></div>', () => `<div id="root">${module.still()}</div>`);
  },
};
export default defineConfig({
  base: './', // so the build runs from any folder of any site
  plugins: [react(), still],
  build: { target: 'es2022', assetsInlineLimit: 0 },
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
});

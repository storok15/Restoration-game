import { defineConfig } from 'vite';

export default defineConfig({
  assetsInclude: ['**/*.glb'],
  build: { chunkSizeWarningLimit: 5000 },
});

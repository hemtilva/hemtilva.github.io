import {defineConfig} from 'vite';

export default defineConfig({
  base: '/',
  server: {watch: {ignored: ['**/.tools/**', '**/.aistudio/**']}},
  // three.js is loaded lazily, after the text is on screen
  build: {chunkSizeWarningLimit: 800},
});

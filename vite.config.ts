import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

export default defineConfig({
  base: '/',
  plugins: [react()],
  server: {watch: {ignored: ['**/.tools/**', '**/.aistudio/**']}},
  // three.js is loaded lazily, after the text is on screen
  build: {chunkSizeWarningLimit: 800},
});

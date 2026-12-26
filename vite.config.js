import { defineConfig } from 'vite';
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 700, rollupOptions:{input:{main:'index.html',apply:'apply.html'}} } });

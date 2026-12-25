import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Relative paths, so the same build works on a website, inside the phone apps and in a preview
export default defineConfig({ base: './', plugins: [react()], build: { target: 'es2022', chunkSizeWarningLimit: 1500 } });

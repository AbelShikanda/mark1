import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const packageJson = JSON.parse(
  readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'),
) as { version?: string };

/**
 * Stamp each production service worker with the build version so the browser
 * detects a fresh shell after every frontend build. SW behaviour stays manual:
 * a waiting worker only activates after the user chooses Reload.
 */
function stampServiceWorker(): Plugin {
  return {
    name: 'marketing-bot-stamp-service-worker',
    apply: 'build',
    closeBundle() {
      const swPath = path.resolve(__dirname, 'dist', 'sw.js');
      if (!existsSync(swPath)) return;
      const stamp = `${packageJson.version ?? '0.0.0'}-${Date.now().toString(36)}`;
      const source = readFileSync(swPath, 'utf8');
      writeFileSync(swPath, source.replaceAll('__BUILD_VERSION__', stamp), 'utf8');
    },
  };
}

export default defineConfig({
  plugins: [react(), stampServiceWorker()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
  },
});

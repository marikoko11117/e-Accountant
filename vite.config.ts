import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// Drop a compiled APK at downloads/e-accountant.apk and the landing page's download card goes live.
const APK_FILE = path.resolve(process.cwd(), 'downloads', 'e-accountant.apk');
const APK_PUBLIC_PATH = '/download/e-accountant.apk';
const APK_VERSION = '1.0'; // versionName inside the APK; update when you ship a new build

/** Fills VITE_APK_* from the bundled file unless you set them yourself (web builds only). */
function bundledApkDefines(mode: string): Record<string, string> {
  if (mode === 'mobile' || !fs.existsSync(APK_FILE)) return {};
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const bytes = fs.readFileSync(APK_FILE);
  const defaults: Record<string, string> = {
    VITE_APK_URL: APK_PUBLIC_PATH,
    VITE_APK_VERSION: APK_VERSION,
    VITE_APK_SIZE: `${(bytes.length / (1024 * 1024)).toFixed(1)} MB`,
    VITE_APK_SHA256: crypto.createHash('sha256').update(bytes).digest('hex'),
  };
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(defaults)) {
    if (!env[key]) out[`import.meta.env.${key}`] = JSON.stringify(value);
  }
  return out;
}

/** Copies downloads/ to dist/download/ so static hosting serves the APK too. Never runs for the mobile build. */
function copyDownloads(enabled: boolean): Plugin {
  return {
    name: 'copy-downloads',
    apply: 'build',
    closeBundle() {
      const src = path.resolve(process.cwd(), 'downloads');
      if (!enabled || !fs.existsSync(src)) return;
      fs.cpSync(src, path.resolve(process.cwd(), 'dist', 'download'), { recursive: true });
    },
  };
}

export default defineConfig(({ mode }) => {
  const isMobileOnly = mode === 'mobile';

  return {
    base: isMobileOnly ? './' : '/',
    plugins: [react(), copyDownloads(!isMobileOnly)],
    define: {
      'import.meta.env.VITE_MOBILE_ONLY': JSON.stringify(isMobileOnly ? 'true' : 'false'),
      ...bundledApkDefines(mode),
    },
    build: {
      outDir: isMobileOnly ? 'dist-mobile' : 'dist',
      emptyOutDir: true,
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
    },
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-router-dom'],
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
    },
  };
});

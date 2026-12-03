import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const isMobileOnly = mode === 'mobile';

  return {
    base: isMobileOnly ? './' : '/',
    plugins: [react()],
    define: {
      'import.meta.env.VITE_MOBILE_ONLY': JSON.stringify(isMobileOnly ? 'true' : 'false'),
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

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Compatibilité ESM : on reconstruit __dirname.
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Le client utilise des URL RELATIVES (/api/...). En développement, le proxy
// ci-dessous relaie vers le serveur local (port 4000). En production, l'URL
// du serveur est fournie via la variable d'environnement VITE_SERVER_URL.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // Module partagé client <-> serveur (ne pas modifier / recréer).
      '@shared': path.resolve(__dirname, '../shared/src'),
    },
  },
  server: {
    port: 5173,
    fs: { allow: ['..'] },
    proxy: {
      '/api': { target: 'http://localhost:4000', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:4000', ws: true, changeOrigin: true },
    },
  },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { tratarApi } from './server/api.js';

// Expõe a mesma API local (/api/db) no servidor de desenvolvimento do Vite.
function apiLocal() {
  const middleware = async (req, res, next) => {
    try {
      if (!(await tratarApi(req, res))) next();
    } catch (e) {
      next(e);
    }
  };
  return {
    name: 'api-local',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig({
  plugins: [react(), apiLocal()],
  server: {
    port: 5173,
    watch: { ignored: ['**/dados/**'] },
  },
});

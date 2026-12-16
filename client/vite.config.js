import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The app always calls the API at /api on its own site. Here Vite forwards it to
// the local API; in production Vercel does (vercel.json), in Docker nginx does.
// Same setup everywhere: the login cookie is first-party and no CORS is needed.
const apiProxy = {
  '/api': process.env.API_PROXY_TARGET || 'http://localhost:5000',
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173, proxy: apiProxy },
  preview: { port: 4173, proxy: apiProxy },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
  },
});

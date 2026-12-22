import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const webPort = Number(process.env.WEB_PORT ?? 5173);
const apiPort = Number(process.env.API_PORT ?? 3000);

export default defineConfig({
  // Vite 8 önbellek dizinini kilitler; port başına ayrı dizin aynı anda iki sunucuya (dev + e2e) izin verir.
  cacheDir: `node_modules/.vite/${webPort}`,
  plugins: [react(), tailwindcss()],
  server: {
    port: webPort,
    strictPort: true,
    // {slug}.localhost ve admin.localhost
    allowedHosts: ['.localhost'],
    // changeOrigin:false → API kiracıyı Host başlığından çözer.
    proxy: { '/api': { target: `http://127.0.0.1:${apiPort}`, changeOrigin: false } },
  },
  preview: { port: webPort, strictPort: true, allowedHosts: ['.localhost'] },
});

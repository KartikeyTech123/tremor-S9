import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the React app runs on :5173 and forwards the API, uploads and SEO files to the Node server on :4000
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
      '/uploads': 'http://localhost:4000',
      '/robots.txt': 'http://localhost:4000',
      '/sitemap.xml': 'http://localhost:4000'
    }
  },
  build: { chunkSizeWarningLimit: 1200 }
});

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Adds ?v=<fingerprint of the file> to every /images/..., /videos/... and /tremor-bg/... address in the built code.
// Browsers can then keep those files for a year (server/src/siteFiles.js), and a picture that is
// replaced under the same name still shows straight away, because its fingerprint changes.
// Only addresses written out in full are changed; ones put together in code keep working as before.
function versionPublicFiles() {
  const done = new Map();
  let publicDir = '';
  const stamp = (url) => {
    if (!done.has(url)) {
      const file = path.join(publicDir, decodeURIComponent(url));
      const found = fs.existsSync(file) && fs.statSync(file).isFile();
      done.set(url, found ? `${url}?v=${crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 8)}` : url);
    }
    return done.get(url);
  };
  const ADDRESS = /(["'`(])(\/(?:images|videos|tremor-bg)\/[^"'`()?#$\\]+\.[a-z0-9]{2,5})(?=["'`)])/gi;
  const apply = (text) => text.replace(ADDRESS, (_, open, url) => open + stamp(url));
  return {
    name: 'version-public-files',
    enforce: 'pre', // before Vite rewrites the addresses in CSS
    apply: 'build',
    configResolved(config) { publicDir = config.publicDir; },
    transform(code, id) {
      if (id.includes('node_modules') || !/\.(jsx?|css)$/.test(id.split('?')[0])) return null;
      const out = apply(code);
      return out === code ? null : { code: out, map: null };
    }
  };
}

// Writes a compressed copy (.br and .gz) next to each built JS and CSS file. The server sends the
// small one, so phones download about a quarter of the size (server/src/siteFiles.js).
function compressBuild() {
  let outDir = '';
  return {
    name: 'compress-build',
    apply: 'build',
    configResolved(config) { outDir = path.resolve(config.root, config.build.outDir); },
    closeBundle() {
      const dir = path.join(outDir, 'assets');
      if (!fs.existsSync(dir)) return;
      for (const name of fs.readdirSync(dir).filter((f) => /\.(js|css)$/.test(f))) {
        const file = path.join(dir, name);
        const raw = fs.readFileSync(file);
        fs.writeFileSync(`${file}.gz`, zlib.gzipSync(raw, { level: 9 }));
        fs.writeFileSync(`${file}.br`, zlib.brotliCompressSync(raw, {
          params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length }
        }));
      }
    }
  };
}

// In development the React app runs on :5173 and forwards the API, uploads and SEO files to the Node server on :4000
export default defineConfig({
  plugins: [react(), versionPublicFiles(), compressBuild()],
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

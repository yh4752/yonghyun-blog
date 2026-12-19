import { globSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { defineConfig } from 'vite';

// Astro emits nested index.html files. Vite preview otherwise serves the
// homepage for links such as /projects/sigak without a trailing slash.
export default defineConfig({
  appType: 'mpa',
  plugins: [{
    name: 'astro-preview-directory-index',
    configurePreviewServer({ config, middlewares }) {
      const cwd = resolve(config.root, config.build.outDir);
      const routes = new Set(globSync('**/index.html', { cwd })
        .map(file => '/' + dirname(file).split(sep).map(encodeURIComponent).join('/')));

      middlewares.use((req, _res, next) => {
        const url = req.url ?? '';
        const pathname = url.split('?')[0];
        if (routes.has(pathname)) {
          req.url = pathname + '/index.html' + url.slice(pathname.length);
        }
        next();
      });
    },
  }],
});

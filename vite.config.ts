import {createReadStream, existsSync} from 'node:fs';
import {join, normalize} from 'node:path';
import {defineConfig} from 'vite';

// Identificador de cada compilación: va dentro del editor y en dist/version.json. Si el servidor tiene una
// compilación más nueva que la pestaña abierta, el editor se recarga solo (ver src/version.ts).
const COMPILACION = new Date().toISOString().slice(0, 16).replace('T', ' ');

export default defineConfig({
  base: './',
  // El worker de MapLibre 6 es un módulo ES.
  worker: {format: 'es'},
  define: {__COMPILACION__: JSON.stringify(COMPILACION)},
  build: {
    target: 'es2022', chunkSizeWarningLimit: 2000,
    // Dos páginas: el editor y la del render en segundo plano (sin interfaz).
    rollupOptions: {input: {editor: 'index.html', render: 'render.html'}},
  },
  plugins: [{
    // En desarrollo, el relieve fijo se sirve desde relieve/ (no está en public/ para no copiarlo a dist/).
    name: 'relieve',
    configureServer(server) {
      server.middlewares.use('/relieve', (req, res, next) => {
        const f = normalize(join(__dirname, 'relieve', decodeURIComponent((req.url ?? '').split('?')[0])));
        if (!f.startsWith(join(__dirname, 'relieve')) || !existsSync(f)) return next();
        res.setHeader('Content-Type', 'image/webp');
        createReadStream(f).pipe(res);
      });
    },
  }, {
    name: 'version',
    generateBundle() {
      this.emitFile({type: 'asset', fileName: 'version.json', source: JSON.stringify({compilacion: COMPILACION})});
    },
  }],
});

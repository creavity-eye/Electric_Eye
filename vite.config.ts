import {createReadStream, existsSync, statSync} from 'node:fs';
import type {IncomingMessage, ServerResponse} from 'node:http';
import {join, normalize} from 'node:path';
import {defineConfig} from 'vite';

// Identificador de cada compilación: va dentro del editor y en dist/version.json. Si el servidor tiene una
// compilación más nueva que la pestaña abierta, el editor se recarga solo (ver src/version.ts).
const COMPILACION = new Date().toISOString().slice(0, 16).replace('T', ' ');

const servirRelieve = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
  let ruta: string;
  try {
    ruta = decodeURIComponent((req.url ?? '').split('?')[0]);
  } catch {
    return next(); // dirección mal codificada: que responda el servidor (404), sin tumbarlo
  }
  const f = normalize(join(__dirname, 'relieve', ruta));
  // Solo archivos: pedir una carpeta tumbaba el servidor (EISDIR en el flujo de lectura).
  if (!f.startsWith(join(__dirname, 'relieve')) || !existsSync(f) || !statSync(f).isFile()) return next();
  res.setHeader('Content-Type', f.endsWith('.png') ? 'image/png' : 'image/webp');
  createReadStream(f).on('error', () => res.destroy()).pipe(res);
};

export default defineConfig({
  base: './',
  // El worker de MapLibre 6 es un módulo ES.
  worker: {format: 'es'},
  define: {__COMPILACION__: JSON.stringify(COMPILACION)},
  // En desarrollo, el preempaquetado de dependencias con el mismo objetivo que el build (satellite.js usa await de nivel
  // superior: con el objetivo por defecto, `vite` sin build se caía al abrir render.html).
  optimizeDeps: {esbuildOptions: {target: 'es2022'}},
  build: {
    target: 'es2022', chunkSizeWarningLimit: 2000,
    // Dos páginas: el editor y la del render en segundo plano (sin interfaz).
    rollupOptions: {input: {editor: 'index.html', render: 'render.html'}},
  },
  plugins: [{
    // El relieve fijo se sirve desde relieve/ (no está en public/ para no copiarlo a dist/): en desarrollo y también en
    // `vite preview` (sin esto, preview devolvía index.html y el estilo Documental salía en blanco en las pruebas).
    name: 'relieve',
    configureServer(server) {
      server.middlewares.use('/relieve', servirRelieve);
    },
    configurePreviewServer(server) {
      server.middlewares.use('/relieve', servirRelieve);
    },
  }, {
    name: 'version',
    generateBundle() {
      this.emitFile({type: 'asset', fileName: 'version.json', source: JSON.stringify({compilacion: COMPILACION})});
    },
  }],
});

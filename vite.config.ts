import {createReadStream, existsSync, statSync} from 'node:fs';
import type {IncomingMessage, ServerResponse} from 'node:http';
import {join, normalize} from 'node:path';
import {defineConfig} from 'vite';
import {coordenadas, teselaHiperreal, tipoImagen} from './servidor/hiperreal-teselas.mjs';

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

// Batimetría GEBCO del estilo hiperreal (datos-grandes/gebco, fuera de git; scripts/preparar-gebco.py). Sin tesela: 204.
const servirGebco = (req: IncomingMessage, res: ServerResponse) => {
  const base = join(process.env.EE_DATOS_GRANDES || join(__dirname, 'datos-grandes'), 'gebco');
  let f = '';
  try {
    f = normalize(join(base, decodeURIComponent((req.url ?? '').split('?')[0])));
  } catch { /* dirección mal codificada */ }
  if (!f.startsWith(base) || !existsSync(f) || !statSync(f).isFile()) {
    res.statusCode = 204;
    return res.end();
  }
  res.setHeader('Content-Type', 'image/png');
  createReadStream(f).on('error', () => res.destroy()).pipe(res);
};

// Textura del estilo Hiperreal (servidor/hiperreal-teselas.mjs): caché fuera del repositorio y descarga bajo demanda.
const servirHiperreal = (req: IncomingMessage, res: ServerResponse) => {
  const c = coordenadas((req.url ?? '').split('?')[0]);
  void (c ? teselaHiperreal(...c) : Promise.resolve(null)).then((b) => {
    // Sin tesela: 404 (MapLibre escala la del nivel de arriba; una transparente dejaba un hueco).
    if (!b) {
      res.statusCode = 404;
      res.end();
      return;
    }
    res.setHeader('Content-Type', tipoImagen(b) ?? 'image/jpeg');
    res.end(b);
  });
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
      server.middlewares.use('/gebco', servirGebco);
      server.middlewares.use('/hiperreal', servirHiperreal);
    },
    configurePreviewServer(server) {
      server.middlewares.use('/relieve', servirRelieve);
      server.middlewares.use('/gebco', servirGebco);
      server.middlewares.use('/hiperreal', servirHiperreal);
    },
  }, {
    name: 'version',
    generateBundle() {
      this.emitFile({type: 'asset', fileName: 'version.json', source: JSON.stringify({compilacion: COMPILACION})});
    },
  }],
});

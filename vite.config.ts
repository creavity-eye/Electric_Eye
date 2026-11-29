import {createReadStream, existsSync, statSync} from 'node:fs';
import type {IncomingMessage, ServerResponse} from 'node:http';
import {join, normalize} from 'node:path';
import {defineConfig} from 'vite';
import {teselaGebcoConPlazo} from './servidor/gebco-teselas.mjs';
import {teselaCosta} from './servidor/costa-teselas.mjs';
import {teselaDem} from './servidor/dem-teselas.mjs';
import {servirCobertura} from './servidor/cobertura-teselas.mjs';
import {teselaLuzUrbana} from './servidor/luces-teselas.mjs';
import {servirImagenAlta} from './servidor/imagen-alta.mjs';
import {coordenadas, estadoHiperreal, teselaHiperreal, tipoImagen} from './servidor/hiperreal-teselas.mjs';
import {rutaPedida, teselaLuz} from './servidor/relieve-luz.mjs';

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
  res.setHeader('Cache-Control', 'max-age=86400'); // como servidor/iniciar.mjs: la precarga del render llena la caché
  createReadStream(f).on('error', () => res.destroy()).pipe(res);
};

// Batimetría GEBCO del estilo hiperreal (datos-grandes/gebco, fuera de git; scripts/preparar-gebco.py). Sin tesela: 204.
const servirGebco = (req: IncomingMessage, res: ServerResponse) => {
  // GEBCO local o, si falta, NOAA (ETOPO 2022) y en último caso AWS, bajo demanda (servidor/gebco-teselas.mjs). Sin nada: 204 + aviso.
  const m = /^\/(\d{1,2})\/(\d{1,4})\/(\d{1,4})\.png$/.exec((req.url ?? '').split('?')[0]);
  // Con plazo (teselaGebcoConPlazo): si NOAA tarda, la antepasada guardada ampliada y sin caché; nunca una espera sin fin.
  void (m ? teselaGebcoConPlazo(+m[1], +m[2], +m[3]) : Promise.resolve({png: null, respaldo: false})).then(({png: b, respaldo}) => {
    if (!b) { res.statusCode = 204; res.end(); return; }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', respaldo ? 'no-store' : 'max-age=86400');
    res.end(b);
  }, () => { res.statusCode = 204; res.end(); });
};

// Distancia a la orilla real de la costa viva (servidor/costa-teselas.mjs). Sin datos: 204.
const servirCosta = (req: IncomingMessage, res: ServerResponse) => {
  const m = /^\/(\d{1,2})\/(\d{1,5})\/(\d{1,5})\.png$/.exec((req.url ?? '').split('?')[0]);
  void (m ? teselaCosta(+m[1], +m[2], +m[3]) : Promise.resolve(null)).then((b) => {
    if (!b) { res.statusCode = 204; res.end(); return; }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'max-age=86400');
    res.end(b);
  }, () => { res.statusCode = 204; res.end(); });
};

// Elevación del sombreado de detalle sin tierra falsa en el mar (servidor/dem-teselas.mjs). Sin Terrarium: 204.
const servirDem = (req: IncomingMessage, res: ServerResponse) => {
  const m = /^\/(\d{1,2})\/(\d{1,5})\/(\d{1,5})\.png$/.exec((req.url ?? '').split('?')[0]);
  void (m ? teselaDem(+m[1], +m[2], +m[3]) : Promise.resolve(null)).then((b) => {
    if (!b) { res.statusCode = 204; res.end(); return; }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'max-age=86400');
    res.end(b);
  }, () => { res.statusCode = 204; res.end(); });
};

// Luz urbana de noche a escala de región (servidor/luces-teselas.mjs). Fuera de su rango o sin datos: 204.
const servirLuzUrbana = (req: IncomingMessage, res: ServerResponse) => {
  // /z/x/y.png: «luces»; /sodio/z/x/y.png: el alumbrado de sodio de 2013 de «noche dramática».
  const m = /^\/(?:(sodio)\/)?(\d{1,2})\/(\d{1,5})\/(\d{1,5})\.png$/.exec((req.url ?? '').split('?')[0]);
  void (m ? teselaLuzUrbana(+m[2], +m[3], +m[4], m[1] ?? 'luces') : Promise.resolve(null)).then((b) => {
    if (!b) { res.statusCode = 204; res.end(); return; }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'max-age=86400');
    res.end(b);
  }, () => { res.statusCode = 204; res.end(); });
};

// Textura del estilo Hiperreal (servidor/hiperreal-teselas.mjs): caché fuera del repositorio y descarga bajo demanda.
const servirHiperreal = (req: IncomingMessage, res: ServerResponse) => {
  if ((req.url ?? '').split('?')[0] === '/estado') {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(estadoHiperreal()));
    return;
  }
  const c = coordenadas((req.url ?? '').split('?')[0]);
  void (c ? teselaHiperreal(...c) : Promise.resolve(null)).then((b) => {
    // Sin tesela: 404 (MapLibre escala la del nivel de arriba; una transparente dejaba un hueco).
    if (!b) {
      res.statusCode = 404;
      res.end();
      return;
    }
    res.setHeader('Content-Type', tipoImagen(b) ?? 'image/jpeg');
    res.setHeader('Cache-Control', 'max-age=86400');
    res.end(b);
  });
};

// Luz del relieve (servidor/relieve-luz.mjs): sombreado multidireccional, sombras proyectadas del sol real y oclusión
// del cielo, calculados por tesela desde Copernicus GLO-30 (Terrarium de reserva) con caché. Siempre un PNG.
const servirLuzRelieve = (req: IncomingMessage, res: ServerResponse) => {
  const c = rutaPedida(req.url ?? '');
  void (c ? teselaLuz(...c) : Promise.resolve(null)).then((b) => {
    if (!b) { res.statusCode = 404; res.end(); return; }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'max-age=86400');
    res.end(b);
  }, () => { res.statusCode = 500; res.end(); });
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
      server.middlewares.use('/costa', servirCosta);
      server.middlewares.use('/dem-detalle', servirDem);
      server.middlewares.use('/hiperreal', servirHiperreal);
      server.middlewares.use('/cobertura', (req, res) => servirCobertura(req, res));
      server.middlewares.use('/imagen-alta', (req, res) => { void servirImagenAlta(req, res); });
      server.middlewares.use('/luz-relieve', servirLuzRelieve);
      server.middlewares.use('/luz-urbana', servirLuzUrbana);
    },
    configurePreviewServer(server) {
      server.middlewares.use('/relieve', servirRelieve);
      server.middlewares.use('/gebco', servirGebco);
      server.middlewares.use('/costa', servirCosta);
      server.middlewares.use('/dem-detalle', servirDem);
      server.middlewares.use('/hiperreal', servirHiperreal);
      server.middlewares.use('/cobertura', (req, res) => servirCobertura(req, res));
      server.middlewares.use('/imagen-alta', (req, res) => { void servirImagenAlta(req, res); });
      server.middlewares.use('/luz-relieve', servirLuzRelieve);
      server.middlewares.use('/luz-urbana', servirLuzUrbana);
    },
  }, {
    name: 'version',
    generateBundle() {
      this.emitFile({type: 'asset', fileName: 'version.json', source: JSON.stringify({compilacion: COMPILACION})});
    },
  }],
});

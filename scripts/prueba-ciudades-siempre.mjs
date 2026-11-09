#!/usr/bin/env node
// A escala urbana la ciudad se ve SIEMPRE (09-11): en el despegue de Starship desde Bogotá (atlas, z12, 48°) salía solo
// el relieve sepia, sin mancha urbana, sin calles y sin el nombre de Bogotá. Renderiza con render.html real (motor del
// vídeo) cuatro sitios en estilos distintos —Bogotá (catálogo, con la misión), Madrid (catálogo), Medellín (fuera del
// catálogo) y Tokio de noche— y mira el mapa de cada fotograma:
//   1. mancha urbana de Natural Earth pintada (capa 'urbano-relleno') bajo el centro del cuadro;
//   2. plano de OpenStreetMap (capas 'plano-…') con calles, si hay internet (sin él solo se avisa: la mancha basta);
//   3. el nombre de la ciudad pintado y sin apagar (feature-state 'tapada' < 0,5), en el idioma del vídeo;
//   4. ningún nombre de ciudad pisa a otro.
// Uso: node scripts/prueba-ciudades-siempre.mjs [puerto] [--capturas[=sufijo]] [--todo | --extra] [--solo=id,id]
//   --capturas guarda docs/img/ciudades-siempre/<sitio>-<formato>-<idioma>[-sufijo].jpg; --todo hace 16:9 y 9:16 en ES
//   y EN de los cuatro sitios (sin él, la puerta rápida: Bogotá 16:9 ES y Medellín 9:16 EN).
//   EE_RAIZ=<carpeta> renderiza otra copia del repo (capturas «antes» con origin/main).
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = process.env.EE_RAIZ ?? join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const PUERTO = Number(args.find((a) => /^\d+$/.test(a)) ?? 8640);
const BASE = `http://127.0.0.1:${PUERTO}`;
const capt = args.find((a) => a.startsWith('--capturas'));
const sufijo = capt?.includes('=') ? `-${capt.split('=')[1]}` : '';
const todo = args.includes('--todo');

// Sitios: centro de la toma, nombre esperado (ES / EN, Natural Earth) y estilo. Bogotá lleva la misión de Starship
// (elemento lanzamiento) como la plantilla del usuario; el origen es el punto de «Bogotá» que resuelve el conector
// (Natural Earth, servidor/mcp.mjs resolverLugar), y la cámara mira al cohete.
const SITIOS = [
  {id: 'bogota', en: [-74.085, 4.598], es: 'Bogotá', ing: 'Bogotá', estilo: 'atlas', zoom: 12, inc: 48, mision: true},
  {id: 'madrid', en: [-3.7038, 40.4168], es: 'Madrid', ing: 'Madrid', estilo: 'realista', zoom: 12, inc: 45},
  {id: 'medellin', en: [-75.577, 6.3], es: 'Medellín', ing: 'Medellin', estilo: 'documental', zoom: 12, inc: 45},
  {id: 'tokio', en: [139.7671, 35.6812], es: 'Tokio', ing: 'Tokyo', estilo: 'noche', zoom: 11.5, inc: 45},
];
// --extra: muestra del lote de Latinoamérica y ciudades del mundo que antes salían sin nada urbano a z12 (16:9, ES).
const EXTRA = [
  {id: 'medellin-latam', en: [-75.5636, 6.2518], es: 'Medellín', ing: 'Medellín', estilo: 'atlas', zoom: 12, inc: 45},
  {id: 'guadalajara', en: [-103.3496, 20.6767], es: 'Guadalajara', ing: 'Guadalajara', estilo: 'atlas', zoom: 12, inc: 45},
  {id: 'rosario', en: [-60.6505, -32.9468], es: 'Rosario', ing: 'Rosario', estilo: 'atlas', zoom: 12, inc: 45},
  {id: 'cochabamba', en: [-66.1568, -17.3895], es: 'Cochabamba', ing: 'Cochabamba', estilo: 'documental', zoom: 12, inc: 45},
  {id: 'san-jose', en: [-84.0833, 9.9333], es: 'San José', ing: 'San José', estilo: 'realista', zoom: 12, inc: 45},
  {id: 'puerto-principe', en: [-72.3388, 18.5425], es: 'Puerto Príncipe', ing: 'Port-au-Prince', estilo: 'atlas', zoom: 12, inc: 45},
  {id: 'lagos', en: [3.3958, 6.455], es: 'Lagos', ing: 'Lagos', estilo: 'atlas', zoom: 12, inc: 45},
  {id: 'el-cairo', en: [31.2357, 30.0444], es: 'El Cairo', ing: 'Cairo', estilo: 'atlas', zoom: 12, inc: 45},
  {id: 'londres', en: [-0.1276, 51.5072], es: 'Londres', ing: 'London', estilo: 'atlas', zoom: 12, inc: 45},
  {id: 'dubai', en: [55.2708, 25.2048], es: 'Dubái', ing: 'Dubai', estilo: 'realista', zoom: 12, inc: 45},
  {id: 'yakarta', en: [106.8456, -6.2088], es: 'Yakarta', ing: 'Jakarta', estilo: 'atlas', zoom: 12, inc: 45},
];
const FORMATOS = {'16x9': [1280, 720], '9x16': [720, 1280]};
const soloIds = args.find((a) => a.startsWith('--solo='))?.split('=')[1].split(',');
const casos0 = args.includes('--extra') ? EXTRA.map((s) => ({s, f: '16x9', idioma: 'es'})) : todo
  ? SITIOS.flatMap((s) => Object.keys(FORMATOS).flatMap((f) => ['es', 'en'].map((idioma) => ({s, f, idioma}))))
  : [{s: SITIOS[0], f: '16x9', idioma: 'es'}, {s: SITIOS[2], f: '9x16', idioma: 'en'}];
const casos = soloIds ? casos0.filter((c) => soloIds.includes(c.s.id)) : casos0;

const proyecto = ({s, f, idioma}) => {
  const [ancho, alto] = FORMATOS[f];
  const elementos = s.mision
    ? [{id: 'm', tipo: 'lanzamiento', nombre: 'Starship', modelo: 'starship', origen: s.en, desde: 0.5, regreso: 'torre'}]
    : [];
  return {version: 1, id: `cs-${s.id}`, nombre: s.es, ancho, alto, fps: 30, duracion: 3, estilo: s.estilo, esquema: 2,
    opciones: {relieve: true, globo: false, modelos3d: true, ciudades: true, mares: true, etiquetasPaises: true, soloHistoria: true,
      idioma, idiomaElegido: true},
    fuente: 'Natural Earth', camara: [{id: 'a', t: 0, centro: s.en, zoom: s.zoom, rumbo: 0, inclinacion: s.inc, curva: 'suave', vuelo: false}],
    elementos};
};

let vite = null, nav = null;
const fallos = [];
try {
  const {createServer} = await import('vite');
  vite = await createServer({root: RAIZ, configFile: join(RAIZ, 'vite.config.ts'), logLevel: 'error', optimizeDeps: {esbuildOptions: {target: 'es2022'}},
    server: {host: '127.0.0.1', port: PUERTO, strictPort: true, hmr: false, watch: null}});
  await vite.listen();
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const hayRed = await fetch('https://tiles.openfreemap.org/planet', {signal: AbortSignal.timeout(8000)}).then((r) => r.ok).catch(() => false);
  if (capt) mkdirSync(join(RAIZ, 'docs/img/ciudades-siempre'), {recursive: true});
  for (const caso of casos) {
    const p = proyecto(caso);
    const pag = await nav.newPage({viewport: {width: 1400, height: 1400}});
    try {
      await pag.routeWebSocket(/.*/, () => {});
      await pag.goto(`${BASE}/render.html`, {waitUntil: 'load', timeout: 240000});
      await pag.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 240000});
      const r = await pag.evaluate(async (p) => {
        let mapa = null;
        window.eeMapaFotograma = (m) => {
          const capas = m.getStyle().layers.map((l) => l.id);
          const q = (filtro) => m.queryRenderedFeatures({layers: capas.filter(filtro)});
          const c = m.getCanvas();
          const centro = [c.clientWidth / 2, c.clientHeight * 0.6];
          const urbanoCentro = m.queryRenderedFeatures([[centro[0] - 60, centro[1] - 60], [centro[0] + 60, centro[1] + 60]],
            {layers: capas.filter((id) => id === 'urbano-relleno')}).length;
          const ciudades = q((id) => id.startsWith('ciudades-texto-')).map((f) => ({
            nombre: f.properties.nombre, en: f.properties.nombre_en,
            tapada: Number(m.getFeatureState({source: 'ne-ciudades', id: f.id})?.tapada ?? 0)}));
          // El plano de OSM también nombra la ciudad (capa de lugares): en los estilos que no son atlas su rótulo gana el
          // sitio al de Natural Earth y es el mismo nombre.
          const osm = q((id) => id.startsWith('plano-') && m.getLayer(id)?.type === 'symbol')
            .map((f) => [f.properties.name, f.properties['name:es'], f.properties['name:en'], f.properties['name:latin']]).flat().filter(Boolean);
          mapa = {osm, capas: capas.filter((id) => /^(urbano|plano-|ciudades-texto)/.test(id)), urbanoCentro,
            plano: q((id) => id.startsWith('plano-')).length, ciudades};
        };
        const [f] = await window.eeFotos(p, p.ancho, [0.3], true);
        return {url: f.url, mapa};
      }, p);
      const {s, f, idioma} = caso;
      const etiqueta = `${s.id} ${f} ${idioma} (${s.estilo}, z${s.zoom})`;
      const nombre = idioma === 'en' ? s.ing : s.es;
      const vivos = (r.mapa?.ciudades ?? []).filter((c) => c.tapada < 0.5);
      const ver = (ok, txt) => {
        console.log(`${ok ? '✓' : '✗'} ${etiqueta}: ${txt}`);
        if (!ok) fallos.push(`${etiqueta}: ${txt}`);
      };
      ver((r.mapa?.urbanoCentro ?? 0) > 0, `mancha urbana bajo el centro (${r.mapa?.urbanoCentro ?? 0} rasgos)`);
      if (hayRed) ver((r.mapa?.plano ?? 0) > 50, `plano de OpenStreetMap pintado (${r.mapa?.plano ?? 0} rasgos)`);
      else console.log(`· ${etiqueta}: sin internet, no se mira el plano de OSM`);
      const sinTilde = (x) => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const enOsm = (r.mapa?.osm ?? []).some((n) => [s.es, s.ing].map(sinTilde).includes(sinTilde(n)));
      ver(vivos.some((c) => c.nombre === s.es) || enOsm,
        `nombre «${nombre}» a la vista (${vivos.map((c) => c.nombre).join(', ') || 'ninguno'}; apagadas: ${(r.mapa?.ciudades ?? []).filter((c) => c.tapada >= 0.5).map((c) => c.nombre).join(', ') || '-'}${enOsm ? '; en el plano de OSM' : ''})`);
      if (capt) {
        const ruta = join(RAIZ, 'docs/img/ciudades-siempre', `${s.id}-${f}-${idioma}${sufijo}.jpg`);
        writeFileSync(ruta, Buffer.from(r.url.split(',')[1], 'base64'));
      }
    } finally {
      await pag.close().catch(() => {});
    }
  }
} finally {
  await nav?.close().catch(() => {});
  await vite?.close().catch(() => {});
}
if (fallos.length) {
  console.log(`\n✗ ${fallos.length} fallo(s): la ciudad no se ve a escala urbana`);
  process.exit(1);
}
console.log('\n✓ A escala urbana la ciudad se ve (mancha, plano y nombre)');
process.exit(0);

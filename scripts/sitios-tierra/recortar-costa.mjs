// Costa fina para medir sitios de lanzamiento (servidor/sitio-tierra.mjs): máscara de océano a ~11 m (celdas de
// 0,0001°) en bloques de 0,04° alrededor de cada plataforma real y sitio de ejemplo. Fuente: capa `water` (clase
// `ocean`) de las teselas vectoriales z14 de OpenFreeMap (esquema OpenMapTiles), que es el polígono de agua de
// OpenStreetMap (osmdata.openstreetmap.de) sin simplificar. © OpenStreetMap contributors, ODbL 1.0.
// Salida: public/data/costa-sitios.json (RLE por bloque). Uso: node scripts/sitios-tierra/recortar-costa.mjs
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {PbfReader as Pbf} from 'pbf';
import {datosInfra} from '../../servidor/espacio-infra.mjs';
import {BLOQUE, CELDA} from '../../servidor/sitio-tierra.mjs';
import {SITIOS_HIPOTETICOS, sitiosRecetas} from './sitios.mjs';

const CACHE = process.env.EE_CACHE_TESELAS ?? join(process.env.TMPDIR ?? '/tmp', 'ee-teselas-costa');
mkdirSync(CACHE, {recursive: true});
const Z = 14;
const N = Math.round(BLOQUE / CELDA);
const sitios = [...Object.values(SITIOS_HIPOTETICOS), ...Object.values(sitiosRecetas())];
for (const p of datosInfra().puertos) for (const pad of p.plataformas) if (Array.isArray(pad.en)) sitios.push(pad.en);
const bloques = new Set();
for (const [x, y] of sitios) {
  for (const dx of [-0.02, 0, 0.02]) for (const dy of [-0.02, 0, 0.02]) bloques.add(`${Math.floor((x + dx) / BLOQUE)},${Math.floor((y + dy) / BLOQUE)}`);
}

const tj = await (await fetch('https://tiles.openfreemap.org/planet')).json();
const PLANTILLA = tj.tiles[0];
const lon2x = (lon) => ((lon + 180) / 360) * 2 ** Z;
const lat2y = (lat) => ((1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2) * 2 ** Z;
const teselas = new Map();
const tesela = async (tx, ty) => {
  const k = `${tx}/${ty}`;
  if (teselas.has(k)) return teselas.get(k);
  const f = join(CACHE, `${Z}-${tx}-${ty}.pbf`);
  let buf;
  if (existsSync(f)) buf = readFileSync(f);
  else {
    for (let i = 0; i < 4 && !buf; i++) {
      try {
        const r = await fetch(PLANTILLA.replace('{z}', Z).replace('{x}', tx).replace('{y}', ty));
        if (r.status === 404 || r.status === 204) buf = Buffer.alloc(0);
        else if (r.ok) buf = Buffer.from(await r.arrayBuffer());
      } catch { await new Promise((ok) => setTimeout(ok, 1000 * (i + 1))); }
    }
    if (!buf) throw new Error(`no baja la tesela ${k}`);
    writeFileSync(f, buf);
  }
  const anillos = buf.length ? oceano(buf) : null;
  teselas.set(k, anillos);
  return anillos;
};
// MVT mínimo: anillos de los polígonos de la capa `water` con class = ocean (coordenadas de tesela, extent).
const oceano = (buf) => {
  const capas = new Pbf(buf).readFields((tag, capas, pbf) => { if (tag === 3) capas.push(pbf.readBytes()); }, []);
  for (const bytes of capas) {
    const L = new Pbf(bytes).readFields((tag, l, pbf) => {
      if (tag === 1) l.nombre = pbf.readString();
      else if (tag === 2) l.feats.push(pbf.readBytes());
      else if (tag === 3) l.claves.push(pbf.readString());
      else if (tag === 4) l.valores.push(pbf.readMessage((t, v, p) => { v.v = t === 1 ? p.readString() : t === 7 ? p.readBoolean() : t === 2 ? p.readFloat() : t === 3 ? p.readDouble() : t === 6 ? p.readSVarint() : p.readVarint(); }, {}).v);
      else if (tag === 5) l.extent = pbf.readVarint();
    }, {feats: [], claves: [], valores: [], extent: 4096});
    if (L.nombre !== 'water') continue;
    const anillos = [];
    for (const fb of L.feats) {
      const F = new Pbf(fb).readFields((tag, f, pbf) => {
        if (tag === 2) f.tags = pbf.readPackedVarint();
        else if (tag === 3) f.tipo = pbf.readVarint();
        else if (tag === 4) f.geom = pbf.readPackedVarint();
      }, {tags: [], geom: []});
      if (F.tipo !== 3) continue;
      let clase = null;
      for (let i = 0; i < F.tags.length; i += 2) if (L.claves[F.tags[i]] === 'class') clase = L.valores[F.tags[i + 1]];
      if (clase !== 'ocean') continue;
      let x = 0, y = 0, a = null;
      for (let i = 0; i < F.geom.length;) {
        const c = F.geom[i++], cmd = c & 7, n = c >> 3;
        if (cmd === 7) { if (a) anillos.push(a); a = null; continue; }
        for (let j = 0; j < n; j++) {
          x += (F.geom[i] >>> 1) ^ -(F.geom[i] & 1); y += (F.geom[i + 1] >>> 1) ^ -(F.geom[i + 1] & 1); i += 2;
          if (cmd === 1) { if (a) anillos.push(a); a = [[x / L.extent, y / L.extent]]; } else a.push([x / L.extent, y / L.extent]);
        }
      }
      if (a) anillos.push(a);
    }
    return anillos;
  }
  return [];
};

const salida = {fuente: 'OpenStreetMap (capa water/ocean de OpenFreeMap z14, OpenMapTiles)', licencia: '© OpenStreetMap contributors, ODbL 1.0',
  celda: CELDA, bloque: BLOQUE, bloques: {}};
let hechos = 0;
for (const k of [...bloques].sort()) {
  const [bx, by] = k.split(',').map(Number);
  const agua = new Uint8Array(N * N);
  for (let r = 0; r < N; r++) {
    const lat = (by * BLOQUE) + (r + 0.5) * CELDA;
    const Y = lat2y(lat), ty = Math.floor(Y), fy = Y - ty;
    // Columnas agrupadas por tesela.
    let c = 0;
    while (c < N) {
      const lon0 = bx * BLOQUE + (c + 0.5) * CELDA;
      const tx = Math.floor(lon2x(lon0));
      const anillos = await tesela(tx, ty);
      const xs = [];
      if (anillos) for (const a of anillos) for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
        const [xi, yi] = a[i], [xj, yj] = a[j];
        if ((yi > fy) !== (yj > fy)) xs.push(xi + ((fy - yi) * (xj - xi)) / (yj - yi));
      }
      xs.sort((p, q) => p - q);
      for (; c < N; c++) {
        const lon = bx * BLOQUE + (c + 0.5) * CELDA;
        const X = lon2x(lon);
        if (Math.floor(X) !== tx) break;
        const fx = X - tx;
        let dentro = false;
        for (const v of xs) { if (v > fx) break; dentro = !dentro; }
        agua[r * N + c] = anillos === null ? 2 : dentro ? 1 : 0;
      }
    }
  }
  // Tesela vacía (sin datos: mar abierto lejos de la costa en OpenMapTiles se sirve con océano; vacía = sin agua).
  for (let i = 0; i < agua.length; i++) if (agua[i] === 2) agua[i] = 0;
  const rle = [];
  let v = 0, n = 0;
  for (const a of agua) { if (a === v) n++; else { rle.push(n); v = a; n = 1; } }
  rle.push(n);
  salida.bloques[k] = rle;
  if (++hechos % 20 === 0) console.log(`${hechos}/${bloques.size} bloques`);
}
writeFileSync(new URL('../../public/data/costa-sitios.json', import.meta.url), JSON.stringify(salida));
console.log(`costa-sitios.json: ${bloques.size} bloques de ${BLOQUE}° (celda ${CELDA}°), ${teselas.size} teselas z${Z}`);

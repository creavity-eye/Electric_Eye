// Fase 2 de la prueba del catálogo 3D: coloca cada pieza en el editor real (index.html, window.mm.cargarProyecto) sobre
// el mapa, en tandas de 15 (en el mar las navales; en tierra el resto), y por tanda:
//   · un fotograma inclinado para la hoja de contacto (docs/img/qa-catalogo-*.jpg);
//   · dos cenitales (con y sin piezas) para medir en píxeles lo que ocupa cada una (la sombra, que solo oscurece el
//     suelo, no cuenta) y compararlo con lo que dicen sus metros y su tamaño en el catálogo;
//   · en helicópteros y drones, dos cenitales a 0,12 s de distancia: los rotores tienen que moverse;
//   · los errores de consola y los NaN que salgan al construirlas.
// Además, una hoja de la pintura por país (la misma pieza con cinco países). Escribe .tmp/qa-catalogo/mapa.json.
// Uso: node scripts/qa-catalogo/mapa.mjs [--solo clave,clave] [--sin-hojas] [--fusionar]
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {abrirEditor, RAIZ} from './comun.mjs';

const args = process.argv.slice(2);
const solo = args.includes('--solo') ? args[args.indexOf('--solo') + 1].split(',') : null;
const sinHojas = args.includes('--sin-hojas');
// --fusionar: añade lo medido a .tmp/qa-catalogo/mapa.json en vez de sustituirlo (repetir unas tandas).
const fusionar = args.includes('--fusionar');
const TMP = join(RAIZ, '.tmp', 'qa-catalogo');
mkdirSync(TMP, {recursive: true});
const catalogo = JSON.parse(readFileSync(join(RAIZ, 'servidor', 'catalogo3d.json'), 'utf8')).piezas;

// Tandas: por familia y tipo, para que las hojas salgan ordenadas y para que ningún buque encoja las piezas de tierra
// (junto a un buque, las de tierra se pintan a la mitad: src/modelos3d.ts).
const ORDEN = ['avion', 'helicoptero', 'dron', 'misil', 'defensa', 'lanzador', 'blindado', 'buque', 'submarino', 'mercante',
  'monumento', 'espacio', 'ciudad', 'energia', 'transporte', 'urbano'];
const piezas = catalogo.filter((p) => !solo || solo.includes(p.clave))
  .sort((a, b) => (ORDEN.indexOf(a.tipo) - ORDEN.indexOf(b.tipo)) || a.clave.localeCompare(b.clave));
const naval = (p) => p.naval;
const tandas = [];
for (const p of piezas) {
  const t = tandas.at(-1);
  if (t && t.length < 15 && naval(t[0]) === naval(p) && t[0].familia === p.familia && (p.tipo === 'helicoptero' || p.tipo === 'dron')
    === (t[0].tipo === 'helicoptero' || t[0].tipo === 'dron')) t.push(p);
  else tandas.push([p]);
}

// Tierra: llanura de Kazajistán (sin rótulos ni costas cerca). Mar: el Mediterráneo central abierto.
const CENTRO_TIERRA = [66.5, 47.2];
const CENTRO_MAR = [18.2, 34.6];
const ZOOM = 6.8;
const COLS = 5;
const proyecto = (centro, inclinacion, rumbo, elementos) => ({
  version: 1, esquema: 2, id: 'qa-catalogo', creado: '2026-10-17T00:00:00.000Z', nombre: 'Prueba del catálogo 3D', ancho: 1920, alto: 1080,
  fps: 30, duracion: 4, estilo: 'atlas',
  opciones: {relieve: true, terreno3d: false, exageracion: 1.4, globo: false, etiquetasPaises: false, soloHistoria: true, modelos3d: true,
    ciudades: false, rios: false, provincias: false, mares: false, colorearPaises: false, grano: 0, vineta: 0, desenfoque: 0, etalonaje: 0,
    idioma: 'es'},
  fuente: '', preset: null, marca: null,
  // Dos tomas iguales: sin la deriva que sigue a la última toma, el fondo no se mueve entre dos instantes.
  camara: [{id: 'k0', t: 0, centro, zoom: ZOOM, rumbo, inclinacion, curva: 'lineal', vuelo: false},
    {id: 'k1', t: 4, centro, zoom: ZOOM, rumbo, inclinacion, curva: 'lineal', vuelo: false}],
  elementos,
});
const pin = (p, en, i, pais) => ({id: `qa${i}`, desde: 0, hasta: null, oculto: false, tipo: 'pin', nombre: p.nombre, en, texto: '',
  color: '#C74227', estilo: 'ficha', etiqueta: 'ninguna', icono: p.clave, fondo: 'color', tamano: 1, fundido: 0, forma: 'unidad',
  ...(pais ? {pais} : {}), rumbo: 0});

const {pag, cerrar, errores} = await abrirEditor({ancho: 1920, alto: 1200, escala: 2});
// Rejilla de posiciones (lon, lat) que cae dentro del encuadre del mapa a ZOOM.
const rejilla = async (centro, n) => pag.evaluate(([centro, n, COLS]) => {
  const map = window.mm.map;
  const c = map.getContainer();
  const filas = Math.ceil(n / COLS);
  const [w, h] = [c.clientWidth, c.clientHeight];
  const pts = [];
  for (let i = 0; i < n; i++) {
    const x = w * ((i % COLS) + 0.5) / COLS;
    const y = h * (Math.floor(i / COLS) + 0.55) / Math.max(3, filas);
    const ll = map.unproject([x, y]);
    pts.push([+ll.lng.toFixed(4), +ll.lat.toFixed(4)]);
  }
  return pts;
}, [centro, n, COLS]);

const pintar = async (p, t = 1) => {
  await pag.evaluate(async ([p, t]) => {
    window.mm.cargarProyecto(p, false);
    window.mm.irA(t);
    const map = window.mm.map;
    map.triggerRepaint();
    await new Promise((ok) => map.once('idle', ok));
    for (let i = 0; i < 3; i++) await new Promise((ok) => requestAnimationFrame(ok));
  }, [p, t]);
  return (await pag.locator('#mapa').screenshot()).toString('base64');
};
const proyectar = (pts) => pag.evaluate((pts) => pts.map((ll) => {
  const q = window.mm.map.project(ll);
  return [q.x, q.y];
}), pts);

// Diferencias por celda entre dos imágenes (cenitales): caja de lo que no es sombra (sombra = mismo color, más oscuro).
const medirCeldas = (a, b, centros, radio, soloCambio = false) => pag.evaluate(async ([a, b, centros, radio, soloCambio]) => {
  const leer = async (u) => {
    const img = new Image();
    img.src = `data:image/png;base64,${u}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d', {willReadFrequently: true});
    g.drawImage(img, 0, 0);
    return g.getImageData(0, 0, c.width, c.height);
  };
  const [A, B] = [await leer(a), await leer(b)];
  const dpr = A.width / document.getElementById('mapa').clientWidth;
  return centros.map(([cx, cy]) => {
    let [x0, y0, x1, y1, n] = [1e9, 1e9, -1, -1, 0];
    let cambio = 0;
    for (let y = Math.max(0, Math.round((cy - radio) * dpr)); y < Math.min(A.height, (cy + radio) * dpr); y++) {
      for (let x = Math.max(0, Math.round((cx - radio) * dpr)); x < Math.min(A.width, (cx + radio) * dpr); x++) {
        const i = (y * A.width + x) * 4;
        const [r1, g1, b1] = [A.data[i], A.data[i + 1], A.data[i + 2]];
        const [r0, g0, b0] = [B.data[i], B.data[i + 1], B.data[i + 2]];
        const d = Math.abs(r1 - r0) + Math.abs(g1 - g0) + Math.abs(b1 - b0);
        if (d < 24) continue;
        cambio++;
        if (soloCambio) continue;
        // Sombra: el fondo oscurecido por un mismo factor (± un poco de color).
        const k = (r1 + g1 + b1 + 1) / (r0 + g0 + b0 + 1);
        const des = Math.abs(r1 - r0 * k) + Math.abs(g1 - g0 * k) + Math.abs(b1 - b0 * k);
        if (k < 0.95 && des < 22) continue;
        n++;
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
    }
    return soloCambio ? {cambio} : n ? {ancho: (x1 - x0 + 1) / dpr, alto: (y1 - y0 + 1) / dpr, px: n / dpr / dpr} : {ancho: 0, alto: 0, px: 0};
  });
}, [a, b, centros, radio, soloCambio]);

// Píxeles de la pieza que cambian entre dos instantes (rotores): dentro de la pieza en alguno de los dos.
const girosCeldas = (a1, v1, a2, v2, centros, radio) => pag.evaluate(async ([imgs, centros, radio]) => {
  const leer = async (u) => {
    const img = new Image();
    img.src = `data:image/png;base64,${u}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d', {willReadFrequently: true});
    g.drawImage(img, 0, 0);
    return g.getImageData(0, 0, c.width, c.height).data;
  };
  const [A1, V1, A2, V2] = await Promise.all(imgs.map(leer));
  const W = Math.round(document.getElementById('mapa').clientWidth * window.devicePixelRatio);
  const dpr = window.devicePixelRatio;
  const dif = (P, Q, i) => Math.abs(P[i] - Q[i]) + Math.abs(P[i + 1] - Q[i + 1]) + Math.abs(P[i + 2] - Q[i + 2]);

  return centros.map(([cx, cy]) => {
    let [dentro, cambia] = [0, 0];
    for (let y = Math.round((cy - radio) * dpr); y < (cy + radio) * dpr; y++) {
      for (let x = Math.round((cx - radio) * dpr); x < (cx + radio) * dpr; x++) {
        if (x < 0 || y < 0 || x >= W) continue;
        const i = (y * W + x) * 4;
        // Dentro de la pieza (o de su sombra) en alguno de los dos instantes. Sin filtrar la sombra: unas palas oscuras
        // sobre el suelo claro se parecen a una sombra y se perdían.
        if (dif(A1, V1, i) < 30 && dif(A2, V2, i) < 30) continue;
        dentro++;
        if (dif(A1, A2, i) > 30) cambia++;
      }
    }
    return {dentro, cambia, fraccion: dentro ? +(cambia / dentro).toFixed(3) : 0};
  });
}, [[a1, v1, a2, v2], centros, radio]);

// Recorte de cada pieza del fotograma inclinado para la hoja de contacto.
const recortes = (u, centros, w, h) => pag.evaluate(async ([u, centros, w, h]) => {
  const img = new Image();
  img.src = `data:image/png;base64,${u}`;
  await img.decode();
  const dpr = img.width / document.getElementById('mapa').clientWidth;
  return centros.map(([cx, cy]) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    // Recorte de w × h px CSS alrededor de la pieza, ampliado al tamaño de la casilla (236 × 200).
    c.width = 236;
    c.height = 200;
    // Dentro de la imagen: junto al borde, el recorte se corre hacia dentro (antes quedaban franjas negras).
    const x0 = Math.min(Math.max(0, (cx - w / 2) * dpr), img.width - w * dpr);
    const y0 = Math.min(Math.max(0, (cy - h * 0.62) * dpr), img.height - h * dpr);
    c.getContext('2d').drawImage(img, x0, y0, w * dpr, h * dpr, 0, 0, 236, 200);
    return c.toDataURL('image/png');
  });
}, [u, centros, w, h]);

const resultados = [];
const hoja = [];
const t0 = Date.now();
try {
  for (const [it, tanda] of tandas.entries()) {
    const centro = naval(tanda[0]) ? CENTRO_MAR : CENTRO_TIERRA;
    // Cámara cenital para medir y para fijar la rejilla.
    await pintar(proyecto(centro, 0, 0, []));
    const vacio = (await pag.locator('#mapa').screenshot()).toString('base64');
    const pts = await rejilla(centro, tanda.length);
    const els = tanda.map((p, i) => pin(p, pts[i], i, p.pintura ? p.origen : undefined));
    const antes = errores.length;
    const cenital = await pintar(proyecto(centro, 0, 0, els));
    const centros = await proyectar(pts);
    const medidas = await medirCeldas(cenital, vacio, centros, 100);
    // Rotores: dos fotogramas inclinados (de canto se ve girar también la hélice propulsora, que desde arriba no cambia)
    // a 0,12 s de distancia, en las tandas con helicópteros o drones y en la primera (aviones: referencia, sin rotores).
    let giros = null;
    if (it === 0 || tanda.some((p) => p.tipo === 'helicoptero' || p.tipo === 'dron')) {
      // A tamaño 2,5: las palas de un dron pequeño ocupan entonces bastantes píxeles para medirlas.
      const grandes = els.map((e) => ({...e, tamano: 2.5}));
      const [a1, v1, a2, v2] = [await pintar(proyecto(centro, 52, 18, grandes), 1), await pintar(proyecto(centro, 52, 18, []), 1),
        await pintar(proyecto(centro, 52, 18, grandes), 1.12), await pintar(proyecto(centro, 52, 18, []), 1.12)];
      await pintar(proyecto(centro, 52, 18, grandes), 1);
      if (process.env.QA_DEPURAR) for (const [n, u] of Object.entries({a1, v1, a2, v2})) writeFileSync(join(TMP, `giro-${it}-${n}.png`), Buffer.from(u, 'base64'));
      giros = await girosCeldas(a1, v1, a2, v2, (await proyectar(pts)).map(([x, y]) => [x, y - 35]), 122);
    }
    const info = await pag.evaluate(() => ({zoom: window.mm.map.getZoom()}));
    let tiles = [];
    if (!sinHojas) {
      const incl = await pintar(proyecto(centro, 52, 18, els));
      tiles = await recortes(incl, await proyectar(pts), 165, 140);
    }
    const consola = errores.slice(antes);
    tanda.forEach((p, i) => {
      resultados.push({clave: p.clave, tipo: p.tipo, familia: p.familia, tam: p.tam, metros: p.metros, zoom: +info.zoom.toFixed(2),
        mapa: medidas[i], ...(giros ? {giro: giros[i]} : {}), consola});
      if (tiles[i]) hoja.push({clave: p.clave, nombre: p.nombre, tipo: p.tipo, png: tiles[i], ancho: medidas[i].ancho, alto: medidas[i].alto});
    });
    console.log(`tanda ${it + 1}/${tandas.length} (${tanda[0].tipo}, ${tanda.length}) · ${Math.round((Date.now() - t0) / 1000)} s` +
      (consola.length ? ` · ${consola.length} errores` : ''));
  }

  // Pintura por país: la misma pieza con cinco países (los cinco primeros usuarios con pintura distinta).
  const muestras = ['f-16', 'leopard-2a7', 'ah-64e', 'bayraktar-tb2', 'fremm']
    .map((k) => catalogo.find((p) => p.clave === k)).filter((p) => p && new Set([p.origen, ...p.paises]).size >= 5);
  const pintura = [];
  if (!sinHojas) {
    for (const p of muestras) {
      const paises = [...new Set([p.origen, ...p.paises])].slice(0, 5);
      const centro = p.naval ? CENTRO_MAR : CENTRO_TIERRA;
      await pintar(proyecto(centro, 0, 0, []));
      const pts = await rejilla(centro, 5);
      const els = paises.map((pais, i) => ({...pin(p, pts[i], i, pais), tamano: 1.6}));
      const incl = await pintar(proyecto(centro, 40, 18, els));
      const tiles = await recortes(incl, await proyectar(pts), 165, 140);
      tiles.forEach((png, i) => pintura.push({clave: p.clave, nombre: `${p.clave} · ${paises[i]}`, png}));
    }
  }

  const previos = fusionar && existsSync(join(TMP, 'mapa.json')) ? JSON.parse(readFileSync(join(TMP, 'mapa.json'), 'utf8')) : [];
  const nuevas = new Set(resultados.map((r) => r.clave));
  writeFileSync(join(TMP, 'mapa.json'), JSON.stringify([...previos.filter((r) => !nuevas.has(r.clave)), ...resultados], null, 1));
  if (!sinHojas) {
    // Hojas de contacto: 6 columnas × 10 filas por hoja, con la clave y lo medido en píxeles.
    const POR_HOJA = 60;
    const grupos = [];
    for (let i = 0; i < hoja.length; i += POR_HOJA) grupos.push(hoja.slice(i, i + POR_HOJA));
    grupos.push(pintura);
    for (const [n, g] of grupos.entries()) {
      const esPintura = n === grupos.length - 1;
      const jpg = await pag.evaluate(async ([g, titulo, esPintura]) => {
        const [W, H, cols] = [236, 222, esPintura ? 5 : 6];
        const c = document.createElement('canvas');
        c.width = cols * W;
        c.height = Math.ceil(g.length / cols) * H + 44;
        const x2 = c.getContext('2d');
        x2.fillStyle = '#141414';
        x2.fillRect(0, 0, c.width, c.height);
        x2.fillStyle = '#fff';
        x2.font = '600 22px sans-serif';
        x2.fillText(titulo, 14, 30);
        for (const [i, t] of g.entries()) {
          const img = new Image();
          img.src = t.png;
          await img.decode();
          const [x, y] = [(i % cols) * W, 44 + Math.floor(i / cols) * H];
          x2.drawImage(img, x + 1, y, W - 2, 200);
          x2.fillStyle = 'rgba(0,0,0,0.78)';
          x2.fillRect(x + 1, y + 200, W - 2, 22);
          x2.fillStyle = '#fff';
          x2.font = '13px sans-serif';
          const txt = esPintura ? t.nombre : `${t.clave}${t.ancho ? ` · ${Math.round(Math.max(t.ancho, t.alto))} px` : ''}`;
          x2.fillText(txt.slice(0, 34), x + 6, y + 216);
        }
        return c.toDataURL('image/jpeg', 0.84);
      }, [g, esPintura ? 'Pintura por país (la misma pieza con cinco países, en el editor)'
        : `Catálogo 3D en el editor · hoja ${n + 1} de ${grupos.length - 1} · ${g[0].tipo} … ${g.at(-1).tipo}`, esPintura]);
      const nombre = esPintura ? 'qa-catalogo-pintura.jpg' : `qa-catalogo-${String(n + 1).padStart(2, '0')}.jpg`;
      writeFileSync(join(RAIZ, 'docs', 'img', nombre), Buffer.from(jpg.split(',')[1], 'base64'));
      console.log(`→ docs/img/${nombre}`);
    }
  }
  console.log(`${resultados.length} piezas en el mapa · errores de consola: ${errores.length}`);
  for (const e of errores) console.log('  ', e);
} finally {
  await cerrar();
}

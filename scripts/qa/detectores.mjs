// Detectores del cazador de errores (scripts/qa/cazar.mjs). Cada uno mira UN fotograma (o el caso entero) y da hallazgos
// medibles, sin ojo humano: {codigo, gravedad, t, detalle, sospechoso}. Umbrales calibrados con fotogramas reales
// (docs/qa/README.md, «Calibración»): ajustarlos aquí, nunca en un caso concreto.
import {firmaEspanol, firmaIngles} from '../firmas-idioma.mjs';

/** Gravedad: alta = se ve mal en el vídeo final; media = puede verse mal; baja = a revisar. */
export const GRAVEDAD = {alta: 3, media: 2, baja: 1};

/** Archivo donde suele estar la causa de cada tipo de hallazgo (punto de partida para quien lo arregle). */
export const SOSPECHOSO = {
  NEGRO: 'src/exportar.ts (Renderizador.fotograma) · src/estilos.ts',
  VACIO: 'src/exportar.ts (Renderizador.fotograma) · src/estilos.ts',
  PLANO: 'src/estilos.ts (capas de detalle por zoom) · src/capas.ts',
  SIN_CIUDAD: 'src/ciudad-2d.ts / src/ciudad-edificios3d.ts (encendido por zoom) · src/estilos.ts (opciones.ciudad)',
  CORTADO: 'src/overlay.ts (títulos, leyenda, fuente) · src/capas.ts (encajarRotulos, zonaUtilRotulos)',
  SOLAPE: 'src/capas.ts (encajarRotulos: obstáculos) · src/overlay.ts (panelesOverlay)',
  SOLAPE_MAPA: 'src/capas.ts (regla 16: nombres tapados) · src/overlay.ts',
  IDIOMA: 'src/textos-video.ts · public/escenarios/textos-en.json · src/capas.ts (name_en / nombre_en)',
  FUERA: 'servidor/planos-cine.mjs (encuadre) · servidor/legibilidad.mjs (vidas recortadas al plano)',
  LAVADO: 'src/overlay.ts (etalonaje, viñeta) · src/estilos.ts (paleta)',
  BLANCO: 'servidor/cuadros-blancos.mjs (regla 18) · src/capas.ts (iconos)',
  CONSOLA: 'ver la pila del error',
  LENTO: 'src/exportar.ts (espera de datos) · red de teselas',
  CUELGUE: 'src/exportar.ts (Renderizador.iniciar / fotograma) · red de teselas',
};

/** Umbrales. Medidos sobre la imagen reducida a 320 px de ancho (luminancia 0–1). */
export const UMBRAL = {
  negro: 0.04, // luminancia media por debajo: fotograma negro
  vacio: 0.02, // desviación típica por debajo: un color liso
  planoZoom: 9, // a partir de este zoom el suelo debe tener detalle (calles, campos, relieve)
  planoCeldas: 0.8, // fracción de celdas 8×8 sin detalle para llamarlo plano
  ciudadZoom: 10.5, // a partir de este zoom una ciudad grande en cuadro tiene que verse como ciudad
  ciudadPob: 500000, // población mínima para exigirlo
  rango: 0.3, // p98 − p2 de luminancia por debajo: contraste lavado (sin género conocido; ver contrasteLavado)
  rangoCarta: 0.12, // cartografía: entre las láminas reales (< 0,10) y el mapa real más plano con contenido (0,13–0,14)
  rangoOscuro: 0.2, // foto y noche: plano Y claro (velo); oscuro y plano es la selva o la noche reales
  mediaVelo: 0.25, // luminancia media desde la que un cuadro de foto o de noche plano está velado
  saturacion: 0.045, // saturación media por debajo (estilos de color)
  marAbierto: 0.85, // fracción del cuadro en tono de agua a partir de la que es mar abierto (liso legítimo)
  rangoMonocromo: 0.45, // un cuadro sin color pero con este contraste es un monocromo buscado (vista térmica)
  margenCaja: 4, // px de 1080 que puede salirse una caja de texto
  solape: 0.2, // fracción de la caja menor que tapa otra
  segundosFoto: 240, // segundos por fotograma (render por software) a partir de los que es lento
};
// Estilos que son grises o de papel a propósito: no cuentan como lavados por falta de color.
const IMAGEN = new Set(['hiperreal', 'satelite', 'tierra']);
const SIN_COLOR = new Set(['grabado', 'minimal', 'documental', 'noche', 'luces', 'noche-dramatica']);
// Estilos de noche (src/luces-noche.ts): el suelo sin luces es oscuro y casi liso (Black Marble del Congo: 98 % de celdas
// planas; tierra a la luz de la luna en ISS023-E-29061: desviación por bloques 0,011). Ver nocheSinLuces.
const NOCHE = new Set(['luces', 'noche', 'noche-dramatica']);
/**
 * ¿Contraste lavado? Por género (16-11, barrido de los 16 estilos: ~40 avisos LAVADO). Calibrado con referentes REALES del
 * mismo sitio y escala medidos con la misma cuenta (execution/medir_contraste.py, execution/referentes_contraste.py;
 * cifras y malos conocidos en scripts/qa/calibracion-lavado.json, prueba scripts/qa/prueba-lavado-genero.mjs):
 *  · Foto y noche: la selva real es oscura y plana (Esri y EOX del Congo a z6–z14: p98 − p2 0,03–0,14 con media
 *    0,17–0,21; Blue Marble 0,08; Black Marble 0,02; tierra a la luz de la luna 0,06). Lavado es plano Y claro: el velo
 *    (bruma, etalonaje que levanta los negros) sube la media. Las fotos reales de ciudad dan 0,21–0,92.
 *  · Cartografía (papel y tinta): los mapas profesionales reales de las mismas ciudades (National Geographic, Esri Topo y
 *    relieve, OpenTopoMap, Positron, Liberty y Bright de OpenFreeMap capturados en la geometría del barrido) dan
 *    0,14–0,95 (Positron a z17, calles grises sobre manzanas blancas: 0,14); en la selva, a z10–z17, son una LÁMINA de
 *    un tono (Esri Topo, Liberty y Positron: 0,00–0,07), que aquí se avisa (y el detector de baches caza por liso): el
 *    género se supera con datos. El umbral queda entre las dos (0,12): un velo que quita la mitad del contraste a un mapa
 *    real de ≤ 0,24 cae (Positron real de Nueva York a z17, 0,14 → 0,07).
 *  · Sin estilo conocido (ensayos, piezas sueltas): el umbral de siempre.
 */
export const contrasteLavado = (estilo, m) => {
  if (IMAGEN.has(estilo) || NOCHE.has(estilo)) return m.rango < UMBRAL.rangoOscuro && m.media >= UMBRAL.mediaVelo;
  if (estilo) return m.rango < UMBRAL.rangoCarta;
  return m.rango < UMBRAL.rango;
};

const corta = (a, b) => {
  const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
  const h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  return w > 0 && h > 0 ? w * h : 0;
};
const area = (a) => Math.max(1, (a[2] - a[0]) * (a[3] - a[1]));
const recorta = (s, n = 60) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));

/**
 * Hallazgos de un fotograma.
 * f: {t, medidas, cajas, info} — medidas de los píxeles (medirFoto), cajas de texto del motor (eeTextosReel, px de un
 * cuadro de 1080 de ancho) e info del mapa en ese segundo (zoom, rótulos, ciudades y elementos proyectados).
 */
export const detectarFotograma = (caso, f) => {
  const out = [];
  const add = (codigo, gravedad, detalle, extra = {}) => out.push({codigo, gravedad, t: f.t, detalle, sospechoso: SOSPECHOSO[codigo], ...extra});
  const m = f.medidas;
  const p = caso.proyecto;
  const zoom = f.info?.zoom ?? 0;
  if (m) {
    if (m.media < UMBRAL.negro || m.negro > 0.92) add('NEGRO', 'alta', `fotograma negro (luminancia media ${m.media.toFixed(3)})`);
    else if (m.desv < UMBRAL.vacio) add('VACIO', 'alta', `fotograma de un solo color (desviación ${m.desv.toFixed(3)})`);
    // Mar abierto: el oleaje real es suave en celdas de 8×8 (Pacífico hiperreal 12-11); el mar azul liso de verdad lo
    // sigue cazando BACHE (liso/mancha de execution/detector_bache.py), que no lo exime.
    // Noche sin luces (15-11): cuadro oscuro, sin luz cálida de ciudad y sin ciudad grande en cuadro (si la hay, TIENE que
    // verse su luz). Es la realidad medida, no un fallo: no cuenta como plano (execution/detector_bache.py noche_sin_luces).
    const nocheSinLuces = NOCHE.has(p.estilo) && m.media < 0.2 && (m.calida ?? 1) < 0.005 && !(f.info?.ciudades ?? []).length;
    if (zoom >= UMBRAL.planoZoom && m.celdasPlanas > UMBRAL.planoCeldas && (m.agua ?? 0) < UMBRAL.marAbierto && !nocheSinLuces) {
      add('PLANO', 'media', `textura plana a zoom ${zoom.toFixed(1)}: ${Math.round(m.celdasPlanas * 100)} % del cuadro sin detalle`);
    }
    // Contraste por género (contrasteLavado): calibrado con mapas y fotos reales del mismo sitio y escala.
    // Un plano de mar abierto (oscuro y liso: Honolulu a z 6,6) tampoco es «lavado»: lavado es claro y sin contraste.
    // Mar abierto (≥ 85 % del cuadro en tono de agua: la recuperación de Starship en el golfo a z 8,7) es liso por
    // naturaleza: no es lavado. Un relleno de país que llena el cuadro (la URSS roja a z 6,6) sí cuenta.
    const marAbierto = (m.agua ?? 0) >= UMBRAL.marAbierto;
    // Monocromo con contraste fuerte (vista térmica/FLIR en gris de la ficha técnica, p98 − p2 ≥ 0,45) es un efecto
    // buscado; «color apagado» es poco color Y poco contraste.
    const monocromoBuscado = m.rango >= UMBRAL.rangoMonocromo;
    if (marAbierto) { /* mar abierto: liso legítimo */ } else if (contrasteLavado(p.estilo, m)) add('LAVADO', m.rango < 0.12 && m.media > 0.45 ? 'media' : 'baja', `contraste lavado (p98 − p2 = ${m.rango.toFixed(2)})`);
    else if (!SIN_COLOR.has(p.estilo) && !monocromoBuscado && m.sat < UMBRAL.saturacion && m.media > 0.25) add('LAVADO', 'baja', `color apagado (saturación media ${m.sat.toFixed(3)})`);
    for (const q of m.blancos ?? []) add('BLANCO', 'alta', `cuadro blanco macizo de ${q.ancho}×${q.alto} px en (${q.x}, ${q.y})`);
    if (zoom >= UMBRAL.ciudadZoom) {
      for (const c of m.ciudades ?? []) {
        // Estilos de imagen de satélite: la ciudad viene en la foto. En los demás, el mapa tiene que pintar lo urbano
        // (calles, edificios, usos): se cuenta en el propio mapa (ganchos de cazar.mjs), no en los píxeles, porque el
        // sombreado del relieve y los rótulos dan tanto «detalle» como una ciudad (calibrado: Bogotá a z 12,3 sin
        // ciudad daba 0,49 de bordes por el relieve andino y el cohete).
        if (c.pob < UMBRAL.ciudadPob || IMAGEN.has(p.estilo) || (c.urbano ?? 1) > 0) continue;
        add('SIN_CIUDAD', 'alta', `${c.nombre} (${(c.pob / 1e6).toFixed(1)} M hab.) en cuadro a zoom ${zoom.toFixed(1)} sin nada urbano pintado ` +
          `(0 calles, edificios o usos del suelo alrededor)`, {marca: {x: c.x, y: c.y, r: 0.08}});
      }
    }
  }
  // Cajas de texto del motor (overlay y rótulos del reel), en px de un cuadro de 1080 de ancho.
  const H = (1080 * p.alto) / p.ancho;
  const cajas = (f.cajas ?? []).filter((c) => c?.caja && String(c.texto ?? '').trim());
  for (const c of cajas) {
    const [x0, y0, x1, y1] = c.caja;
    const sale = Math.max(-x0, -y0, x1 - 1080, y1 - H);
    if (c.recortado || sale > UMBRAL.margenCaja) {
      add('CORTADO', 'alta', `${c.tipo} «${recorta(c.texto)}» ${c.recortado ? 'recortado' : `se sale ${Math.round(sale)} px del cuadro`}`,
        {caja: c.caja});
    }
  }
  for (let i = 0; i < cajas.length; i++) {
    for (let j = i + 1; j < cajas.length; j++) {
      const a = cajas[i], b = cajas[j];
      const s = corta(a.caja, b.caja) / Math.min(area(a.caja), area(b.caja));
      if (s > UMBRAL.solape && a.texto !== b.texto) {
        add('SOLAPE', 'media', `${a.tipo} «${recorta(a.texto, 40)}» pisa ${b.tipo} «${recorta(b.texto, 40)}» (${Math.round(s * 100)} %)`, {caja: a.caja});
      }
    }
  }
  // Rótulos de MapLibre visibles bajo una caja del overlay (regla 16: deberían apagarse).
  const info = f.info;
  if (info?.W) {
    const k = 1080 / info.W;
    for (const r of info.simbolos ?? []) {
      if (!r.visible || r.texto.length < 3) continue;
      const w = r.texto.length * r.tam * 0.55 * k, h = r.tam * 1.2 * k;
      const rc = [r.x * k - w / 2, r.y * k - h / 2, r.x * k + w / 2, r.y * k + h / 2];
      for (const c of cajas) {
        if (c.tipo === 'rotulo' || c.tipo === 'cartela') continue;
        const s = corta(rc, c.caja) / area(rc);
        // Códigos de 3 letras (GEO, ARM) en sus capas cortas: casi siempre ya tapados por el fundido del título.
        if (s > 0.5) add('SOLAPE_MAPA', r.texto.length <= 3 ? 'baja' : 'media', `nombre del mapa «${recorta(r.texto, 30)}» bajo ${c.tipo} «${recorta(c.texto, 30)}»`, {caja: rc});
      }
    }
    // Elementos con texto vivos en este segundo cuyo punto queda fuera del cuadro.
    for (const e of info.elementos ?? []) {
      if (e.dentro) continue;
      add('FUERA', 'media', `${e.tipo} «${recorta(e.texto, 40)}» vivo con su punto fuera del cuadro (${Math.round(e.x)}, ${Math.round(e.y)} de ${info.W}×${info.H})`);
    }
  }
  // Idioma: textos que pinta el overlay y nombres de países, mares y épocas del mapa (las ciudades son nombres propios).
  const textos = new Set([...(f.info?.textos ?? []).filter((x) => x.length >= 3), ...cajas.map((c) => c.texto),
    ...(info?.simbolos ?? []).filter((r) => r.visible && /pais|etiquet|epoca|mar/.test(r.capa) && !/ciudad|capital/.test(r.capa)).map((r) => r.texto)]);
  for (const x of textos) {
    const firma = caso.idioma === 'en' ? firmaEspanol(x) : firmaIngles(x);
    if (firma) add('IDIOMA', 'alta', `texto en ${caso.idioma === 'en' ? 'español' : 'inglés'} en un vídeo en ${caso.idioma === 'en' ? 'inglés' : 'español'}: «${recorta(x, 70)}» (firma «${firma}»)`);
  }
  return out;
};

/**
 * Corte de red pasajero contra un servidor EXTERNO (teselas de S3, OSM…): no es un fallo de la app (MapLibre sigue con la
 * tesela madre). Lo de 127.0.0.1/localhost (nuestro servidor) y las respuestas HTTP con código (404, 500) sí cuentan.
 */
export const esCorteRedExterna = (txt, url) =>
  /net::ERR_(EMPTY_RESPONSE|TIMED_OUT|CONNECTION_RESET|CONNECTION_CLOSED|NETWORK_CHANGED|INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|TUNNEL_CONNECTION_FAILED|PROXY_CONNECTION_FAILED|CONTENT_LENGTH_MISMATCH|INCOMPLETE_CHUNKED_ENCODING|HTTP2_PROTOCOL_ERROR|CONNECTION_ABORTED)\b/.test(txt)
  && /^https?:\/\//.test(url) && !/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/)/.test(url);

/** Hallazgos del caso entero: errores de consola, tiempos. */
export const detectarCaso = (caso, r) => {
  const out = [];
  for (const e of r.errores ?? []) out.push({codigo: 'CONSOLA', gravedad: 'alta', t: null, detalle: recorta(e, 220), sospechoso: SOSPECHOSO.CONSOLA});
  if (r.cuelgue) out.push({codigo: 'CUELGUE', gravedad: 'alta', t: null, detalle: r.cuelgue, sospechoso: SOSPECHOSO.CUELGUE});
  else if (r.segundosPorFoto > UMBRAL.segundosFoto) {
    out.push({codigo: 'LENTO', gravedad: 'media', t: null, detalle: `${Math.round(r.segundosPorFoto)} s por fotograma (umbral ${UMBRAL.segundosFoto} s, render por software)`,
      sospechoso: SOSPECHOSO.LENTO});
  }
  return out;
};

/**
 * Medidas de los píxeles de un fotograma. Corre DENTRO del navegador (se pasa como texto): sin imports ni cierres.
 * url: data URL del fotograma; ciudades: [{nombre, pob, x, y}] con x/y en fracción del cuadro; fnBlancos: texto de
 * cuadrosBlancos (servidor/cuadros-blancos.mjs).
 */
export async function medirFoto(url, ciudades, fnBlancos) {
  const img = await createImageBitmap(await (await fetch(url)).blob());
  const grande = new OffscreenCanvas(img.width, img.height).getContext('2d');
  grande.drawImage(img, 0, 0);
  const blancos = new Function(`return (${fnBlancos})`)()(grande.getImageData(0, 0, img.width, img.height).data, img.width, img.height);
  const w = 320, h = Math.round((img.height * w) / img.width);
  const c = new OffscreenCanvas(w, h).getContext('2d');
  c.drawImage(img, 0, 0, w, h);
  const d = c.getImageData(0, 0, w, h).data;
  const L = new Float32Array(w * h);
  let suma = 0, suma2 = 0, sat = 0, negro = 0, agua = 0, calida = 0;
  const hist = new Uint32Array(256);
  for (let i = 0, k = 0; k < L.length; i += 4, k++) {
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    L[k] = l;
    suma += l;
    suma2 += l * l;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    sat += mx > 0 ? (mx - mn) / mx : 0;
    if (l < 0.03) negro++;
    // Luz de ciudad: encendida y cálida (los rótulos blancos no cuentan).
    if (l > 0.3 && r > b + 0.08) calida++;
    // Agua de mapa: tono azul/cian (azul por encima del rojo con algo de color). Un plano de mar abierto es liso a propósito.
    if (b > r + 0.06 && mx - mn > 0.08) agua++;
    hist[Math.min(255, Math.round(l * 255))]++;
  }
  const n = L.length;
  const media = suma / n;
  const pct = (q) => {
    let acc = 0;
    for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= q * n) return i / 255; }
    return 1;
  };
  // Bordes: diferencia con el vecino de la derecha y el de abajo por encima de 0,05 (calles, costas, relieve, letras).
  const borde = new Uint8Array(n);
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const k = y * w + x;
      if (Math.abs(L[k] - L[k + 1]) + Math.abs(L[k] - L[k + w]) > 0.05) borde[k] = 1;
    }
  }
  let bordes = 0;
  for (let k = 0; k < n; k++) bordes += borde[k];
  // Celdas planas: 8 × 8 celdas con < 2 % de bordes y desviación < 0,02.
  let planas = 0;
  for (let cy = 0; cy < 8; cy++) {
    for (let cx = 0; cx < 8; cx++) {
      let b = 0, s = 0, s2 = 0, m = 0;
      for (let y = Math.floor((cy * h) / 8); y < Math.floor(((cy + 1) * h) / 8); y++) {
        for (let x = Math.floor((cx * w) / 8); x < Math.floor(((cx + 1) * w) / 8); x++) {
          const k = y * w + x;
          b += borde[k]; s += L[k]; s2 += L[k] * L[k]; m++;
        }
      }
      const de = Math.sqrt(Math.max(0, s2 / m - (s / m) ** 2));
      if (b / m < 0.02 && de < 0.02) planas++;
    }
  }
  // Ventana de cada ciudad grande en cuadro: radio 8 % del lado corto.
  const rad = Math.round(0.08 * Math.min(w, h));
  const ciud = ciudades.map((q) => {
    const X = Math.round(q.x * w), Y = Math.round(q.y * h);
    let b = 0, m = 0;
    for (let y = Math.max(0, Y - rad); y < Math.min(h - 1, Y + rad); y++) {
      for (let x = Math.max(0, X - rad); x < Math.min(w - 1, X + rad); x++) { b += borde[y * w + x]; m++; }
    }
    return {...q, bordes: m ? b / m : 0};
  });
  return {media, desv: Math.sqrt(Math.max(0, suma2 / n - media * media)), sat: sat / n, agua: agua / n, negro: negro / n, calida: calida / n, p2: pct(0.02), p98: pct(0.98),
    rango: pct(0.98) - pct(0.02), bordes: bordes / n, celdasPlanas: planas / 64, ciudades: ciud, blancos, ancho: img.width, alto: img.height};
}

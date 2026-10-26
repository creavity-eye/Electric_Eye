// Pestaña «Historia»: todo lo histórico del editor a la vista, sin escribir en el chat.
//
// 1) Épocas: año (deslizador + campo, 3000 a. C.–1994) con la vista previa de las fronteras de ese año (src/epocas.ts,
//    historical-basemaps) y «Usar en el proyecto» (la misma época de toda la pieza que el desplegable «Época» de la barra).
// 2) Batallas: las cuatro pruebas de la plantilla «Batalla histórica» (scripts/plantillas/proyectos, Cannas, Gaugamela,
//    Hastings y Waterloo) en 16:9 o 9:16, con su miniatura revisada (docs/img/plantilla-batalla-historica-*.jpg).
// 3) Personajes: el buscador de líderes del catálogo (src/personajes-catalogo.ts, el mismo que la herramienta «Personaje»).
// 4) Ejércitos y piezas de época (src/ejercitos-antiguos.ts, vía el catálogo 3D).
// 5) Arsenal por país (servidor/arsenales-nucleo.mjs, el mismo botón que el inspector).
// Aquí solo hay interfaz: cada acción llama a la función de main.ts que ya hacía eso en el editor.
import './historia.css';
import ARSENALES from '../servidor/datos/arsenales.json';
import {datosTarjeta, type FichaPersonaje} from '../servidor/personajes.mjs';
import {ANIOS_EPOCA, anioConDatos, geojsonEpoca, textoAnio} from './epocas';
import {EJERCITOS_ANTIGUOS, type Epoca} from './ejercitos-antiguos';
import {buscarEnCatalogo, cargarPersonajes} from './personajes-catalogo';
import type {Proyecto} from './proyecto';

interface Opciones {
  usarEpoca: (anio: number) => void;
  abrirProyecto: (datos: Proyecto) => void;
  anadirPersonaje: (f: FichaPersonaje) => Promise<void>;
  anadirPieza: (clave: string) => void;
  colocarArsenal: (iso: string) => void;
}

const MIN = ANIOS_EPOCA[0];
const MAX = ANIOS_EPOCA[ANIOS_EPOCA.length - 1];

// Proyectos y miniaturas de la plantilla «Batalla histórica» (los mismos archivos que revisa scripts/noche/verificar.mjs).
const PROYECTOS = import.meta.glob('../scripts/plantillas/proyectos/batalla-historica*.json', {import: 'default'}) as
  Record<string, () => Promise<Proyecto>>;
const MINIATURAS = import.meta.glob('../docs/img/plantilla-batalla-historica*-{16x9,9x16}.jpg', {query: '?url', import: 'default', eager: true}) as
  Record<string, string>;
const BATALLAS = [
  {id: '', nombre: 'Cannas', anio: '216 a. C.', bandos: 'Cartago contra Roma'},
  {id: 'gaugamela', nombre: 'Gaugamela', anio: '331 a. C.', bandos: 'Macedonia contra Persia'},
  {id: 'hastings', nombre: 'Hastings', anio: '1066', bandos: 'Normandos contra anglosajones'},
  {id: 'waterloo', nombre: 'Waterloo', anio: '1815', bandos: 'Francia contra la Séptima Coalición'},
];
type Formato = '16x9' | '9x16';
const base = (id: string) => `batalla-historica${id ? `-${id}` : ''}`;

const crear = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
  const n = document.createElement(tag);
  if (clase) n.className = clase;
  if (texto) n.textContent = texto;
  return n;
};
const boton = (texto: string, clase = '', titulo = '') => {
  const b = crear('button', clase, texto);
  b.type = 'button';
  if (titulo) b.title = titulo;
  return b;
};
const confirmarBoton = (b: HTMLButtonElement, texto = '✓ Añadido') => {
  const antes = b.textContent;
  b.textContent = texto;
  b.classList.add('his-hecho');
  setTimeout(() => {
    b.textContent = antes;
    b.classList.remove('his-hecho');
  }, 1600);
};

// ── Vista previa de las fronteras (equirectangular, mundo entero) ───────────────────────────
type Anillo = number[][];
const tono = (id: string) => {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 360;
};
const pintarFronteras = (cv: HTMLCanvasElement, fc: GeoJSON.FeatureCollection | null) => {
  const r = window.devicePixelRatio || 1;
  const W = cv.clientWidth || 800;
  const H = Math.round(W / 2);
  cv.width = Math.round(W * r);
  cv.height = Math.round(H * r);
  const c = cv.getContext('2d');
  if (!c) return;
  c.setTransform(r, 0, 0, r, 0, 0);
  const oscuro = document.documentElement.dataset.tema === 'oscuro';
  c.fillStyle = oscuro ? '#1b2530' : '#cfdde3';
  c.fillRect(0, 0, W, H);
  if (!fc) return;
  const x = (lon: number) => ((lon + 180) / 360) * W;
  const y = (lat: number) => ((90 - lat) / 180) * H;
  const anillos = (g: GeoJSON.Geometry): Anillo[][] =>
    g.type === 'Polygon' ? [g.coordinates as Anillo[]] : g.type === 'MultiPolygon' ? (g.coordinates as Anillo[][]) : [];
  for (const f of fc.features) {
    const pr = f.properties ?? {};
    const pols = anillos(f.geometry);
    if (!pols.length) continue;
    const id = String(pr.id ?? '');
    const sinNombre = !pr.es && !pr.en;
    c.beginPath();
    for (const pol of pols) for (const an of pol) an.forEach(([lo, la], i) => (i ? c.lineTo(x(lo), y(la)) : c.moveTo(x(lo), y(la))));
    // Las culturas (sin Estado) más apagadas que los Estados, como en el mapa del editor.
    c.fillStyle = sinNombre ? (oscuro ? '#2a2f36' : '#e9e3d6') : `hsl(${tono(id)} ${pr.cultura ? (oscuro ? 12 : 18) : (oscuro ? 30 : 42)}% ${oscuro ? 38 : 72}%)`;
    c.fill('evenodd');
    c.strokeStyle = oscuro ? 'rgba(0,0,0,.55)' : 'rgba(70,50,30,.45)';
    c.lineWidth = 0.6;
    c.stroke();
  }
  // Rótulos de las entidades más grandes (sin amontonar: se salta el que pisa a otro ya puesto).
  const rot = fc.features.filter((f) => f.properties?.tipo === 'rotulo' && f.geometry.type === 'Point' && f.properties?.nombre && !f.properties?.dup)
    .sort((a, b) => (Number(b.properties?.area) || 0) - (Number(a.properties?.area) || 0));
  const puestos: [number, number, number, number][] = [];
  c.font = `600 ${Math.max(10, Math.round(W / 95))}px system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const f of rot.slice(0, 70)) {
    const [lo, la] = (f.geometry as GeoJSON.Point).coordinates;
    const t = String(f.properties?.nombre).toUpperCase();
    const w = c.measureText(t).width + 6;
    const h = Math.max(12, W / 80);
    const cx = x(lo), cy = y(la);
    const caja: [number, number, number, number] = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
    if (puestos.some((p) => caja[0] < p[2] && caja[2] > p[0] && caja[1] < p[3] && caja[3] > p[1])) continue;
    puestos.push(caja);
    c.lineWidth = 3;
    c.lineJoin = 'round';
    c.strokeStyle = oscuro ? 'rgba(0,0,0,.75)' : 'rgba(255,255,255,.85)';
    c.strokeText(t, cx, cy);
    c.fillStyle = oscuro ? '#f2ece2' : '#2b2118';
    c.fillText(t, cx, cy);
  }
};

export const iniciarHistoria = (o: Opciones) => {
  const capa = document.getElementById('historia');
  if (!capa) return;
  let montada = false;
  const montar = () => {
    if (montada) return;
    montada = true;
    const cont = crear('div', 'gal-contenedor his-contenedor');
    const cab = crear('div', 'gal-cabecera');
    const textos = crear('div', 'gal-textos');
    textos.append(crear('h1', '', 'Historia'),
      crear('p', 'gal-sub', 'Fronteras de cualquier época, batallas listas para abrir, líderes, ejércitos de época y arsenales por país. Todo se añade al proyecto abierto en el editor.'));
    cab.append(textos);
    const indice = crear('nav', 'his-indice');
    indice.setAttribute('aria-label', 'Secciones de Historia');
    cont.append(cab, indice);
    const seccion = (id: string, titulo: string, sub: string) => {
      const s = crear('section', 'his-seccion');
      s.id = `his-${id}`;
      s.append(crear('h2', '', titulo), crear('p', 'gal-tenue his-sub', sub));
      const a = boton(titulo, 'gal-chip');
      a.addEventListener('click', () => s.scrollIntoView({behavior: 'smooth', block: 'start'}));
      indice.append(a);
      cont.append(s);
      return s;
    };

    // ── 1) Épocas ──────────────────────────────────────────────────────────────
    const sEpo = seccion('epocas', 'Épocas', `Fronteras aproximadas de ${textoAnio(MIN)} a ${MAX} (historical-basemaps, GPL-3.0). Se muestra la instantánea con datos más cercana al año elegido.`);
    const filaEpo = crear('div', 'his-fila');
    const desl = crear('input', 'his-deslizador');
    desl.type = 'range';
    desl.min = String(MIN);
    desl.max = String(MAX);
    desl.step = '1';
    desl.id = 'his-anio-deslizador';
    desl.setAttribute('aria-label', 'Año');
    const campo = crear('input', 'his-anio');
    campo.type = 'number';
    campo.min = String(MIN);
    campo.max = String(MAX);
    campo.id = 'his-anio';
    campo.title = 'Año (negativo = antes de Cristo; no hay año 0)';
    campo.setAttribute('aria-label', 'Año (negativo = a. C.)');
    const etiqueta = crear('span', 'his-etiqueta');
    etiqueta.id = 'his-anio-texto';
    const usar = boton('Usar en el proyecto', 'primario', 'Pone esta época en toda la pieza (como el desplegable «Época» de la barra) y abre el editor');
    usar.id = 'his-usar-epoca';
    filaEpo.append(desl, campo, etiqueta, usar);
    const hitos = crear('div', 'his-hitos');
    for (const a of [-323, -200, 100, 800, 1492, 1815, 1914, 1945]) {
      const b = boton(textoAnio(a), 'gal-chip');
      b.addEventListener('click', () => fijar(a));
      hitos.append(b);
    }
    const lienzo = crear('canvas', 'his-mapa');
    lienzo.id = 'his-mapa';
    const estado = crear('p', 'gal-tenue his-estado');
    sEpo.append(filaEpo, hitos, lienzo, estado);
    let anio = 1815;
    let turno = 0;
    let ultimo: GeoJSON.FeatureCollection | null = null;
    const fijar = (a: number) => {
      a = Math.round(Math.min(MAX, Math.max(MIN, a || 1)));
      if (a === 0) a = 1;
      anio = a;
      desl.value = campo.value = String(a);
      const d = anioConDatos(a);
      etiqueta.textContent = d === a ? textoAnio(a) : `${textoAnio(a)} → fronteras de ${textoAnio(d)}`;
      lienzo.dataset.anio = String(d);
      const mio = ++turno;
      estado.textContent = 'Cargando fronteras…';
      void geojsonEpoca(a).then((fc) => {
        if (mio !== turno) return;
        ultimo = fc;
        pintarFronteras(lienzo, fc);
        const n = fc ? new Set(fc.features.filter((f) => f.properties?.es).map((f) => f.properties?.id)).size : 0;
        estado.textContent = fc ? `${textoAnio(d)}: ${n} entidades con nombre. Fronteras aproximadas.` : 'No se pudieron cargar las fronteras de ese año.';
        lienzo.dataset.listo = fc ? '1' : '0';
      });
    };
    desl.addEventListener('input', () => fijar(Number(desl.value)));
    campo.addEventListener('change', () => fijar(Number(campo.value)));
    usar.addEventListener('click', () => o.usarEpoca(anio));
    new ResizeObserver(() => ultimo && pintarFronteras(lienzo, ultimo)).observe(lienzo);
    fijar(anio);

    // ── 2) Batallas ────────────────────────────────────────────────────────────
    const sBat = seccion('batallas', 'Batallas', 'Plantilla «Batalla histórica»: mapa de época, despliegue con piezas de época, maniobra y desenlace con las cifras de las fuentes. Ábrela y edítala.');
    let formato: Formato = '16x9';
    const fmt = crear('div', 'gal-formatos');
    fmt.setAttribute('role', 'group');
    fmt.setAttribute('aria-label', 'Formato');
    const rejBat = crear('div', 'gal-rejilla his-batallas');
    const pintarBatallas = () => {
      fmt.replaceChildren(...(['16x9', '9x16'] as Formato[]).map((f) => {
        const b = boton(f === '16x9' ? '▭ 16:9' : '▯ 9:16', 'gal-chip', f === '16x9' ? 'Horizontal (YouTube)' : 'Vertical (Reels, TikTok, Shorts)');
        b.dataset.formato = f;
        b.setAttribute('aria-pressed', String(f === formato));
        b.addEventListener('click', () => {
          formato = f;
          pintarBatallas();
        });
        return b;
      }));
      rejBat.replaceChildren(...BATALLAS.map((bt) => {
        const t = crear('article', 'gal-tarjeta his-batalla');
        t.dataset.batalla = bt.nombre.toLowerCase();
        const mini = crear('div', `gal-mini his-mini-${formato}`);
        const src = MINIATURAS[`../docs/img/plantilla-${base(bt.id)}-${formato}.jpg`];
        if (src) {
          const img = crear('img', 'gal-mini-h');
          img.src = src;
          img.alt = `${bt.nombre} (${formato === '16x9' ? '16:9' : '9:16'})`;
          img.loading = 'lazy';
          mini.append(img);
        }
        const cuerpo = crear('div', 'gal-cuerpo');
        const abrir = boton('Abrir', 'primario', `Carga ${bt.nombre} en el editor (${formato === '16x9' ? '16:9' : '9:16'})`);
        abrir.dataset.abrir = bt.nombre.toLowerCase();
        abrir.addEventListener('click', async () => {
          const carga = PROYECTOS[`../scripts/plantillas/proyectos/${base(bt.id)}.${formato}.json`];
          if (!carga) return;
          abrir.disabled = true;
          try {
            o.abrirProyecto(structuredClone(await carga()));
          } finally {
            abrir.disabled = false;
          }
        });
        const acc = crear('div', 'gal-acciones');
        acc.append(abrir);
        cuerpo.append(crear('h3', '', bt.nombre), crear('p', 'gal-tesis', `${bt.anio} · ${bt.bandos}`), acc);
        mini.addEventListener('click', () => abrir.click());
        t.append(mini, cuerpo);
        return t;
      }));
    };
    pintarBatallas();
    sBat.append(fmt, rejBat);

    // ── 3) Personajes ──────────────────────────────────────────────────────────
    const sPer = seccion('personajes', 'Personajes', 'Jefes de Estado y de Gobierno desde 1900 (Wikidata). Retratos solo con licencia libre de Wikimedia Commons; sin ella, silueta. Añade un año («Churchill 1942») para el cargo de entonces.');
    const buscar = crear('input', 'his-buscar');
    buscar.type = 'search';
    buscar.id = 'his-buscar-personaje';
    buscar.placeholder = 'Churchill, De Gaulle, Mao, Perón…';
    buscar.setAttribute('aria-label', 'Buscar personaje');
    const cuenta = crear('span', 'gal-tenue');
    const filaPer = crear('div', 'his-fila');
    filaPer.append(buscar, cuenta);
    const rejPer = crear('div', 'his-personajes');
    sPer.append(filaPer, rejPer);
    void cargarPersonajes().then((c) => (cuenta.textContent = c ? `${c.personas.length} líderes en el catálogo` : 'Catálogo no disponible'));
    let turnoP = 0;
    const buscarYa = async () => {
      const m = /\b(1[89]\d\d|20\d\d)\b/.exec(buscar.value);
      const q = buscar.value.replace(/\b(1[89]\d\d|20\d\d)\b/, '').trim();
      const mio = ++turnoP;
      const res = q.length >= 2 ? await buscarEnCatalogo(q, m ? Number(m[1]) : null) : [];
      if (mio !== turnoP) return;
      if (q.length >= 2 && !res.length) return rejPer.replaceChildren(crear('p', 'gal-tenue', 'Nadie con ese nombre en el catálogo.'));
      rejPer.replaceChildren(...res.map((f) => {
        const d = datosTarjeta(f);
        const t = crear('article', 'his-ficha');
        const foto = crear('div', 'his-foto');
        if (d.retrato) {
          const img = crear('img');
          img.src = d.retrato.url;
          img.alt = f.nombre;
          img.loading = 'lazy';
          img.referrerPolicy = 'no-referrer';
          img.onerror = () => img.remove();
          foto.append(img);
        }
        const txt = crear('div', 'his-ficha-txt');
        txt.append(crear('b', '', f.nombre), crear('small', '', `${d.cargo} · ${d.anios}${d.pais ? ` · ${d.pais}` : ''}`),
          crear('small', 'gal-tenue', d.retrato ? `Retrato: ${d.retrato.licencia}` : 'Sin retrato libre: silueta'));
        const b = boton('Añadir al proyecto', 'his-anadir', 'Añade su tarjeta en el cabezal del editor, anclada a la capital de su país');
        b.dataset.qid = f.qid;
        b.addEventListener('click', async () => {
          b.disabled = true;
          try {
            await o.anadirPersonaje(f);
            confirmarBoton(b);
          } finally {
            b.disabled = false;
          }
        });
        t.append(foto, txt, b);
        return t;
      }));
    };
    buscar.addEventListener('input', () => void buscarYa());

    // ── 4) Ejércitos y piezas de época ─────────────────────────────────────────
    const sEje = seccion('ejercitos', 'Ejércitos y piezas de época', 'Piezas 3D con medidas reales y fuente; se tiñen con el color del bando. Se colocan en el centro del mapa del editor.');
    const ORDEN: Epoca[] = ['Antigüedad', 'Edad Media', 'Edad Moderna'];
    const ICONO: Record<string, string> = {infanteria: '⚔', caballeria: '🐎', maquina: '⚙', buque: '⛵', fortificacion: '🏰', estandarte: '⚑'};
    for (const ep of ORDEN) {
      const piezas = Object.entries(EJERCITOS_ANTIGUOS).filter(([, x]) => x.epoca === ep);
      if (!piezas.length) continue;
      sEje.append(crear('h3', 'his-subtitulo', ep));
      const rej = crear('div', 'his-piezas');
      for (const [clave, x] of piezas) {
        const t = crear('article', 'his-pieza');
        t.title = x.nota;
        const b = boton('Añadir', 'his-anadir', `Añade «${x.nombre}» al proyecto`);
        b.dataset.pieza = clave;
        b.addEventListener('click', () => {
          o.anadirPieza(clave);
          confirmarBoton(b);
        });
        t.append(crear('span', 'his-icono', ICONO[x.tipo] ?? '•'), crear('span', 'his-pieza-nombre', x.nombre), b);
        rej.append(t);
      }
      sEje.append(rej);
    }

    // ── 5) Arsenal por país ────────────────────────────────────────────────────
    const sArs = seccion('arsenal', 'Arsenal por país', 'Una pieza 3D por categoría (caza, carro, buque, misil, defensa y, si los tiene, helicóptero, submarino, dron y bombardero), en fila junto a la capital y con la pintura del país. «≈» = pieza parecida.');
    const sel = crear('select', 'his-select');
    sel.id = 'his-arsenal-pais';
    sel.setAttribute('aria-label', 'País');
    for (const [iso, a] of Object.entries(ARSENALES.paises).sort((x, y) => x[1].nombre.localeCompare(y[1].nombre, 'es'))) {
      sel.add(new Option(`${a.nombre} (${iso})`, iso));
    }
    const colocar = boton('Colocar arsenal', 'primario');
    colocar.id = 'his-colocar-arsenal';
    colocar.addEventListener('click', () => {
      o.colocarArsenal(sel.value);
      confirmarBoton(colocar, '✓ Colocado');
    });
    const filaArs = crear('div', 'his-fila');
    filaArs.append(sel, colocar, crear('span', 'gal-tenue', `${Object.keys(ARSENALES.paises).length} países`));
    sArs.append(filaArs);

    cont.append(crear('p', 'ciu-pie gal-tenue', 'Fronteras: historical-basemaps (GPL-3.0). Personajes: Wikidata y Wikimedia Commons. Arsenales: servidor/datos/arsenales.json. Piezas de época: src/ejercitos-antiguos.ts (fuente en cada pieza).'));
    capa.append(cont);
  };
  document.addEventListener('ee-vista', (ev) => {
    if ((ev as CustomEvent).detail === 'historia') montar();
  });
  if (!capa.hidden) montar();
};

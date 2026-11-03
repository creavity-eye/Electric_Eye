// Objects tab · «Anatomy exact»: a railway piece redrawn as a real Anatomy kit figure (src/anatomy-exact/figura.mjs),
// in the kit's light theme and Fig card, taken apart on hover with the Raptor's staggered springs and depth re-sorting.
import '../anatomy-kit/iso.css';
import './anatomy-exact.css';
import cssKit from '../anatomy-kit/iso.css?inline';
import cssExacta from './anatomy-exact.css?inline';
import {dibujarTarjeta} from '../grabar-lienzo';
import {CONJUNTOS_ES, FERROCARRILES_HISTORICOS, grabarPrimitivas} from '../ferrocarriles-historicos';
import {buildFigure, SPRING, type Figure} from './figura.mjs';
import {enlaceAlMapa, proyectoAlMapa} from './al-mapa';
import type {Proyecto} from '../proyecto';
import {idiomaActual} from '../i18n';
import {CATALOGO_EXACTO, grabarCatalogo, LARGO_REAL, piezaCatalogo} from './catalogo';
import {NOMBRES_ES} from '../objetos3d';
import {OBJETOS_TECNICOS} from '../objetos-tecnicos';
/** Objects drawn facing −y (the humanoids) are seen from the front: the default azimuth shows their back. */
const azimutDe = (clave: string): {azimuth?: number} => (OBJETOS_TECNICOS[clave]?.azimut === undefined ? {} : {azimuth: OBJETOS_TECNICOS[clave].azimut});

/** Catalogue pieces (not railway) carry this prefix in the list: `cat:tanque`. */
const CAT = 'cat:';
const esCat = (clave: string) => clave.startsWith(CAT);
/** What the card says about a piece: names, size as modelled, years and where the measurements come from. */
type Ficha = {pie?: string; pie_en?: string; fuente_en?: string; nombre: string; nombre_en: string; metros?: [number, number, number]; periodo?: [number, number]; url?: string; fuente?: string; largo?: number};
const fichaDe = (clave: string): Ficha => {
  const t = OBJETOS_TECNICOS[clave];
  if (t) return {nombre: t.nombre, nombre_en: t.nombre_en, metros: t.metros, url: t.url_fuente, fuente: t.fuente, fuente_en: t.fuente_en, pie: t.pie, pie_en: t.pie_en};
  if (!esCat(clave)) {
    const p = FERROCARRILES_HISTORICOS[clave];
    return {nombre: p.nombre, nombre_en: p.nombre_en, metros: p.metros, periodo: p.periodo, url: p.url_fuente};
  }
  const k = clave.slice(CAT.length);
  const p = piezaCatalogo(k)!;
  return {nombre: p.nombre, nombre_en: p.nombre_en ?? p.nombre, metros: p.metros, fuente: p.fuente, fuente_en: p.fuente_en,
    ...(LARGO_REAL[k] && !p.metros ? {largo: LARGO_REAL[k]} : {})};
};
/** Label of a piece in the list. */
export const etiquetaExacta = (clave: string) => {
  const f = fichaDe(clave);
  return en() ? f.nombre_en : f.nombre;
};

const en = () => idiomaActual() === 'en';
const L = (ing: string, es: string) => (en() ? ing : es);
/** Spanish names of the assemblies (the builder names them in English). */
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const nombreConjunto = (id: string) => mayuscula(en() ? id : id.split(' · ').map((x) => CONJUNTOS_ES[x] ?? NOMBRES_ES[x] ?? x).join(' · '));

const cache = new Map<string, Figure>();
const grabar = (clave: string) => {
  const rec = esCat(clave) ? grabarCatalogo(clave.slice(CAT.length)) : grabarPrimitivas(clave, OBJETOS_TECNICOS[clave]?.crear);
  if (!rec) throw new Error(`No piece ${clave}`);
  return rec;
};
const anotar = (clave: string, f: Figure, donde: string) =>
  console.info(`[anatomy exact] ${clave}: ${f.items.length} items, parts ${Math.round(f.buildMs)} ms, depth settle ${Math.round(f.settleMs)} ms (${donde})`);
const figuraDe = (clave: string) => {
  let f = cache.get(clave);
  if (!f) {
    f = buildFigure(grabar(clave), {label: fichaDe(clave).nombre_en, ...azimutDe(clave)});
    cache.set(clave, f);
    anotar(clave, f, 'main thread');
  }
  return f;
};

// The slow part (buildFigure: parts and depth settle) runs in a Web Worker; only the recording of the primitives, which
// needs Three.js and the DOM and takes a few ms, stays on the page. Same function, same data: the same figure.
let trabajador: Worker | null | undefined;
let siguienteId = 0;
const pendientes = new Map<number, {ok: (f: Figure) => void; ko: (e: Error) => void}>();
const enCurso = new Map<string, Promise<void>>();
const obrero = () => {
  if (trabajador !== undefined) return trabajador;
  try {
    trabajador = new Worker(new URL('./figura-worker.ts', import.meta.url), {type: 'module'});
    trabajador.onmessage = (e: MessageEvent<{id: number; figura?: Figure; error?: string}>) => {
      const p = pendientes.get(e.data.id);
      pendientes.delete(e.data.id);
      if (e.data.figura) p?.ok(e.data.figura);
      else p?.ko(new Error(e.data.error ?? 'worker'));
    };
    trabajador.onerror = () => {
      for (const p of pendientes.values()) p.ko(new Error('worker'));
      pendientes.clear();
      trabajador = null;
    };
  } catch {
    trabajador = null;
  }
  return trabajador;
};
/** Builds the figure for `clave` off the main thread (cached); `montarFiguraExacta` then draws it at once. */
export const prepararFiguraExacta = (clave: string): Promise<void> => {
  if (cache.has(clave)) return Promise.resolve();
  const ya = enCurso.get(clave);
  if (ya) return ya;
  const p = new Promise<void>((resolver, rechazar) => {
    const w = obrero();
    let rec: ReturnType<typeof grabar>;
    try {
      rec = grabar(clave);
    } catch (e) {
      return rechazar(e);
    }
    if (!w) return resolver();
    const id = ++siguienteId;
    pendientes.set(id, {
      ok: (f) => {
        cache.set(clave, f);
        anotar(clave, f, 'worker');
        resolver();
      },
      ko: () => resolver(), // montarFiguraExacta builds it on the page as before
    });
    try {
      w.postMessage({id, rec, label: fichaDe(clave).nombre_en, ...azimutDe(clave)});
    } catch {
      pendientes.delete(id);
      resolver();
    }
  }).finally(() => enCurso.delete(clave));
  enCurso.set(clave, p);
  return p;
};

/**
 * Pieces with parts the converter cannot redraw exactly (extruded profiles such as arches and fish-belly rails, rock
 * blocks, streamlined noses built as free meshes): measured with `approximatedIn` on 2026-10-30. Left out of the list
 * rather than shown with boxes in place of those parts; `montarFiguraExacta` still checks every piece it draws.
 */
const NO_EXACTAS = new Set<string>();
/** Railway pieces in catalogue order, first the two reference ones. */
export const PIEZAS_EXACTAS = (() => {
  const claves = Object.keys(FERROCARRILES_HISTORICOS).filter((c) => !NO_EXACTAS.has(c));
  const primero = ['loco-rocket-1829', 'loco-general-1855'];
  // Then the catalogue pieces chosen for MacroWise topics (src/anatomy-exact/catalogo.ts), then the rest of the railway.
  return [...primero, ...Object.keys(OBJETOS_TECNICOS), ...CATALOGO_EXACTO.map((k) => CAT + k), ...claves.filter((c) => !primero.includes(c))];
})();
export const PIEZAS_NO_EXACTAS = Object.keys(FERROCARRILES_HISTORICOS).filter((c) => NO_EXACTAS.has(c)).length;

const metros = (m: number) => (m < 1 ? `${(m * 1000).toLocaleString(en() ? 'en-US' : 'es-ES', {maximumFractionDigits: 1})} mm` : `${m.toLocaleString(en() ? 'en-US' : 'es-ES', {maximumFractionDigits: 2})} m`);

/** Draws the figure for `clave` into `host` and wires it up. Returns a cleanup function. */
/** Handle on a drawn figure for the Objects dashboard: cleanup plus the same controls the figure answers to. */
export type FiguraExacta = (() => void) & {
  conjuntos: {id: string; nombre: string; n: number}[];
  partes: number;
  apart: () => boolean;
  ponerApart: (on: boolean) => void;
  elegir: (id: string | null) => void;
  elegido: () => string | null;
  aislar: (si: boolean) => void;
  /** X-ray: fills almost clear, so the line-work of the parts behind shows through. */
  rayos: (si: boolean) => void;
  conRayos: () => boolean;
  alCambiar: (f: () => void) => void;
  /** Prepares a recording at w×h: returns the frame painter (s in seconds, 0…DURACION_GRABACION) and the clean-up. */
  grabador: (w: number, h: number) => {dibujar: (ctx: CanvasRenderingContext2D, s: number) => Promise<void>; terminar: () => void};
};
/** The illustration's recorded sequence lasts as long as the 3D one. */
export const DURACION_GRABACION = 10;
/** Plain facts of a piece for the Objects dashboard panel (sizes as modelled, period, sources). */
export const fichaExacta = (clave: string) => fichaDe(clave);

export const montarFiguraExacta = (host: HTMLElement, clave: string, numero: number, alMapa?: (p: Proyecto) => void): FiguraExacta => {
  const pieza = fichaDe(clave);
  const fig = figuraDe(clave);
  const nombre = en() ? pieza.nombre_en : pieza.nombre;
  const largo = pieza.metros ? Math.max(...pieza.metros) : pieza.largo;
  const reposo = largo ? L(`${metros(largo)} long · assembled`, `${metros(largo)} de largo · montada`) : L('assembled', 'montada');
  const separada = L(`apart · ${fig.pieces.length} assemblies`, `despiezada · ${fig.pieces.length} conjuntos`);
  const narrow = matchMedia('(hover: none)');
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');

  host.replaceChildren();
  const root = document.createElement('figure');
  root.className = 'iso-figure ax';
  const plate = document.createElement('div');
  plate.className = 'iso-plate';
  const esquina = (nombre: string, texto: string) => {
    const s = document.createElement('span');
    s.className = 'iso-plate-corner';
    s.dataset.corner = nombre;
    s.textContent = texto;
    return s;
  };
  const corners = document.createElement('div');
  corners.className = 'iso-plate-corners';
  corners.setAttribute('aria-hidden', 'true');
  const hint = esquina('hint', narrow.matches ? L('Tap to take it apart', 'Toca para despiezarla') : L('Hover the piece to take it apart', 'Pasa el ratón para despiezarla'));
  const readout = esquina('readout', reposo);
  corners.append(esquina('fig', `Fig ${numero}`), esquina('title', nombre), hint, readout);

  const stage = document.createElement('div');
  stage.className = 'ax-stage';
  stage.tabIndex = 0;
  stage.setAttribute('role', 'slider');
  stage.setAttribute('aria-label', L(`${nombre}, drawn from its ${fig.items.length} parts. Hover, tap or press Enter to take it apart; arrow keys go assembly by assembly; Escape puts it back together.`,
    `${nombre}, dibujada con sus ${fig.items.length} piezas. Pasa el ratón, toca o pulsa Intro para despiezarla; las flechas van conjunto a conjunto; Escape la vuelve a montar.`));
  stage.setAttribute('aria-valuemin', '0');
  stage.setAttribute('aria-valuemax', String(fig.pieces.length));
  stage.setAttribute('aria-valuenow', '0');
  stage.setAttribute('aria-valuetext', reposo);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" class="iso-svg ax-svg" viewBox="0 0 ${fig.width} ${fig.height}" role="img" aria-label="${nombre.replace(/"/g, '&quot;')}"><g class="ax-halo">${fig.halo}</g><g class="ax-items">${fig.items
    .map((it, i) => `<g class="it" data-piece="${it.piece.replace(/"/g, '&quot;')}" data-i="${i}">${it.svg}</g>`)
    .join('')}</g></svg>`;
  stage.innerHTML = svg;
  plate.append(corners, stage);

  const legend = document.createElement('figcaption');
  legend.className = 'iso-legend';
  const partes = document.createElement('span');
  partes.className = 'ax-parts';
  const botones = fig.pieces.map((id, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ax-part';
    b.dataset.part = id;
    const n = document.createElement('span');
    n.className = 'ax-num';
    n.textContent = String(i + 1).padStart(2, '0');
    b.append(n, nombreConjunto(id));
    partes.append(b);
    return b;
  });
  const cap = document.createElement('span');
  cap.className = 'iso-caption';
  if (pieza.metros && pieza.periodo) {
    const [Lm, W, H] = pieza.metros;
    const fin = pieza.periodo[1] === 9999 ? L('–today', '–hoy') : pieza.periodo[1] !== pieza.periodo[0] ? `–${pieza.periodo[1]}` : '';
    cap.append(L(`${nombre}: ${metros(Lm)} × ${metros(W)} × ${metros(H)} as modelled (${pieza.periodo[0]}${fin}). Every solid is one primitive of the 3D model, redrawn with the Anatomy kit; assemblies named by the model. Measurements: `,
      `${nombre}: ${metros(Lm)} × ${metros(W)} × ${metros(H)} tal como está modelada (${pieza.periodo[0]}${fin}). Cada sólido es una primitiva del modelo 3D, redibujada con el kit Anatomy; conjuntos nombrados por el modelo. Medidas: `));
  } else if (pieza.pie) {
    const [Lm, W, H] = pieza.metros!;
    cap.append(L(`${nombre}: ${metros(Lm)} × ${metros(W)} × ${metros(H)} as modelled. Every solid is one primitive of the 3D model, redrawn with the Anatomy kit; assemblies named by the model. ${pieza.pie_en} Sources: ${pieza.fuente_en}. `,
      `${nombre}: ${metros(Lm)} × ${metros(W)} × ${metros(H)} tal como está modelado. Cada sólido es una primitiva del modelo 3D, redibujada con el kit Anatomy; conjuntos nombrados por el modelo. ${pieza.pie} Fuentes: ${pieza.fuente}. `));
  } else {
    // Catalogue piece: its primitives as the 3D catalogue builds it, at the size the catalogue gives.
    const tam = pieza.metros ? pieza.metros.map(metros).join(' × ') : largo ? L(`${metros(largo)} long`, `${metros(largo)} de largo`) : '';
    cap.append(L(`${nombre}${tam ? `: ${tam}` : ''} as modelled in the 3D catalogue. Boxes, cylinders, spheres and rings are drawn as the kit's own solids at their true size; every other part (lathe profiles, extrusions, hull meshes) with its own faces. Assemblies as named by the Objects viewer.`,
      `${nombre}${tam ? `: ${tam}` : ''} tal como está modelado en el catálogo 3D. Cajas, cilindros, esferas y anillos se dibujan como sólidos del kit a su tamaño real; el resto de partes (perfiles torneados, extrusiones, mallas del casco), con sus propias caras. Conjuntos como los nombra el visor de Objetos.`));
    if (pieza.fuente) cap.append(L(` Source: ${pieza.fuente_en || pieza.fuente}.`, ` Fuente: ${pieza.fuente}.`));
  }
  if (pieza.url) {
    const a = document.createElement('a');
    a.href = pieza.url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = new URL(pieza.url).hostname.replace(/^www\./, '');
    cap.append(a, '.');
  }
  if (fig.approximated) cap.append(L(` ${fig.approximated} part(s) are not kit primitives and are drawn as their bounding box.`, ` ${fig.approximated} pieza(s) no son primitivas del kit y se dibujan como su caja envolvente.`));
  legend.append(partes, cap);
  // «To the map»: only when a railway layer really covers this piece's country and year (src/anatomy-exact/al-mapa.ts).
  if (alMapa && !esCat(clave) && !OBJETOS_TECNICOS[clave])
    void enlaceAlMapa(clave).then((enlace) => {
      if (!enlace || !root.isConnected) return;
      const fila = document.createElement('span');
      fila.className = 'ax-mapa';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ax-ir';
      const texto = L(`${(enlace.capa as {nombre_en?: string}).nombre_en ?? enlace.capa.nombre}, in ${enlace.anio}`, `${enlace.capa.nombre}, en ${enlace.anio}`);
      b.textContent = L('To the map', 'Al mapa');
      b.title = L(`Open the editor on ${texto}`, `Abrir el editor en ${texto}`);
      const dice = document.createElement('span');
      dice.className = 'ax-ir-nota';
      dice.textContent = texto;
      b.addEventListener('click', async () => {
        b.disabled = true;
        b.textContent = L('Opening…', 'Abriendo…');
        const p = await proyectoAlMapa(clave);
        b.disabled = false;
        b.textContent = L('To the map', 'Al mapa');
        if (p) alMapa(p);
        else dice.textContent = L('No line of that layer is open by then.', 'Ninguna línea de esa capa está abierta aún.');
      });
      fila.append(b, dice);
      legend.prepend(fila);
    });
  root.append(plate, legend);
  host.append(root);

  // ── Live: one spring per assembly, staggered, items re-sorted by key + lift · share (as the Raptor's live.js) ──
  const grupo = stage.querySelector('.ax-items') as SVGGElement;
  const nodos = [...grupo.querySelectorAll<SVGGElement>('.it')].map((el, i) => ({el, ...fig.items[i], shown: ''}));
  let orden = nodos.map((_, i) => i);
  const muelle = Object.fromEntries(fig.pieces.map((id) => [id, {x: 0, v: 0, target: 0, pending: null as null | {value: number; at: number}}]));
  let reloj = 0;
  let apart = false;
  let elegida: string | null = null;
  let frame = 0;
  let last = 0;
  let leaveTimer = 0;
  /** Set from the dashboard (Despiezar, an assembly in the panel): the mouse leaving the figure does not undo it. */
  let fijo = false;
  const oyentes: (() => void)[] = [];

  const decir = () => {
    const t = elegida ? `${nombreConjunto(elegida)} · ${fig.pieces.indexOf(elegida) + 1} ${L("of", "de")} ${fig.pieces.length}` : apart ? separada : reposo;
    readout.textContent = t;
    stage.setAttribute('aria-valuetext', t);
    oyentes.forEach((f) => f());
  };
  const setApart = (on: boolean) => {
    if (apart === on) return;
    apart = on;
    let i = 0;
    for (const id of on ? fig.pieces : [...fig.pieces].reverse()) {
      const s = muelle[id];
      s.pending = {value: on ? 1 : 0, at: reloj + (quieto.matches ? 0 : i++ * SPRING.stagger)};
    }
    if (!on) elegir(null);
    decir();
    run();
  };
  const elegir = (id: string | null) => {
    if (elegida === id) return;
    elegida = id;
    for (const n of nodos) n.el.toggleAttribute('data-on', id !== null && n.piece === id);
    stage.toggleAttribute('data-focus', id !== null);
    botones.forEach((b) => b.toggleAttribute('data-on', b.dataset.part === id));
    stage.setAttribute('aria-valuenow', String(id ? fig.pieces.indexOf(id) + 1 : 0));
    decir();
    oyentes.forEach((f) => f());
  };
  const paso = (s: (typeof muelle)[string], dt: number) => {
    if (s.pending && reloj >= s.pending.at) {
      s.target = s.pending.value;
      s.pending = null;
    }
    if (quieto.matches) {
      s.x = s.target;
      s.v = 0;
      return s.pending !== null;
    }
    for (let i = 0; i < SPRING.substeps; i++) {
      const h = dt / SPRING.substeps;
      s.v += ((s.target - s.x) * SPRING.stiffness - s.v * SPRING.damping) * h;
      s.x += s.v * h;
    }
    if (Math.abs(s.target - s.x) < 2e-4 && Math.abs(s.v) < 2e-4) {
      s.x = s.target;
      s.v = 0;
      return s.pending !== null;
    }
    return true;
  };
  const colocar = () => {
    for (const n of nodos) {
      const share = muelle[n.piece].x;
      const t = share === 0 ? '' : `translate(${(n.shift[0] * share).toFixed(2)} ${(n.shift[1] * share).toFixed(2)})`;
      if (t !== n.shown) {
        n.shown = t;
        if (t) n.el.setAttribute('transform', t);
        else n.el.removeAttribute('transform');
      }
    }
    const next = nodos.map((_, i) => i).sort((a, b) => nodos[a].key + nodos[a].lift * muelle[nodos[a].piece].x - (nodos[b].key + nodos[b].lift * muelle[nodos[b].piece].x));
    if (next.some((v, i) => v !== orden[i])) {
      const frag = document.createDocumentFragment();
      for (const i of next) frag.append(nodos[i].el);
      grupo.append(frag);
      orden = next;
    }
  };
  const tick = (now: number) => {
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60);
    last = now;
    reloj += dt;
    let vivo = false;
    for (const id of fig.pieces) vivo = paso(muelle[id], dt) || vivo;
    colocar();
    frame = vivo ? requestAnimationFrame(tick) : 0;
    if (!vivo) last = 0;
  };
  const run = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };

  stage.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse') {
      clearTimeout(leaveTimer);
      setApart(true);
    }
  });
  stage.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse' || fijo) return;
    leaveTimer = window.setTimeout(() => setApart(false), 260);
  });
  stage.addEventListener('pointerover', (e) => {
    if (!apart) return;
    const it = (e.target as Element).closest?.('.it') as SVGGElement | null;
    if (it?.dataset.piece) elegir(it.dataset.piece);
  });
  stage.addEventListener('click', (e) => {
    if ((e as PointerEvent).pointerType === 'mouse') return;
    setApart(!apart);
  });
  stage.addEventListener('keydown', (e) => {
    const i = elegida ? fig.pieces.indexOf(elegida) : -1;
    if (e.key === 'Enter' || e.key === ' ') setApart(!apart);
    else if (e.key === 'Escape') setApart(false);
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      setApart(true);
      elegir(fig.pieces[Math.min(fig.pieces.length - 1, i + 1)]);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      if (i <= 0) elegir(null);
      else elegir(fig.pieces[i - 1]);
    } else return;
    e.preventDefault();
  });
  for (const b of botones) {
    b.addEventListener('pointerenter', () => {
      setApart(true);
      elegir(b.dataset.part!);
    });
    b.addEventListener('focus', () => {
      setApart(true);
      elegir(b.dataset.part!);
    });
    b.addEventListener('click', () => {
      setApart(true);
      elegir(b.dataset.part!);
    });
  }
  partes.addEventListener('pointerleave', () => {
    if (!fijo) elegir(null);
  });
  const limpiar = () => {
    cancelAnimationFrame(frame);
    clearTimeout(leaveTimer);
  };
  // ── Recording (src/grabar-lienzo.ts): the live figure is posed for each instant of a fixed sequence, serialised
  // with the kit's own stylesheet and drawn on the video frame. 0–1.5 s assembled · 1.5–4 apart, one assembly after
  // another · 4–7.5 each assembly lit in turn (or the chosen one, as shown) · 8–10 back together.
  const grabador = (w: number, h: number) => {
    cancelAnimationFrame(frame);
    frame = 0;
    const svgEl = stage.querySelector('svg') as SVGSVGElement;
    const antes = {apart, elegida, x: Object.fromEntries(fig.pieces.map((id) => [id, muelle[id].x]))};
    const fijaElegida = elegida;
    const poner = (f: (id: string, j: number) => number) => {
      fig.pieces.forEach((id, j) => {
        const m = muelle[id];
        m.x = f(id, j);
        m.v = 0;
        m.pending = null;
        m.target = m.x;
      });
      colocar();
    };
    // Extent of the drawing assembled and fully apart (exploded parts go past the viewBox on screen).
    const caja = (v: number) => {
      poner(() => v);
      return svgEl.getBBox();
    };
    const [b0, b1] = [caja(0), caja(1)];
    const pad = 0;
    const x0 = Math.min(b0.x, b1.x) - pad;
    const y0 = Math.min(b0.y, b1.y) - pad;
    const vw = Math.max(b0.x + b0.width, b1.x + b1.width) + pad - x0;
    const vh = Math.max(b0.y + b0.height, b1.y + b1.height) + pad - y0;
    // Room for the Fig card's corners, as in the 3D recording.
    const k = Math.min(w, h) / 450;
    const [mx, my] = [44 * k, 64 * k];
    // 6 % safety margin around everything the sequence draws.
    const escalaRecta = 0.94 * Math.min((w - 2 * mx) / vw, (h - 2 * my) / vh);
    // A long horizontal figure (ship, aircraft, locomotive) in a tall 9:16 frame filled only ~20 % of the height: lay it
    // on its side (turned 90°) when that makes it at least 1.5× bigger. The Fig card stays upright.
    const escalaGirada = 0.94 * Math.min((w - 2 * mx) / vh, (h - 2 * my) / vw);
    const girar = h > w && escalaGirada >= 1.5 * escalaRecta;
    const escala = girar ? escalaGirada : escalaRecta;
    // While turned, the figure is painted on a landscape canvas (h × w) and pasted rotated onto the frame.
    const [fw, fh] = girar ? [h, w] : [w, h];
    const lienzoGiro = girar ? Object.assign(document.createElement('canvas'), {width: fw, height: fh}) : null;
    const ctxGiro = lienzoGiro?.getContext('2d', {willReadFrequently: true}) ?? null;
    const [dw, dh] = [vw * escala, vh * escala];
    const ancho = svgEl.getBoundingClientRect().width || 1100;
    // Strokes do not scale with the drawing (vector-effect): thicken them as much as the figure grows.
    const grosor = Math.max(1, (dw / Math.max(1, ancho)) * 0.6);
    const css = `${cssKit}\n${cssExacta}\n.iso{--anatomy-weight:${grosor.toFixed(2)}px}`;
    const ser = new XMLSerializer();
    const n = fig.pieces.length;
    const paso = Math.min(SPRING.stagger * 2, 1.2 / Math.max(1, n));
    const suave = (t: number) => {
      const x = Math.min(1, Math.max(0, t));
      return 1 - Math.pow(1 - x, 3);
    };
    // Each part's drawing is serialised once; per frame only its order, offset and highlight change.
    const halo = ser.serializeToString(svgEl.querySelector('.ax-halo')!);
    const dentro = new Map(nodos.map((n) => [n, [...n.el.childNodes].map((c) => ser.serializeToString(c)).join('')]));
    const cuerpo = () => `${halo}<g class="ax-items">${orden.map((i) => {
      const nd = nodos[i];
      return `<g class="it"${nd.el.hasAttribute('data-on') ? ' data-on=""' : ''}${nd.shown ? ` transform="${nd.shown}"` : ''}>${dentro.get(nd)}</g>`;
    }).join('')}</g>`;
    // Speed: rasterising the whole SVG for each of the 300 frames cost ~2 s per frame. Instead every part is rasterised
    // once per look (resting, dimmed by a chosen assembly, lit, each with or without X-ray) into an atlas, the halo once,
    // and each frame only pastes those bitmaps at the part's offset, in the live painter's order. Same pixels per part.
    const rayosSi = () => stage.hasAttribute('data-rayos');
    const margen = Math.ceil(grosor * 2 + 4);
    const celdas = nodos.map((nd) => {
      const b = (nd.el as SVGGraphicsElement).getBBox();
      return {bx: b.x, by: b.y, cw: Math.ceil(b.width * escala) + 2 * margen, ch: Math.ceil(b.height * escala) + 2 * margen, ax: 0, ay: 0};
    });
    const ANCHO_ATLAS = 4096;
    let [cx, cy, fila] = [0, 0, 0];
    for (const c of celdas) {
      if (cx + c.cw > ANCHO_ATLAS) [cx, cy, fila] = [0, cy + fila, 0];
      [c.ax, c.ay] = [cx, cy];
      cx += c.cw;
      fila = Math.max(fila, c.ch);
    }
    const altoAtlas = cy + fila;
    // ?grabar-svg forces the old whole-SVG path (to compare speed and pixels).
    const rapido = !new URLSearchParams(location.search).has('grabar-svg') && altoAtlas > 0 && altoAtlas <= 16000 && celdas.every((c) => c.cw <= ANCHO_ATLAS);
    const rasterizar = async (svg: string, aw: number, ah: number) => {
      const im = new Image();
      const url = URL.createObjectURL(new Blob([svg], {type: 'image/svg+xml'}));
      try {
        im.src = url;
        await im.decode();
      } finally {
        URL.revokeObjectURL(url);
      }
      const c = Object.assign(document.createElement('canvas'), {width: aw, height: ah});
      c.getContext('2d', {willReadFrequently: true})!.drawImage(im, 0, 0, aw, ah);
      return c;
    };
    const atlas = new Map<string, Promise<HTMLCanvasElement>>();
    // look: 'n' resting · 'f' dimmed (another assembly is chosen) · 'o' lit; + 'x' with X-ray.
    const atlasDe = (look: string) => {
      let a = atlas.get(look);
      if (!a) {
        const enc = look[0] === 'o' ? ' data-on=""' : '';
        const st = `${look[0] === 'n' ? '' : ' data-focus=""'}${look.includes('x') ? ' data-rayos=""' : ''}`;
        const partes = nodos.map((nd, i) => {
          const c = celdas[i];
          return `<g transform="translate(${c.ax + margen} ${c.ay + margen}) scale(${escala}) translate(${-c.bx} ${-c.by})"><g class="it"${enc}>${dentro.get(nd)}</g></g>`;
        }).join('');
        a = rasterizar(`<svg xmlns="http://www.w3.org/2000/svg" class="iso-svg ax-svg" viewBox="0 0 ${ANCHO_ATLAS} ${altoAtlas}" width="${ANCHO_ATLAS}" height="${altoAtlas}"><style><![CDATA[${css}]]></style><g class="iso ax iso-plate" data-theme="light"><g class="ax-stage"${st}>${partes}</g></g></svg>`, ANCHO_ATLAS, altoAtlas);
        atlas.set(look, a);
      }
      return a;
    };
    let haloImg: Promise<HTMLCanvasElement> | null = null;
    const img = new Image();
    const dibujar = async (salida: CanvasRenderingContext2D, s: number) => {
      const ctx = ctxGiro ?? salida;
      if (s < 8) poner((_, j) => suave((s - 1.5 - j * paso) / 1.2));
      else poner((_, j) => 1 - suave((s - 8 - (n - 1 - j) * paso) / 1.2));
      const tour = s >= 4 && s < 7.5 ? fig.pieces[Math.min(n - 1, Math.floor(((s - 4) / 3.5) * n))] : null;
      apart = s >= 1.5 && s < 8;
      elegir(fijaElegida ?? (apart ? tour : null));
      decir();
      const [ox, oy] = [(fw - dw) / 2, (fh - dh) / 2];
      if (rapido) {
        const foco = stage.hasAttribute('data-focus');
        const x = rayosSi() ? 'x' : '';
        const aislado = foco && stage.hasAttribute('data-aislar');
        haloImg ??= rasterizar(`<svg xmlns="http://www.w3.org/2000/svg" class="iso-svg ax-svg" viewBox="${x0} ${y0} ${vw} ${vh}" width="${dw}" height="${dh}"><style><![CDATA[${css}]]></style><g class="iso ax iso-plate" data-theme="light"><g class="ax-stage">${halo}</g></g></svg>`, Math.ceil(dw), Math.ceil(dh));
        const looks = {on: await atlasDe(`o${x}`), off: await atlasDe(`${foco ? 'f' : 'n'}${x}`)};
        const hImg = await haloImg;
        ctx.fillStyle = '#fbfbfa';
        ctx.fillRect(0, 0, fw, fh);
        ctx.drawImage(hImg, ox, oy);
        for (const i of orden) {
          const nd = nodos[i];
          const on = nd.el.hasAttribute('data-on');
          if (aislado && !on) continue;
          const c = celdas[i];
          const share = muelle[nd.piece].x;
          const dx = ox + (c.bx + nd.shift[0] * share - x0) * escala - margen;
          const dy = oy + (c.by + nd.shift[1] * share - y0) * escala - margen;
          ctx.drawImage(on ? looks.on : looks.off, c.ax, c.ay, c.cw, c.ch, dx, dy, c.cw, c.ch);
        }
      } else {
        const enc = `<svg xmlns="http://www.w3.org/2000/svg" class="iso-svg ax-svg" viewBox="${x0} ${y0} ${vw} ${vh}" width="${dw}" height="${dh}"><style><![CDATA[${css}]]></style><g class="iso ax iso-plate" data-theme="light"><g class="ax-stage"${stage.hasAttribute('data-focus') ? ' data-focus=""' : ''}${stage.hasAttribute('data-aislar') ? ' data-aislar=""' : ''}${rayosSi() ? ' data-rayos=""' : ''}>${cuerpo()}</g></g></svg>`;
        const url = URL.createObjectURL(new Blob([enc], {type: 'image/svg+xml'}));
        try {
          img.src = url;
          await img.decode();
        } finally {
          URL.revokeObjectURL(url);
        }
        ctx.fillStyle = '#fbfbfa';
        ctx.fillRect(0, 0, fw, fh);
        ctx.drawImage(img, ox, oy, dw, dh);
      }
      if (lienzoGiro) {
        salida.save();
        salida.translate(w, 0);
        salida.rotate(Math.PI / 2);
        salida.drawImage(lienzoGiro, 0, 0);
        salida.restore();
      }
      dibujarTarjeta(salida, w, h, {fig: `Fig ${numero}`, titulo: nombre.toUpperCase(), dato: readout.textContent ?? ''});
    };
    const terminar = () => {
      poner((id) => antes.x[id]);
      apart = antes.apart;
      elegir(antes.elegida);
      decir();
    };
    return {dibujar, terminar};
  };
  const cuenta = new Map<string, number>();
  for (const it of fig.items) cuenta.set(it.piece, (cuenta.get(it.piece) ?? 0) + 1);
  return Object.assign(limpiar, {
    conjuntos: fig.pieces.map((id) => ({id, nombre: nombreConjunto(id), n: cuenta.get(id) ?? 0})),
    partes: fig.items.length,
    apart: () => apart,
    ponerApart: (on: boolean) => {
      fijo = on;
      setApart(on);
    },
    elegir: (id: string | null) => {
      if (id) {
        fijo = true;
        setApart(true);
      }
      elegir(id);
    },
    elegido: () => elegida,
    aislar: (si: boolean) => stage.toggleAttribute('data-aislar', si),
    rayos: (si: boolean) => stage.toggleAttribute('data-rayos', si),
    conRayos: () => stage.hasAttribute('data-rayos'),
    alCambiar: (f: () => void) => oyentes.push(f),
    grabador,
  });
};

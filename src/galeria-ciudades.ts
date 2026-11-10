// Pestaña «Ciudades»: galería del catálogo de ciudades (public/data/ciudades.json, src/ciudades.ts).
//
// Cada tarjeta: nombre, país con su banderita (src/banderas.ts) y continente, población, monumentos (con una insignia
// «3D» en los que tienen modelo: src/hitos3d.ts) y tres botones, «Plano 2D», «3D» y «3D de noche», que abren el editor
// con la ciudad encuadrada (irACiudad de main.ts, la misma función que el selector de ciudad, el buscador y la
// herramienta ciudad() del chat). Filtros por continente y búsqueda por nombre, país o monumento.
// Miniatura: la primera vez que se abre una ciudad en el editor se captura el mapa ya cargado (480 × 270, JPEG) y se
// guarda en el navegador (IndexedDB, este equipo); hasta entonces la tarjeta lleva una portada de atlas sin foto (retícula,
// banderita y coordenadas), con el mismo estilo que los escenarios sin miniatura.
import './galeria-ciudades.css';
import type {Map as MapLibre} from 'maplibre-gl';
import {dibujarBandera, hayBandera} from './banderas';
import {cargarCiudades, textoPoblacion, type Ciudad, type ModoCiudad} from './ciudades';
import {cargarMonumentos, hitosDisponibles} from './hitos3d';
import {idiomaActual, t} from './i18n';
import {hitoEnIngles, paisEnIngles} from './ciudades-en';

/** Cómo se abre una ciudad: plano 2D, 3D de día o 3D de noche. */
export type ModoTarjeta = '2d' | '3d' | 'noche';

interface Opciones {
  /** Lleva el editor a la ciudad (irACiudad de main.ts) y muestra el editor. */
  abrir: (c: Ciudad, modo: ModoCiudad, noche: boolean) => void;
}

const CONTINENTES = ['Europa', 'Asia', 'Oriente Medio', 'África', 'América del Norte', 'América Latina', 'Oceanía'];
const CLAVE_FILTRO = 'electric-eye:filtro-ciudades';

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
const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ── Miniaturas en IndexedDB ─────────────────────────────────────────────────────────────
const BD = 'electric-eye-ciudades';
let bd: Promise<IDBDatabase | null> | null = null;
const abrirBd = () => bd ??= new Promise<IDBDatabase | null>((ok) => {
  try {
    const r = indexedDB.open(BD, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('miniaturas');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ok(null);
  } catch {
    ok(null); // sin IndexedDB (modo privado estricto): tarjetas sin foto
  }
});
const leerMiniatura = async (clave: string): Promise<Blob | null> => {
  const d = await abrirBd();
  if (!d) return null;
  return new Promise((ok) => {
    try {
      const r = d.transaction('miniaturas').objectStore('miniaturas').get(clave);
      r.onsuccess = () => ok(r.result instanceof Blob ? r.result : null);
      r.onerror = () => ok(null);
    } catch {
      ok(null);
    }
  });
};
const escribirMiniatura = async (clave: string, b: Blob) => {
  const d = await abrirBd();
  if (!d) return;
  try {
    d.transaction('miniaturas', 'readwrite').objectStore('miniaturas').put(b, clave);
  } catch {
    /* sin espacio: se queda la portada sin foto */
  }
};
const claveMini = (id: string, modo: ModoTarjeta) => `${id}:${modo}`;
/** Avisos a la galería abierta de que hay una miniatura nueva (para pintarla sin recargar). */
const escuchas = new Set<(clave: string, b: Blob) => void>();

/**
 * Captura la miniatura de la ciudad la primera vez que se abre en el editor: cuando el mapa termina de volar y de cargar
 * (idle), si la cámara sigue cerca del encuadre pedido, en el evento 'render' (el búfer WebGL aún es válido). No pisa
 * una miniatura que ya exista.
 */
export const capturarMiniaturaCiudad = (map: MapLibre, c: Ciudad, modo: ModoTarjeta, centro: [number, number]) => {
  const clave = claveMini(c.id, modo);
  void leerMiniatura(clave).then((ya) => {
    if (ya) return;
    const alParar = () => {
      const ctr = map.getCenter();
      const km = Math.hypot((ctr.lng - centro[0]) * 111 * Math.cos((centro[1] * Math.PI) / 180), (ctr.lat - centro[1]) * 111);
      if (km > 3 || map.isMoving()) return; // se fue a otro sitio antes de llegar
      map.once('render', () => {
        const fuente = map.getCanvas();
        if (!fuente.width || !fuente.height) return;
        const [W, H] = [480, 270];
        const cv = document.createElement('canvas');
        cv.width = W;
        cv.height = H;
        const g = cv.getContext('2d');
        if (!g) return;
        // Recorte «cover» al centro, 16:9.
        const k = Math.max(W / fuente.width, H / fuente.height);
        const [w, h] = [W / k, H / k];
        g.imageSmoothingQuality = 'high';
        g.drawImage(fuente, (fuente.width - w) / 2, (fuente.height - h) / 2, w, h, 0, 0, W, H);
        // Un lienzo vacío (teselas sin cargar: sin internet) no se guarda.
        const px = g.getImageData(0, 0, W, H).data;
        let varianza = 0;
        for (let i = 0; i < px.length; i += 4 * 97) varianza += Math.abs(px[i] - px[0]) + Math.abs(px[i + 1] - px[1]);
        if (varianza < 2000) return;
        cv.toBlob((b) => {
          if (!b) return;
          void escribirMiniatura(clave, b);
          for (const f of escuchas) f(clave, b);
        }, 'image/jpeg', 0.84);
      });
      map.triggerRepaint();
    };
    // Tras el vuelo y con las teselas cargadas; si el vuelo se interrumpe, no hay foto (la habrá la próxima vez).
    map.once('moveend', () => map.once('idle', alParar));
  });
};

// ── Galería ─────────────────────────────────────────────────────────────────────────────
export const iniciarGaleriaCiudades = (o: Opciones) => {
  const capa = document.getElementById('ciudades');
  if (!capa) return;
  let ciudades: Ciudad[] = [];
  let con3d = new Set<string>();
  let continente = '';
  let texto = '';
  try {
    const f = JSON.parse(sessionStorage.getItem(CLAVE_FILTRO) ?? '{}') as {continente?: string; texto?: string};
    continente = CONTINENTES.includes(f.continente ?? '') ? f.continente! : '';
    texto = typeof f.texto === 'string' ? f.texto : '';
  } catch {
    /* sin almacenamiento */
  }
  const guardarFiltro = () => {
    try {
      sessionStorage.setItem(CLAVE_FILTRO, JSON.stringify({continente, texto}));
    } catch {
      /* sin almacenamiento */
    }
  };

  const contenedor = crear('div', 'gal-contenedor');
  const cabecera = crear('div', 'gal-cabecera');
  const textos = crear('div', 'gal-textos');
  const sub = crear('p', 'gal-sub', 'Capitales y grandes ciudades con su plano real de OpenStreetMap. Ábrelas en plano 2D o en 3D, de día o de noche; las marcadas «solo plano» tendrán 3D propio en una segunda fase.');
  textos.append(crear('h1', '', 'Ciudades'), sub);
  const lado = crear('div', 'gal-lado');
  const buscar = crear('input', 'gal-buscar gal-buscar-compacto ciu-buscar');
  buscar.type = 'search';
  buscar.placeholder = 'Buscar ciudad, país o monumento…';
  buscar.value = texto;
  buscar.setAttribute('aria-label', 'Buscar ciudad');
  const cuenta = crear('span', 'gal-tenue ciu-cuenta');
  lado.append(cuenta, buscar);
  cabecera.append(textos, lado);
  const filtros = crear('div', 'ciu-filtros');
  filtros.setAttribute('role', 'group');
  filtros.setAttribute('aria-label', 'Continente');
  const rejilla = crear('div', 'gal-rejilla ciu-rejilla');
  const pie = crear('p', 'ciu-pie gal-tenue', 'Datos de las ciudades: © OpenStreetMap contributors · OpenMapTiles · OpenFreeMap (necesitan internet). ' +
    'Población: Natural Earth (aglomeración, ±25 %). Las miniaturas se guardan en este navegador la primera vez que abres cada ciudad.');
  contenedor.append(cabecera, filtros, rejilla, pie);
  capa.append(contenedor);

  const pintarFiltros = () => {
    const cuantas = (k: string) => ciudades.filter((c) => !k || c.continente === k).length;
    filtros.replaceChildren(...['', ...CONTINENTES].filter((k) => !k || cuantas(k)).map((k) => {
      const b = boton(`${t(k || 'Todas')} · ${cuantas(k)}`, 'gal-chip');
      b.setAttribute('aria-pressed', String(k === continente));
      b.addEventListener('click', () => {
        continente = k;
        guardarFiltro();
        pintarFiltros();
        pintar();
      });
      return b;
    }));
  };

  /** Con la interfaz en inglés, el nombre inglés de la ciudad (nombre_en) y su país y monumentos en inglés. */
  const nombreCiudad = (c: Ciudad) => (idiomaActual() === 'en' ? c.nombre_en || c.nombre : c.nombre);

  /** Portada sin foto: retícula del atlas, banderita, nombre y coordenadas. */
  const portada = (c: Ciudad) => {
    const caja = crear('div', 'gal-mini sin-foto ciu-mini');
    if (c.pais && hayBandera(c.pais)) {
      const cv = crear('canvas', 'ciu-bandera-grande');
      cv.width = cv.height = 72;
      const g = cv.getContext('2d');
      if (g) dibujarBandera(g, c.pais, 36, 36, 30);
      caja.append(cv);
    }
    const [lon, lat] = c.centro;
    const coord = `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'} · ${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? 'E' : idiomaActual() === 'en' ? 'W' : 'O'}`;
    caja.append(crear('span', 'ciu-portada-nombre', nombreCiudad(c)), crear('span', 'ciu-portada-coord', coord));
    const img = crear('img', 'gal-mini-h');
    img.alt = '';
    img.decoding = 'async';
    img.hidden = true;
    img.addEventListener('load', () => {
      img.hidden = false;
      caja.classList.remove('sin-foto');
    });
    caja.append(img);
    const poner = (b: Blob) => {
      if (img.src) URL.revokeObjectURL(img.src);
      img.src = URL.createObjectURL(b);
    };
    // La de 3D si la hay (es la más vistosa); si no, la de noche o la del plano.
    void (async () => {
      for (const m of ['3d', 'noche', '2d'] as ModoTarjeta[]) {
        const b = await leerMiniatura(claveMini(c.id, m));
        if (b) return poner(b);
      }
    })();
    caja.dataset.ciudad = c.id;
    return {caja, poner};
  };

  const portadas = new Map<string, (b: Blob) => void>();
  escuchas.add((clave, b) => {
    const [id, modo] = clave.split(':');
    // Una de 3D manda; las otras solo si la tarjeta aún no tiene foto.
    const f = portadas.get(id);
    const caja = rejilla.querySelector<HTMLElement>(`.ciu-mini[data-ciudad="${CSS.escape(id)}"]`);
    if (f && (modo === '3d' || caja?.classList.contains('sin-foto'))) f(b);
  });

  const tarjeta = (c: Ciudad) => {
    const art = crear('article', 'gal-tarjeta ciu-tarjeta');
    // Nombre de la ciudad y del país: nombres propios de esta tarjeta (Kansas City, La Palma, El Salvador), no texto de la
    // interfaz; la prueba de idioma los quita solo de los textos de la tarjeta (prueba-idioma-total).
    art.dataset.propioLocal = [nombreCiudad(c), c.nombre, c.nombre_en, c.pais_nombre ?? '', paisEnIngles(c)].filter(Boolean).join('|');
    const {caja, poner} = portada(c);
    portadas.set(c.id, poner);
    caja.title = `Abrir ${nombreCiudad(c)} en 3D`;
    caja.addEventListener('click', () => o.abrir(c, c.nivel === 'plano' ? '2d' : '3d', false));
    const cuerpo = crear('div', 'gal-cuerpo');
    const titulo = crear('h3', '', nombreCiudad(c));
    const pais = crear('div', 'ciu-pais');
    if (hayBandera(c.pais)) {
      const cv = crear('canvas', 'ciu-bandera');
      cv.width = cv.height = 32;
      const g = cv.getContext('2d');
      if (g) dibujarBandera(g, c.pais, 16, 16, 13);
      pais.append(cv);
    }
    pais.append(crear('span', '', idiomaActual() === 'en' ? paisEnIngles(c) : c.pais_nombre ?? c.pais), crear('span', 'ciu-continente', t(c.continente ?? '')));
    if (c.capital) pais.append(crear('span', 'ciu-capital', t('Capital')));
    const pob = crear('p', 'ciu-poblacion', c.poblacion ? textoPoblacion(c.poblacion, idiomaActual()) : t('Población sin dato'));
    const hitos = crear('div', 'ciu-hitos');
    for (const h of c.hitos) {
      const tiene = Boolean(h.clave3d && con3d.has(h.clave3d));
      const nombre = idiomaActual() === 'en' ? hitoEnIngles(h) : h.nombre;
      const chip = crear('span', `ciu-hito${tiene ? ' con-3d' : ''}`, nombre);
      chip.dataset.propio = nombre; // nombre propio (Teatro Colón, The Shard): igual en los dos idiomas (prueba-idioma-total)
      chip.title = tiene ? (idiomaActual() === 'en' ? `${nombre}: 3D model at its real location` : `${nombre}: con modelo 3D en su sitio`) : nombre;
      if (tiene) chip.prepend(crear('b', '', '3D'));
      hitos.append(chip);
    }
    const acciones = crear('div', 'gal-acciones ciu-acciones');
    const b2d = boton('Plano 2D', '', 'Plano de calles, ríos, parques y puentes de OpenStreetMap');
    const b3d = boton('3D', 'primario', 'Edificios con su altura y monumentos 3D, a escala de calle');
    const bNoche = boton('3D de noche', 'ciu-noche', 'Ciudad 3D de noche: ventanas encendidas y alumbrado');
    b2d.addEventListener('click', () => o.abrir(c, '2d', false));
    b3d.addEventListener('click', () => o.abrir(c, '3d', false));
    bNoche.addEventListener('click', () => o.abrir(c, '3d', true));
    if (c.nivel === 'plano') {
      // Menos de 1 millón y no capital nacional: solo plano 2D por ahora (su 3D propio, en la segunda fase).
      const nota = crear('span', 'ciu-solo-plano', t('Solo plano'));
      nota.title = t('Solo plano 2D por ahora (menos de 1 millón de hab. y no capital nacional): su 3D propio llega en la segunda fase');
      acciones.append(b2d, nota);
      caja.title = `${t('Abrir')} ${nombreCiudad(c)}`;
    } else acciones.append(b2d, b3d, bNoche);
    cuerpo.append(titulo, pais, pob, hitos, acciones);
    art.append(caja, cuerpo);
    return art;
  };

  // Texto de búsqueda de cada ciudad (nombres, país, hitos en ES y EN), normalizado una sola vez: con ~2000 ciudades
  // normalizarlo en cada tecla costaba segundos.
  const pajares = new WeakMap<Ciudad, string>();
  const pajar = (c: Ciudad) => {
    let x = pajares.get(c);
    if (x === undefined) {
      x = sinAcentos([c.nombre, c.nombre_en, c.pais_nombre ?? '', paisEnIngles(c), c.pais, ...c.hitos.flatMap((h) => [h.nombre, hitoEnIngles(h)])].join('\n'));
      pajares.set(c, x);
    }
    return x;
  };
  // Primera tanda: lo que cabe en pantalla (respuesta inmediata al teclear); el resto, de 60 en 60 por cuadro.
  const PRIMERA = 24, TANDA = 60;
  let turnoPintar = 0;
  const pintar = () => {
    const q = sinAcentos(texto.trim());
    const lista = ciudades.filter((c) => (!continente || c.continente === continente) && (!q || pajar(c).includes(q)));
    cuenta.textContent = `${lista.length} ${idiomaActual() === 'en' ? 'of' : 'de'} ${ciudades.length}`;
    portadas.clear();
    if (!lista.length) {
      const vacio = crear('div', ciudades.length ? 'gal-vacio' : 'gal-vacio gal-cargando');
      vacio.append(crear('strong', '', ciudades.length ? 'Ninguna ciudad con ese filtro.' : 'Cargando ciudades…'));
      rejilla.replaceChildren(vacio);
      return;
    }
    // Por tandas: las que caben en pantalla ya y el resto en segundo plano, una tanda por cuadro (con ~2000 ciudades,
    // construirlas todas de golpe a cada tecla o cambio de idioma bloqueaba la página segundos). Un repintado nuevo
    // cancela las tandas pendientes del anterior.
    const turno = ++turnoPintar;
    rejilla.replaceChildren(...lista.slice(0, PRIMERA).map(tarjeta));
    let hechas = Math.min(PRIMERA, lista.length);
    const seguir = () => {
      if (turno !== turnoPintar || hechas >= lista.length) return;
      const mas = lista.slice(hechas, hechas + TANDA).map(tarjeta);
      hechas += mas.length;
      rejilla.append(...mas);
      setTimeout(seguir, 0);
    };
    setTimeout(seguir, 0);
  };
  window.addEventListener('ee-idioma', () => { if (cargada) pintar(); });
  buscar.addEventListener('input', () => {
    texto = buscar.value;
    guardarFiltro();
    pintar();
  });

  let cargada = false;
  const cargar = () => {
    if (cargada) return;
    cargada = true;
    pintar();
    void cargarCiudades().then((cs) => {
      ciudades = [...cs].sort((a, b) => (b.poblacion?.valor ?? 0) - (a.poblacion?.valor ?? 0));
      pintarFiltros();
      pintar();
      // El índice de búsqueda se prepara en segundo plano, para que la primera tecla no lo pague entera.
      let i = 0;
      const indexar = () => { for (const fin = Math.min(i + 200, ciudades.length); i < fin; i++) pajar(ciudades[i]); if (i < ciudades.length) setTimeout(indexar, 0); };
      setTimeout(indexar, 0);
      // Las insignias 3D, cuando estén los módulos de monumentos (se cargan aparte).
      void cargarMonumentos().then(() => {
        con3d = new Set(hitosDisponibles());
        pintar();
      });
    }).catch((e: Error) => {
      cargada = false;
      const vacio = crear('div', 'gal-vacio');
      vacio.append(crear('strong', '', 'No pude cargar el catálogo de ciudades.'), crear('p', '', e.message));
      rejilla.replaceChildren(vacio);
    });
  };
  // Se monta la primera vez que se enseña la pestaña (src/galeria.ts avisa con el evento 'ee-vista').
  document.addEventListener('ee-vista', (e) => {
    if ((e as CustomEvent<string>).detail === 'ciudades') cargar();
  });
  if (!capa.hidden) cargar();
};

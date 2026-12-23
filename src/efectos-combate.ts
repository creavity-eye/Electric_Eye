// Efectos de combate sobre una ciudad (a escala de calle, en metros reales): impacto en un edificio con destello, bola de
// fuego en la fachada, onda de choque en la calle, escombros en parábola, polvo, llamas y una columna de humo persistente
// que deriva con el viento; trayectorias de aproximación final de misiles balísticos y de crucero; y salvas contra una
// batería (Cúpula de Hierro o Patriot) con varias intercepciones casi simultáneas y las estelas de los interceptores
// cruzándose con las de los cohetes. El daño en la fachada (hueco, hollín, brasas, luz del incendio) lo pinta el
// sombreador de los edificios (src/ciudad-edificios3d.ts) con los mismos impactos (src/dano-ciudad.ts).
//
// Como el resto de efectos de ataque (src/efectos-ataque.ts), todo es función del tiempo t del proyecto: el mismo
// fotograma sale igual en la vista previa y en el vídeo. Nivel de detalle por distancia (LOD): las piezas pequeñas
// (escombros, chispas, llamas) solo se calculan si el impacto ocupa unos píxeles; de lejos queda el humo y el resplandor.
// El humo y los escombros se dibujan sin mapa de sombras: son partículas.
import * as THREE from 'three';
import {ESCALA_PIEZAS} from './escala-estado';
import {COMBATE, fuegoDe, type Golpe, parpadeoFuego} from './dano-ciudad';
import {
  azar, clamp01, destello, type Efecto, impacto, intercepcion, lin, liberar, modeloTamir, PALETA_ATAQUE, particulas, suave, texBocanada,
  texHalo, trayectoriaInterceptor, unidadesPorPx, vueloMisil,
  TIEMPO_PARTICULAS,
} from './efectos-ataque';
import {lanzadorCupula, radarCupula} from './modelos-nuevos';
import {declararAlturas, declararSuelo, mapaAlturasEdificios} from './particulas-suaves';
import {crearPieza} from './modelos3d';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ── Aproximación final ──────────────────────────────────────────────────────────────

/**
 * Tramo final de un misil sobre la ciudad. Termina en `fin` (el punto del edificio, con su altura) y viene desde `haciaOrigen`
 * (unitario, en horizontal) a lo largo de `largo` metros. Balístico: cae casi en picado (la altura va como k^0,85, con k = lo
 * que falta). Crucero: vuela bajo (`alturaIni` sobre el tejado) y solo pica en el último tramo.
 */
export const trayectoriaTerminal = (fin: THREE.Vector3, haciaOrigen: THREE.Vector3, largo: number, alturaIni: number, crucero: boolean) =>
  (u: number) => {
    const k = 1 - clamp01(u);
    const p = fin.clone().addScaledVector(haciaOrigen, largo * k);
    const dz = alturaIni - fin.z;
    p.z = fin.z + (crucero ? dz * suave(0, 0.16, k) * (1 + 0.04 * Math.sin(u * 40)) : dz * Math.pow(k, 0.85));
    return p;
  };

// ── Impacto en un edificio ──────────────────────────────────────────────────────────

/** Humo persistente: duración de la emisión (s), puffs y vida de cada uno. */
const HUMO_EMISION = 60;
const HUMO_N = 200;
const HUMO_VIDA = 38;

/**
 * Impacto urbano en la posición `en` (x, y en metros locales; z = 0 = calle). El golpe trae la altura del impacto sobre la
 * calle, el radio de la explosión (m), el viento (hacia dónde se lleva el humo) y el segundo en que estalla.
 *
 *   · 0,0–0,3 s: destello y bola de fuego en la fachada, onda de choque y huella en la calle (impacto de efectos-ataque).
 *   · 0,0–3 s: escombros en parábola que caen a la calle, polvo que se abre a ras de suelo, chispas.
 *   · 0,3–60 s: llamas en el hueco y columna de humo oscuro que sube y se tuerce con el viento (cizalla con la altura).
 *   · De noche: resplandor naranja sobre la calle y los alrededores (más el de las fachadas, en el sombreador).
 */
export const impactoUrbano = (g: Golpe, en: THREE.Vector3, edificios?: {anillos: [number, number][][]; h: number}[]): Efecto => {
  const R = g.radio;
  const grupo = new THREE.Group();
  grupo.position.copy(en);
  // Partículas suaves (src/particulas-suaves.ts): el humo, el polvo y los escombros se funden con la calle (z = 0, la cota
  // más baja de la planta del edificio) y con las fachadas de los edificios de alrededor (los de los datos que eligen la
  // fachada, src/capa-ataques.ts) en vez de cortarse en recta contra ellas.
  declararSuelo(grupo, 0);
  if (edificios?.length) declararAlturas(grupo, mapaAlturasEdificios(edificios, -140, -140, 280));
  const base = impacto(V3(), g.t0, R * 2.2);
  grupo.add(base.grupo);
  const pal = PALETA_ATAQUE.impacto;
  const cCaliente = lin(pal.destello);
  const cFuego = lin(pal.fuego);
  const cBrasa = lin('#8A1A06');
  const wx = Math.sin(g.viento), wy = Math.cos(g.viento);
  const vViento = 4.2 * Math.sqrt(R / 28);

  // Bola de fuego en la fachada: luz propia, sin prueba de profundidad (si no, la pared se la comía a medias).
  const bola = particulas(36, texHalo(), true);
  (bola.puntos.material as THREE.Material).depthTest = false;
  bola.puntos.renderOrder = 2;
  const destelloFachada = destello(pal.destello, texHalo(), true);
  destelloFachada.obj.renderOrder = 3;
  // Resplandor del incendio (luz propia): sobre el hueco y, de noche, ancho sobre la calle.
  const brillo = destello('#FF7A1E', texHalo(), true);
  brillo.obj.renderOrder = 3;
  const brilloCalle = destello('#FF6A14', texHalo(), true);
  brilloCalle.obj.renderOrder = 1;
  const llamas = particulas(28, texHalo(), true);
  (llamas.puntos.material as THREE.Material).depthTest = false;
  llamas.puntos.renderOrder = 2;
  const escombros = particulas(70, texHalo(), false);
  const polvo = particulas(44, texBocanada(), false);
  const humo = particulas(HUMO_N, texBocanada(), false);
  grupo.add(humo.puntos, polvo.puntos, escombros.puntos, bola.puntos, llamas.puntos, brilloCalle.obj, brillo.obj, destelloFachada.obj);
  const p0 = V3();

  const actualizar = (t: number) => {
    TIEMPO_PARTICULAS.value = t;
    const s = t - g.t0;
    base.actualizar(t);
    grupo.visible = s > 0;
    if (s <= 0) return;
    const alto = g.alto;
    p0.set(0, 0, alto);
    // Nivel de detalle por tamaño en pantalla del radio de la explosión.
    const upx = unidadesPorPx(grupo, p0);
    const px = upx > 0 ? R / upx : 99;
    const lod = px < 5 ? 0 : px < 22 ? 1 : 2;
    const fuego = fuegoDe(s);
    const parp = parpadeoFuego(t, g.semilla);
    const noche = COMBATE.noche;
    const day = !noche;
    // Bola de fuego: esfera de Fibonacci que se abre en 0,2 s y se enfría de blanco a rojo oscuro.
    bola.puntos.visible = s < 3;
    if (s < 3) {
      bola.fijar((i, q) => {
        const k = (i + 0.5) / 36;
        const el = Math.asin(1 - 2 * k), az = i * 2.39996;
        const d = R * (0.3 + 0.7 * azar(i, 1)) * (1 - Math.exp(-s / 0.16)) + R * 0.06 * s;
        q.p.set(Math.cos(az) * Math.cos(el) * d, Math.sin(az) * Math.cos(el) * d, alto + Math.sin(el) * d + s * R * 0.12);
        q.tam = R * (0.8 + 0.6 * azar(i, 2)) * (0.45 + 0.55 * suave(0, 0.25, s));
        q.c.copy(cCaliente).lerp(cFuego, suave(0.04, 0.45, s)).lerp(cBrasa, suave(0.5, 2.2, s));
        q.a = 0.9 * Math.exp(-s / (0.45 + 0.55 * azar(i, 3)));
      });
    }
    destelloFachada.fijar(V3(0, 0, alto), R * (1.6 + 1.6 * clamp01(s / 0.12)),
      (s < 0.03 ? s / 0.03 : Math.exp(-(s - 0.03) / 0.2)));
    // Resplandor del fuego en el hueco y sobre la calle (de noche, mucho más).
    brillo.fijar(V3(0, 0, alto), R * (1.1 + 0.35 * parp) * (0.7 + 0.3 * fuego), fuego * (noche ? 0.85 : 0.4) * parp);
    brilloCalle.obj.visible = noche;
    if (noche) brilloCalle.fijar(V3(0, 0, R * 0.3), R * 8 * (0.9 + 0.1 * parp), fuego * 0.32 * parp);
    // Escombros: salen de la fachada en todas direcciones (más hacia fuera y arriba) y caen a la calle, donde se quedan.
    escombros.puntos.visible = lod === 2 && s < 24;
    if (lod === 2 && s < 24) {
      escombros.fijar((i, q) => {
        const az = azar(i, 1) * Math.PI * 2;
        const el = 0.15 + azar(i, 2) * 1.1;
        const v = (14 + 40 * azar(i, 3)) * Math.sqrt(R / 28);
        const gr = 9.8;
        const vz = Math.sin(el) * v, vh = Math.cos(el) * v;
        let z = alto + vz * s - 0.5 * gr * s * s;
        let x = Math.cos(az) * vh * s, y = Math.sin(az) * vh * s;
        let reposo = false;
        if (z <= 0.2) {
          // Cae a la calle: tras tocar suelo patina un poco y se queda.
          const tc = (vz + Math.sqrt(vz * vz + 2 * gr * alto)) / gr;
          const f = Math.min(1, 1 - Math.exp(-(s - tc) * 3)) * 0.12 + 1;
          x = Math.cos(az) * vh * tc * f;
          y = Math.sin(az) * vh * tc * f;
          z = 0.2;
          reposo = true;
        }
        q.p.set(x, y, z);
        q.tam = Math.max((0.5 + 1.1 * azar(i, 4)) * Math.sqrt(R / 28), upx > 0 ? 2.2 * upx : 0);
        const gris = 0.16 + 0.22 * azar(i, 5);
        q.c.setRGB(gris * 1.1, gris, gris * 0.9);
        if (i % 4 === 0 && !reposo) q.c.lerp(cFuego, 0.7 * Math.exp(-s / 1.2)); // algunos salen ardiendo
        q.a = reposo ? 0.8 * (1 - suave(14, 24, s)) : 0.95;
      });
    }
    // Polvo a ras de calle: se abre en un anillo y se asienta.
    polvo.puntos.visible = lod >= 1 && s < 18;
    if (lod >= 1 && s < 18) {
      polvo.fijar((i, q) => {
        const e = s - azar(i, 1) * 0.35;
        if (e <= 0) return;
        const az = azar(i, 2) * Math.PI * 2;
        const rr = R * (0.4 + 2.6 * (1 - Math.exp(-e / 0.9))) * (0.45 + 0.55 * Math.sqrt(azar(i, 3)));
        q.p.set(Math.cos(az) * rr + wx * e * 1.2, Math.sin(az) * rr + wy * e * 1.2, R * (0.1 + 0.07 * e + 0.2 * azar(i, 4)));
        q.tam = R * (0.55 + 0.1 * e) * (0.7 + 0.5 * azar(i, 5));
        const g2 = 0.5 + 0.12 * azar(i, 6);
        q.c.setRGB(g2, g2 * 0.93, g2 * 0.82);
        q.a = 0.42 * suave(0, 0.3, e) * (1 - suave(5, 18, e));
      });
    }
    // Llamas en el hueco: lenguas que suben y se estiran con el viento mientras dure el fuego.
    llamas.puntos.visible = lod >= 1 && fuego > 0.02 && s < 120;
    if (lod >= 1 && fuego > 0.02 && s < 120) {
      llamas.fijar((i, q) => {
        const per = 0.9 + 0.8 * azar(i, 1);
        const ph = (((s + azar(i, 2) * 5) / per) % 1 + 1) % 1;
        const a = azar(i, 3) * Math.PI * 2, rr = R * 0.32 * Math.sqrt(azar(i, 4));
        q.p.set(Math.cos(a) * rr + wx * ph * R * 0.3, Math.sin(a) * rr + wy * ph * R * 0.3, alto + (Math.sin(a * 2) * 0.3 * R * 0.3) + ph * R * (0.6 + 0.6 * azar(i, 5)));
        q.tam = R * 0.42 * (1 - 0.65 * ph) * (0.6 + 0.4 * parp);
        q.c.copy(cCaliente).lerp(cFuego, suave(0, 0.5, ph)).lerp(cBrasa, suave(0.6, 1, ph));
        q.a = fuego * (noche ? 0.95 : 0.75) * suave(0, 0.15, ph) * (1 - suave(0.55, 1, ph));
      });
    }
    // Columna de humo: puffs que nacen en el hueco cada ~0,4 s, suben frenándose y se tuercen con el viento (más arriba, más
    // viento). Cada puff es una función de su índice y del tiempo; nacen menos densos al apagarse el fuego.
    // El incendio ilumina la base de su columna de humo y el polvo cercano (naranja por debajo, más de noche).
    const luzLlama = fuego * parp * (noche ? 4.5 : 2.2) + (s < 0.4 ? 6 * (1 - s / 0.4) : 0);
    humo.fuego(V3(0, 0, alto), R * 2.2, luzLlama);
    polvo.fuego(V3(0, 0, alto), R * 2.5, luzLlama * 0.6);
    humo.fijar((i, q) => {
      const nace = 0.25 + (i + 0.4 * azar(i, 1)) * (HUMO_EMISION / HUMO_N);
      const e = s - nace;
      if (e <= 0 || e > HUMO_VIDA) return;
      const subida = R * 22 * (1 - Math.exp(-e / 18));
      const cizalla = 1 + 0.9 * Math.min(1, subida / (R * 10));
      const deriva = vViento * e * cizalla;
      // Penacho turbulento (Morton-Taylor-Turner): arrastra aire y se abre en cono, radio ≈ 0,15 de la altura subida; no
      // un tubo. Las bocanadas serpentean (remolinos grandes y lentos) y se agrupan en «coliflores» con su propia luz.
      const az = azar(i, 2) * Math.PI * 2;
      const rr = (R * 0.16 + 0.15 * subida) * Math.sqrt(azar(i, 3));
      const serp = (R * 0.25 + 0.06 * subida) * Math.sin(e * 0.35 + nace * 0.9);
      q.p.set(Math.cos(az) * rr + wx * deriva + wy * serp, Math.sin(az) * rr + wy * deriva - wx * serp, alto + R * 0.2 + subida);
      q.tam = (R * 1.1 + 0.2 * subida + 2.4 * e * Math.sqrt(R / 28)) * (0.75 + 0.5 * azar(i, 4));
      // Humo de incendio: casi negro y opaco en la base, más gris y translúcido al subir. Cada bocanada tiene su tono (volumen
      // por superposición). El resplandor del fuego tiñe de naranja solo la parte baja y joven (de noche, más); nunca todo.
      const alto01 = suave(0, HUMO_VIDA, e);
      const tono = 0.55 + 0.95 * azar(i, 5);
      // Valores lineales (el sombreador los pasa a sRGB): 0,012 sale casi negro y 0,12 gris medio.
      // De noche, algo más claro (lo ilumina la ciudad) para que se lea contra el fondo oscuro.
      const gris = ((noche ? 0.045 : 0.03) + (noche ? 0.08 : 0.11) * alto01) * tono;
      q.c.setRGB(gris * 1.04, gris, gris * (day ? 0.9 : 0.97));
      q.c.lerp(cFuego, (noche ? 0.12 : 0.03) * Math.exp(-e / 1.6) * fuegoDe(s));
      q.a = Math.min(1, (0.92 - 0.45 * alto01) * (noche ? 1.2 : 1)) * suave(0, 1.0, e) * (1 - suave(HUMO_VIDA * 0.6, HUMO_VIDA, e)) * (0.4 + 0.6 * fuegoDe(nace + 3));
      // De lejos hay muchos puffs en pocos píxeles: se aclaran para no formar una mancha dura.
      if (lod === 0 && i % 2) q.a = 0;
    });
  };
  return {grupo, actualizar, liberar: () => {
    base.liberar();
    liberar(grupo);
  }};
};

// ── Salvas contra una batería ───────────────────────────────────────────────────────

export type AmenazaUrbana = {
  /** Trayectoria del cohete (de u = 0 a 1), ya en metros locales. */
  trayectoria: (u: number) => THREE.Vector3;
  inicio: number;
  duracion: number;
  /** Fracción del vuelo en que lo alcanza el interceptor; null = no se intercepta y cae (golpe). */
  intercepta: number | null;
  /** Dónde cae, si no se intercepta: x, y en metros locales (la altura del impacto va en el golpe). */
  golpe?: Golpe;
  en?: THREE.Vector3;
};

export type OpcionesSalva = {
  sistema: 'cupula' | 'patriot';
  /** Centro de la batería (metros locales, z = 0). */
  bateria: THREE.Vector3;
  amenazas: AmenazaUrbana[];
  /** Largo del cohete (m, exagerado para que se lea); el interceptor mide ~0,8× (la Cúpula) o 1,3× (el Patriot). */
  escalaMisil: number;
  bloque?: string;
  /** Segundos de vuelo del interceptor. */
  vueloInterceptor: number;
};

/** Lanzador del Patriot (M903) del catálogo, con la boca en lo alto; null si la pieza no está. */
const lanzadorPatriot = () => {
  const pz = crearPieza('patriot');
  if (!pz) return null;
  const caja = new THREE.Box3().setFromObject(pz);
  const boca = V3((caja.min.x + caja.max.x) / 2, (caja.min.y + caja.max.y) / 2, caja.max.z);
  return {pieza: pz, boca, dir: V3(0, 0.35, 0.94).normalize()};
};

/**
 * Salva de `amenazas` contra una batería: los cohetes entran en picado sobre la ciudad; a cada uno que amenaza zona habitada
 * sale un interceptor de la batería que lo alcanza en el aire (estallido); los que no se interceptan caen y dejan su
 * impacto urbano (con el daño en el edificio). Los interceptores salen casi verticales y se curvan hacia su blanco: sus
 * estelas se cruzan con las de los cohetes.
 */
export const salvaUrbana = (o: OpcionesSalva): Efecto => {
  const grupo = new THREE.Group();
  const efectos: Efecto[] = [];
  const patriot = o.sistema === 'patriot' && lanzadorPatriot() !== null;
  // Piezas de la batería a escala real (docs/ESCALA-REAL.md); ×2,2–3,4 solo con piezas «destacadas, no a escala».
  const ke = ESCALA_PIEZAS.noAEscala ? (patriot ? 2.2 : 3.4) : 1;
  const sep = 1.5;
  const lanzadores: {boca: THREE.Vector3; dir: THREE.Vector3}[] = [];
  const despliegue: [number, number, number][] = [[-70, 30, 20], [50, 60, -15], [10, -60, 5]];
  for (const [x, y, rumbo] of despliegue) {
    const pos = V3(o.bateria.x + x * sep, o.bateria.y + y * sep, o.bateria.z);
    if (patriot) {
      const l = lanzadorPatriot()!;
      l.pieza.position.copy(pos);
      l.pieza.scale.setScalar(ke);
      l.pieza.rotation.z = (rumbo * Math.PI) / 180;
      grupo.add(l.pieza);
      l.pieza.updateMatrixWorld(true);
      lanzadores.push({boca: l.boca.clone().applyMatrix4(l.pieza.matrixWorld), dir: l.dir.clone().applyQuaternion(l.pieza.quaternion)});
    } else {
      const l = lanzadorCupula();
      l.position.copy(pos);
      l.scale.setScalar(ke);
      l.rotation.z = (rumbo * Math.PI) / 180;
      grupo.add(l);
      l.updateMatrixWorld(true);
      lanzadores.push({boca: (l.userData.boca as THREE.Vector3).clone().applyMatrix4(l.matrixWorld),
        dir: (l.userData.dir as THREE.Vector3).clone().applyQuaternion(l.quaternion)});
    }
    if (lanzadores.length >= (patriot ? 2 : 3)) break;
  }
  const radarPieza = patriot ? crearPieza('radar-patriot') : radarCupula();
  if (radarPieza) {
    radarPieza.position.set(o.bateria.x - 20 * sep, o.bateria.y - 130 * sep, o.bateria.z);
    radarPieza.scale.setScalar(ke);
    radarPieza.rotation.z = Math.PI * 0.85;
    grupo.add(radarPieza);
  }
  const escalaInterceptor = o.escalaMisil * (patriot ? 1.3 : 0.8);
  o.amenazas.forEach((a, i) => {
    efectos.push(vueloMisil({trayectoria: a.trayectoria, inicio: a.inicio, duracion: a.duracion, papel: 'ataque', escala: o.escalaMisil,
      fin: a.intercepta ?? 1, bloque: o.bloque, vidaHumo: 6, arco: 0.3}));
    if (a.intercepta == null) {
      if (a.golpe && a.en) efectos.push(impactoUrbano(a.golpe, a.en));
      return;
    }
    const tEnc = a.inicio + a.intercepta * a.duracion;
    const pEnc = a.trayectoria(a.intercepta);
    const l = lanzadores[i % lanzadores.length];
    efectos.push(vueloMisil({trayectoria: trayectoriaInterceptor(l.boca, l.dir, pEnc), inicio: tEnc - o.vueloInterceptor,
      duracion: o.vueloInterceptor, papel: 'defensa', escala: escalaInterceptor, modelo: modeloTamir(), vidaHumo: 5}));
    efectos.push(intercepcion(pEnc, tEnc, o.escalaMisil * 1.3, a.en?.z ?? 0));
  });
  for (const e of efectos) grupo.add(e.grupo);
  return {grupo, actualizar: (t) => efectos.forEach((e) => e.actualizar(t)), liberar: () => {
    efectos.forEach((e) => e.liberar());
    liberar(grupo);
  }};
};

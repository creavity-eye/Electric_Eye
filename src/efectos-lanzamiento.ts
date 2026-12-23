// Despegue y aterrizaje de los cohetes del catálogo (servidor/espacio-infra-datos.mjs, src/espacio-infra/cohetes3d.ts) con la
// calidad de la captura del Super Heavy: nube del sistema de agua (deluge) que sale por el foso de llamas y rueda hacia fuera,
// polvo, penacho por propulsante (queroseno naranja con diamantes de choque, metano casi transparente, hidrógeno azulado,
// sólidos blancos con humo espeso), tiempos reales de cada vehículo (encendido antes del despegue y aceleración inicial =
// empuje / masa − g) y el aterrizaje de los propulsores de Falcon en zona de aterrizaje o en la barcaza.
//
// Todo es función del segundo del proyecto (determinista). Marco local en metros, x = dirección del foso de llamas (la
// plataforma genérica lo tiene hacia +x), z arriba.
import {declararSuelo} from './particulas-suaves';
import {COL_LLAMA, iluminarNube, type BocanadaLuz, type FuenteLuz, type LuzBocanada} from './luz-nube';
import * as THREE from 'three';
import {
  azar, clamp01, destello, type Efecto, liberar, lin, penacho, particulas, suave, texBocanada, texHalo,
  SOL_PARTICULAS, TIEMPO_PARTICULAS, trazaEstela, unidadesPorPx,
} from './efectos-ataque';
import {ALTO_MESA_PLATAFORMA, COHETES_CON_FORMA, construirCohete, plataformaLanzamiento} from './espacio-infra/cohetes3d';

export type Propulsante = 'queroseno' | 'metano' | 'hidrogeno' | 'solido';
export type DatosDespegue = {
  /** Segundos de encendido en la mesa antes de soltar (sujeción). */
  ignicion: number;
  /** Aceleración neta al despegar (m/s²) = empuje al nivel del mar / masa al despegue − g. */
  a0: number;
  /** Motores de la primera etapa (núcleo) y de cada acelerador lateral. */
  motores: number;
  propulsante: Propulsante;
  /** Aceleradores laterales sólidos (humo blanco espeso aunque el núcleo sea líquido). */
  solidos?: boolean;
  /** Si los propulsores vuelven (Falcon). */
  recuperable?: boolean;
  fuente: string;
  fuente_en: string;
};

const G = 9.81;
/**
 * Tiempos y empujes por vehículo. Las cifras con fuente oficial van tal cual; las «estimadas» se marcan en la fuente.
 * Falcon 9: 7 607 kN y 549 t (SpaceX, Falcon User's Guide 2021) → 13,86 − 9,81 = 4,05 m/s²; encendido T−3 s (retransmisiones).
 * Falcon Heavy: 22 819 kN y 1 420 t (SpaceX) → 6,26 m/s²; los 27 Merlin se encienden escalonados desde T−5 s aprox.
 */
export const DESPEGUE: Record<string, DatosDespegue> = {
  'falcon-9': {ignicion: 3, a0: 7607 / 549 - G, motores: 9, propulsante: 'queroseno', recuperable: true,
    fuente: 'SpaceX, Falcon User’s Guide (2021): 7 607 kN, 549 t; encendido a T−3 s (retransmisiones)',
    fuente_en: 'SpaceX, Falcon User’s Guide (2021): 7,607 kN, 549 t; ignition at T−3 s (webcasts)'},
  'falcon-heavy': {ignicion: 5, a0: 22819 / 1420 - G, motores: 9, propulsante: 'queroseno', recuperable: true,
    fuente: 'SpaceX, Falcon Heavy: 22 819 kN, 1 420 t; encendido escalonado desde T−5 s (estimado de las retransmisiones)',
    fuente_en: 'SpaceX, Falcon Heavy: 22,819 kN, 1,420 t; staggered ignition from T−5 s (estimated from webcasts)'},
  'vulcan': {ignicion: 5, a0: 8900 / 546 - G, motores: 2, propulsante: 'metano', solidos: true,
    fuente: 'ULA Vulcan (2 BE-4 + 2 GEM 63XL): ~8 900 kN y ~546 t (estimado)', fuente_en: 'ULA Vulcan (2 BE-4 + 2 GEM 63XL): ~8,900 kN, ~546 t (estimated)'},
  'new-glenn': {ignicion: 6, a0: 17100 / 1450 - G, motores: 7, propulsante: 'metano',
    fuente: 'Blue Origin New Glenn: 7 BE-4, 17 100 kN; masa ~1 450 t (estimada)', fuente_en: 'Blue Origin New Glenn: 7 BE-4, 17,100 kN; mass ~1,450 t (estimated)'},
  'sls': {ignicion: 6.4, a0: 39100 / 2610 - G, motores: 4, propulsante: 'hidrogeno', solidos: true,
    fuente: 'NASA SLS Block 1: 39 100 kN, 2 610 t; RS-25 encendidos a T−6,36 s', fuente_en: 'NASA SLS Block 1: 39,100 kN, 2,610 t; RS-25 start at T−6.36 s'},
  'ariane-6': {ignicion: 7, a0: 8000 / 530 - G, motores: 1, propulsante: 'hidrogeno', solidos: true,
    fuente: 'ESA/Arianespace Ariane 62: Vulcain 2.1 a T−7 s, P120C a T0; ~8 000 kN y ~530 t (estimado)',
    fuente_en: 'ESA/Arianespace Ariane 62: Vulcain 2.1 at T−7 s, P120C at T0; ~8,000 kN, ~530 t (estimated)'},
  'soyuz-2': {ignicion: 15, a0: 4150 / 312 - G, motores: 1, propulsante: 'queroseno',
    fuente: 'Roscosmos/Arianespace Soyuz-2: 4 150 kN, 312 t; secuencia de encendido de ~15 s', fuente_en: 'Roscosmos/Arianespace Soyuz-2: 4,150 kN, 312 t; ~15 s ignition sequence'},
  'electron': {ignicion: 2, a0: 224 / 13 - G, motores: 9, propulsante: 'queroseno',
    fuente: 'Rocket Lab Electron: 9 Rutherford, 224 kN, 13 t', fuente_en: 'Rocket Lab Electron: 9 Rutherford, 224 kN, 13 t'},
  'saturn-v': {ignicion: 8.9, a0: 34500 / 2970 - G, motores: 5, propulsante: 'queroseno',
    fuente: 'NASA, Saturn V Flight Manual: 34 500 kN, 2 970 t; encendido a T−8,9 s', fuente_en: 'NASA, Saturn V Flight Manual: 34,500 kN, 2,970 t; ignition at T−8.9 s'},
};
/** Datos de un vehículo; los que faltan, genéricos de queroseno (estimados). */
export const datosDespegue = (clave: string): DatosDespegue => DESPEGUE[clave] ?? {ignicion: 3, a0: 3.5, motores: 1, propulsante: 'queroseno',
  fuente: 'Valores genéricos (estimados): a₀ = 3,5 m/s², encendido a T−3 s', fuente_en: 'Generic values (estimated): a₀ = 3.5 m/s², ignition at T−3 s'};

/** Colores del penacho por propulsante: [núcleo, llama, intensidad de los diamantes de choque, opacidad]. */
const LLAMA: Record<Propulsante, [string, string, number, number]> = {
  queroseno: ['#FFF4D6', '#FF8A2E', 0.55, 1],
  metano: ['#F2F0FF', '#8FA8FF', 0.7, 0.55],
  hidrogeno: ['#F4F6FF', '#9DB4FF', 0.8, 0.4],
  solido: ['#FFFBF0', '#FFC27A', 0.15, 1.15],
};

/** Altura (m sobre la mesa) τ s después de soltar: la aceleración crece al vaciarse los depósitos (~1,7× a los 60 s). */
export const alturaDespegue = (d: DatosDespegue, tau: number) => {
  const t = Math.max(0, tau);
  return 0.5 * d.a0 * t * t * (1 + t / 60);
};

export type OpcionesDespegue = {
  en: THREE.Vector3;
  /** Unidades de mundo por metro. */
  escala: number;
  /** Segundo del encendido (los motores arrancan aquí; el despegue llega `ignicion` s después). */
  inicio: number;
  /** Clave del cohete (falcon-9, falcon-heavy, vulcan…). */
  vehiculo: string;
  /** Rumbo del foso de llamas (grados desde el norte, horario). Por defecto 0 (LC-39A: el foso abre al norte). */
  foso?: number;
  /** Con la plataforma genérica. Por defecto, sí. */
  plataforma?: boolean;
  /**
   * Solo el suelo (nube del sistema de agua, polvo y resplandor): el cohete, su llama y su estela los pone otro efecto
   * (la misión completa de src/mision-starship.ts con `vehiculo`), con el despegue a la vez.
   */
  soloSuelo?: boolean;
};

/** Segundos de vídeo que cubre el despegue (desde el encendido hasta que la estela se pierde). */
export const FIN_DESPEGUE = 45;

/**
 * Despegue de cualquier cohete del catálogo. Encendido en la mesa (resplandor, primeras bocanadas por el foso), suelta a los
 * `ignicion` s y sube con la aceleración real; la nube del sistema de agua sale en chorro por el foso (≈ 65 %) y rodea la mesa
 * (≈ 35 %, vapor del agua), con el frente que se levanta en rodillo, y el polvo del terraplén se abre en anillo bajo.
 */
export const despegueCohete = (o: OpcionesDespegue): Efecto => {
  const datos = COHETES_CON_FORMA.find((c) => c.clave === o.vehiculo);
  if (!datos) throw new Error(`Cohete sin forma en el catálogo: ${o.vehiculo}`);
  const d = datosDespegue(o.vehiculo);
  const grupo = new THREE.Group();
  grupo.position.copy(o.en);
  // El suelo de la plataforma (z = 0): la nube y el polvo se funden con él (src/particulas-suaves.ts).
  declararSuelo(grupo, 0);
  grupo.rotation.z = -(((o.foso ?? 0) - 90) * Math.PI) / 180; // +x local = rumbo del foso
  const k = o.escala;
  const local = new THREE.Group();
  local.scale.setScalar(k);
  grupo.add(local);
  if (o.plataforma !== false && !o.soloSuelo) local.add(plataformaLanzamiento());
  const mesa = ALTO_MESA_PLATAFORMA;
  const cohete = construirCohete(datos);
  local.add(cohete);
  if (o.soloSuelo) cohete.traverse((x) => { if ((x as THREE.Mesh).isMesh) x.visible = false; });
  const radio = (datos.diametro ?? 3.7) / 2;
  const alto = datos.alto ?? 50;
  // Penachos: uno en el núcleo y uno por acelerador lateral (posiciones de la forma).
  const [cal, tib, diam, opL] = LLAMA[d.propulsante];
  const acel = datos.forma?.acel;
  const bocas: {x: number; y: number; r: number; solido: boolean}[] = [{x: 0, y: 0, r: radio * 0.92, solido: false}];
  if (acel) for (let i = 0; i < acel.n; i++) {
    const ang = (i / acel.n) * Math.PI * 2 + (acel.n === 2 ? 0 : Math.PI / acel.n);
    bocas.push({x: Math.cos(ang) * acel.dist, y: Math.sin(ang) * acel.dist, r: (acel.diam / 2) * 0.95, solido: Boolean(d.solidos)});
  }
  const llamas = bocas.map((b) => {
    const [c1, c2, dd] = b.solido ? LLAMA.solido : [cal, tib, diam];
    const p = penacho(c1, c2, dd);
    p.grupo.position.set(b.x, b.y, 0);
    p.grupo.traverse((x) => (x.renderOrder = 3));
    cohete.add(p.grupo);
    return {p, b};
  });
  const halo = destello('#FFC27A');
  cohete.add(halo.obj);
  const suelo = new THREE.Mesh(new THREE.CircleGeometry(70, 40), new THREE.MeshBasicMaterial({map: texHalo(), color: lin('#FF9A4A'),
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false}));
  suelo.position.z = 1.4;
  local.add(suelo);
  // Estela de ascenso (tubo de humo con grumos y núcleo de fuego): u = τ / FIN_DESPEGUE.
  const tray = (tau: number) => new THREE.Vector3(0.004 * Math.pow(Math.max(0, tau), 3), 0, mesa + alturaDespegue(d, tau));
  const fumoso = d.solidos || d.propulsante === 'queroseno';
  const estelaHumo = trazaEstela((u) => tray(u * FIN_DESPEGUE), {color: d.solidos ? '#FAF8F4' : '#EEEAE3', colorViejo: '#BDB6AC',
    op: d.solidos ? 0.95 : fumoso ? 0.55 : 0.3, r0: radio * 1.6, crece: radio * (d.solidos ? 2.2 : 1.5), vida: d.solidos ? 60 : 22, entrada: 0.5,
    borde: 1.1, luz: 1, viento: new THREE.Vector3(-1.4, 0.9, 0), dur: FIN_DESPEGUE, minPx: 4 / k});
  const estelaFuego = trazaEstela((u) => tray(u * FIN_DESPEGUE), {color: cal, colorViejo: tib, op: 0.7 * opL, r0: radio, crece: radio * 0.6,
    vida: 0.5, aditiva: true, borde: 0.8, dur: FIN_DESPEGUE, minPx: 1.2 / k});
  estelaHumo.renderOrder = 1;
  if (!o.soloSuelo) local.add(estelaHumo, estelaFuego);
  // Resplandor a lo largo del chorro (la llama de queroseno ilumina el aire a su alrededor: en las fotos de Falcon 9 el
  // penacho es ancho, amarillo-blanco y con halo, no un hilo).
  const haloChorro = destello(tib);
  cohete.add(haloChorro.obj);
  // Nube del sistema de agua y escape: 720 bocanadas; polvo: 160 granos bajos y pardos.
  const N = 720;
  const nube = particulas(N, texBocanada(), false);
  local.add(nube.puntos);
  const NP = 320;
  const polvo = particulas(NP, texBocanada(), false);
  local.add(polvo.puntos);
  const pardo = lin('#CDB89A');
  // Luz de la nube (como la del Starship, src/mision-starship.ts): la columna del chorro y el abanico sobre el deflector
  // encienden el vapor cercano con la nube de por medio; lo lejano y lo que queda a la sombra de la nube, gris.
  const luzNube = luzNubeParticulas(N);
  const fuentesNube = [fuenteLlama(), fuenteLlama()];
  const pos = new THREE.Vector3();
  const actualizar = (t: number) => {
    TIEMPO_PARTICULAS.value = t;
    const s = t - o.inicio; // desde el encendido
    grupo.visible = s > -0.5;
    const mpp = unidadesPorPx(grupo, new THREE.Vector3()) / k;
    const fp = mpp > 0 ? THREE.MathUtils.clamp((40 * mpp) / alto, 1, 8) : 1;
    cohete.scale.setScalar(fp);
    const tau = s - d.ignicion; // desde que suelta
    const alt = alturaDespegue(d, tau);
    cohete.position.copy(tray(tau));
    cohete.rotation.y = tau > 0 ? Math.min(0.35, 0.00012 * tau * tau * tau) : 0; // cabeceo hacia +x (rumbo de ascenso)
    const empuje = suave(0, d.ignicion * 0.6 + 0.4, s);
    const parp = 0.93 + 0.07 * Math.sin(t * 47) * Math.sin(t * 29);
    const largo0 = alto * (0.5 + 0.9 * suave(-1, 1.5, tau)) + Math.min(alto * 1.2, alt * 0.05);
    // Apertura del chorro: al nivel del mar el escape de 9 Merlin se abre ~2× el diámetro de la etapa a poca distancia y
    // sigue ensanchándose con la altura (menos presión fuera); referente: retransmisiones de SpaceX, T+5–15 s.
    const ancho = 1.7 + Math.min(2.5, alt / 500);
    for (const {p, b} of llamas) {
      const sol = b.solido;
      // Los sólidos se encienden en T0 (despegue); los líquidos en el encendido.
      const on = sol ? suave(-0.2, 0.15, tau) : empuje;
      p.fijar(t, Math.max(b.r * 1.15, (3 * mpp) / fp), (sol ? largo0 * 1.3 : largo0) * parp, ancho, on * opL * (sol ? 1 : 1.25));
    }
    if (o.soloSuelo) for (const {p} of llamas) p.grupo.visible = false;
    const vis = o.soloSuelo ? 0 : 1;
    halo.fijar(new THREE.Vector3(0, 0, -radio * 2), Math.max(radio * 18, 34 * mpp) * parp * k, 0.85 * empuje * vis);
    haloChorro.fijar(new THREE.Vector3(0, 0, -largo0 * 0.35), Math.max(largo0 * 0.9, 40 * mpp) * parp * k, 0.45 * empuje * opL * vis);
    (suelo.material as THREE.MeshBasicMaterial).opacity = 0.6 * empuje * Math.exp(-alt / 160);
    suelo.visible = s > 0;
    for (const m of [estelaHumo, estelaFuego]) {
      const un = (m.material as THREE.ShaderMaterial).uniforms;
      un.uCabeza.value = clamp01(tau / FIN_DESPEGUE);
      un.uExtra.value = Math.max(0, tau - FIN_DESPEGUE);
      m.visible = tau > 0.5;
    }
    const potLlama = (opL > 0 ? 60 : 0) * empuje * parp * Math.sqrt(alto / 70);
    fuentesNube[0].a.copy(cohete.position);
    fuentesNube[0].b.set(cohete.position.x, cohete.position.y, Math.max(mesa * 0.5, cohete.position.z - largo0));
    fuentesNube[0].potencia = potLlama * 0.6 * (o.soloSuelo ? 0 : 1);
    fuentesNube[1].a.set(0, 0, mesa * 0.5);
    fuentesNube[1].b.copy(fuentesNube[1].a);
    fuentesNube[1].potencia = potLlama * Math.exp(-alt / 120);
    const fNube = mpp > 0 ? THREE.MathUtils.clamp((70 * mpp) / 200, 1, 10) : 1;
    const escalaNube = Math.sqrt(alto / 70) * (d.solidos ? 1.35 : 1) * (acel ? 1.25 : 1);
    nube.fijar((i, p) => {
      const nace = 0.2 + Math.pow(azar(i, 1), 1.2) * (d.ignicion + 7);
      const e = s - nace;
      if (e <= 0) return;
      const foso = azar(i, 2) < 0.65;
      let r: number;
      let az: number;
      let sube: number;
      if (foso) {
        // Chorro por el foso (+x): sale a ~60 m/s, frena y se abre en abanico; el frente rueda hacia arriba.
        az = (azar(i, 3) - 0.5) * (0.5 + 0.9 * clamp01(e / 6));
        const lejos = (60 + 200 * Math.pow(azar(i, 4), 0.6)) * escalaNube;
        r = 30 + lejos * (1 - Math.exp(-e / (2 + 2 * azar(i, 5))));
        const frente = suave(0.5, 1, (r - 30) / lejos);
        sube = (3 + 6 * azar(i, 6)) * e * (0.4 + 0.9 * frente) * escalaNube;
      } else {
        // Vapor del agua alrededor de la mesa: sube despacio y se abre.
        az = azar(i, 3) * Math.PI * 2;
        const rMax = (25 + 70 * azar(i, 4)) * escalaNube;
        r = 6 + rMax * (1 - Math.exp(-e / 3));
        sube = (mesa * 0.6 + (2 + 4 * azar(i, 6)) * e) * (0.8 + 0.4 * azar(i, 7));
      }
      pos.set(Math.cos(az) * r * fNube, Math.sin(az) * r * fNube, 3 + sube * Math.sqrt(fNube));
      pos.x -= 0.7 * e; // viento del mar
      pos.y += 0.5 * e;
      p.p.copy(pos);
      p.tam = Math.max(Math.min(90, (14 + 5 * e + 16 * azar(i, 8)) * escalaNube) * fNube, (20 + 10 * azar(i, 8)) * mpp) * k;
      const g = 0.88 + 0.09 * azar(i, 9);
      p.c.setRGB(g, g * 0.99, g * 0.97);
      p.a = 0.85 * suave(0, 0.5, e) * Math.exp(-e / 50);
    }, (P) => luzNube(P, k, fuentesNube));
    polvo.fijar((i, p) => {
      const e = s - d.ignicion + 0.3 - azar(i, 1) * 1.5;
      if (e <= 0) return;
      // Rachas: el polvo no sale en anillo parejo. Los granos se agrupan en ~7 lenguas (ángulos con más densidad, según la
      // forma del terraplén y los huecos entre edificios), algunas van mucho más lejos (chorros) y otras apenas salen.
      const lengua = Math.floor(azar(i, 10) * 7);
      const centro = azar(lengua, 11) * Math.PI * 2;
      const enLengua = azar(i, 12) < 0.72;
      const az = enLengua ? centro + (azar(i, 2) - 0.5) * (0.25 + 0.35 * azar(lengua, 13)) : azar(i, 2) * Math.PI * 2;
      const alcance = enLengua ? 0.6 + 1.1 * azar(lengua, 14) : 0.35 + 0.5 * azar(i, 15);
      const r = (16 + (90 + 70 * azar(i, 3)) * alcance * escalaNube * (1 - Math.exp(-e / (1.2 + 1.2 * azar(i, 16))))) * fNube;
      // Remolinos: los granos del frente se levantan y se curvan con el viento.
      const frente = suave(0.5, 1, r / ((16 + 160 * alcance * escalaNube) * fNube));
      p.p.set(Math.cos(az) * r - 0.9 * e, Math.sin(az) * r + 0.5 * e, 1.5 + (0.6 + 1.6 * azar(i, 4)) * e * (0.3 + 0.6 * frente));
      p.tam = Math.max((8 + 3 * e + 14 * azar(i, 5)) * (0.7 + 0.5 * alcance) * fNube, 14 * mpp) * k;
      // Densidad desigual y tono variable (arena seca más clara, tierra húmeda del agua más oscura).
      p.c.copy(pardo).multiplyScalar(0.8 + 0.3 * azar(i, 6));
      p.a = (enLengua ? 0.3 : 0.12) * (0.5 + 0.5 * azar(i, 7)) * suave(0, 0.4, e) * Math.exp(-e / (10 + 8 * azar(lengua, 17)));
    });
  };
  return {grupo, actualizar, liberar: () => liberar(grupo)};
};

/**
 * Luz de una nube de partículas (src/luz-nube.ts): sombra propia hacia el sol, cielo y la llama como fuentes con la nube
 * de por medio (lo de la llama, en g). Vistas reutilizadas por nube; `fuentes` en el marco local de las partículas.
 */
const luzNubeParticulas = (n: number) => {
  const vistas: BocanadaLuz[] = Array.from({length: n}, () => ({p: new THREE.Vector3(), r: 0, a: 0, c: new THREE.Color()}));
  const sal: LuzBocanada[] = [];
  const sol = new THREE.Vector3();
  return (P: {p: THREE.Vector3; tam: number; c: THREE.Color; a: number; g: THREE.Color}[], k: number, fuentes: FuenteLuz[]) => {
    for (let i = 0; i < P.length; i++) {
      vistas[i].p = P[i].p;
      vistas[i].c = P[i].c;
      vistas[i].a = P[i].a;
      vistas[i].r = (P[i].tam / k) * 0.4;
    }
    const s = SOL_PARTICULAS.value;
    sol.set(s.x, s.y, s.z).normalize();
    iluminarNube(vistas, {sol, relativa: true, fuentes}, sal);
    for (let i = 0; i < P.length; i++) P[i].g.copy(sal[i].brillo);
  };
};
const fuenteLlama = (): FuenteLuz => ({a: new THREE.Vector3(), b: new THREE.Vector3(), color: COL_LLAMA, potencia: 0, d0: 20});

// ── Aterrizaje de los propulsores de Falcon ──────────────────────────────────────────────────────────────────────────

export type OpcionesAterrizaje = {
  en: THREE.Vector3;
  escala: number;
  /** Segundo del encendido de aterrizaje. */
  inicio: number;
  /** 'zona' (LZ-1/LZ-2, hormigón) o 'barcaza' (ASDS, ~91 × 52 m sobre el mar). */
  sitio: 'zona' | 'barcaza';
  /** Desfase lateral (m) del segundo propulsor (Falcon Heavy: dos a la vez en LZ-1 y LZ-2). */
  desfase?: number;
};

/**
 * Encendido de aterrizaje («hoverslam»): un Merlin, desaceleración constante hasta cero en el contacto. Valores de las
 * retransmisiones de SpaceX (aprox.): empieza a ~2 km y dura ~26 s (barcaza) — v₀ = 2·h₀/D ≈ 154 m/s; las patas se abren en
 * los últimos ~10 s. Unidades: metros y segundos.
 */
export const ATERRIZAJE = {altura: 2000, duracion: 26, patas: 10};
export const alturaAterrizaje = (s: number) => {
  const D = ATERRIZAJE.duracion;
  const r = Math.max(0, D - s);
  return s < 0 ? ATERRIZAJE.altura : (ATERRIZAJE.altura * r * r) / (D * D);
};

export const aterrizajePropulsor = (o: OpcionesAterrizaje): Efecto => {
  const f9 = COHETES_CON_FORMA.find((c) => c.clave === 'falcon-9');
  if (!f9) throw new Error('Falta Falcon 9 en el catálogo');
  const grupo = new THREE.Group();
  grupo.position.copy(o.en);
  declararSuelo(grupo, 0);
  const k = o.escala;
  const local = new THREE.Group();
  local.scale.setScalar(k);
  grupo.add(local);
  // Base: zona de hormigón con el círculo (Ø ~ 85 m) o cubierta de la barcaza (91 × 52 m) sobre el mar.
  const base = new THREE.Group();
  if (o.sitio === 'zona') {
    const losa = new THREE.Mesh(new THREE.CircleGeometry(42, 64), new THREE.MeshStandardMaterial({color: '#BDB8AE', roughness: 0.95}));
    base.add(losa);
    const anillo = new THREE.Mesh(new THREE.RingGeometry(26, 28, 64), new THREE.MeshBasicMaterial({color: '#F2F0EA'}));
    anillo.position.z = 0.05;
    base.add(anillo);
  } else {
    const mar = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshStandardMaterial({color: '#284A5E', roughness: 0.35, metalness: 0.1}));
    mar.position.z = 0.6;
    base.add(mar);
    const cubierta = new THREE.Mesh(new THREE.BoxGeometry(91, 52, 6), new THREE.MeshStandardMaterial({color: '#4A4D52', roughness: 0.8}));
    cubierta.position.z = 1;
    base.add(cubierta);
    const x = new THREE.Mesh(new THREE.RingGeometry(14, 15.5, 48), new THREE.MeshBasicMaterial({color: '#E9E6DE'}));
    x.position.z = 4.05;
    base.add(x);
  }
  local.add(base);
  const cubiertaZ = o.sitio === 'barcaza' ? 4 : 0;
  // Primera etapa: la inferior del Falcon 9 (con patas y rejillas), sin la etapa superior.
  const total = construirCohete(f9);
  const etapa = total.getObjectByName('etapa-inferior') as THREE.Group;
  total.remove(etapa);
  local.add(etapa);
  const r = f9.diametro! / 2;
  const llama = penacho('#FFF4D6', '#FF8A2E', 0.6);
  llama.grupo.traverse((x) => (x.renderOrder = 3));
  etapa.add(llama.grupo);
  const halo = destello('#FFC27A');
  etapa.add(halo.obj);
  const N = 420;
  const nube = particulas(N, texBocanada(), false);
  local.add(nube.puntos);
  const luzNube = luzNubeParticulas(N);
  const fuentesNube = [fuenteLlama()];
  const desfase = o.desfase ?? 0;
  const actualizar = (t: number) => {
    TIEMPO_PARTICULAS.value = t;
    const s = t - o.inicio;
    const h = alturaAterrizaje(s);
    const mpp = unidadesPorPx(grupo, new THREE.Vector3()) / k;
    const fp = mpp > 0 ? THREE.MathUtils.clamp((30 * mpp) / 45, 1, 8) : 1;
    etapa.scale.setScalar(fp);
    // Bajada con ligera deriva lateral corregida al final (la etapa «se planta» en la diana).
    etapa.position.set(desfase + 40 * Math.pow(h / ATERRIZAJE.altura, 1.5), 0, cubiertaZ + h);
    etapa.rotation.y = 0.12 * Math.pow(h / ATERRIZAJE.altura, 1.2);
    const tocado = s >= ATERRIZAJE.duracion;
    const on = suave(-0.3, 0.3, s) * (tocado ? Math.exp(-(s - ATERRIZAJE.duracion) / 0.25) : 1);
    const parp = 0.93 + 0.07 * Math.sin(t * 53) * Math.sin(t * 31);
    llama.fijar(t, Math.max(r * 0.35, (2 * mpp) / fp), Math.min(60, 12 + h * 0.4) * parp, 1.3, on);
    halo.fijar(new THREE.Vector3(0, 0, -2), Math.max(r * 9, 24 * mpp) * k * parp, 0.8 * on);
    // Al acercarse (≲ 60 m), el chorro levanta polvo (zona) o vapor y rocío (barcaza) en anillo; tras el contacto se disipa.
    const sopla = clamp01(1 - h / 60) * (tocado ? 0 : 1);
    const tCerca = ATERRIZAJE.duracion * (1 - Math.sqrt(60 / ATERRIZAJE.altura)); // segundo en que baja de 60 m
    // El chorro del Merlin, de la tobera al suelo, alumbra el polvo o el rocío que levanta (con la nube de por medio).
    fuentesNube[0].a.set(etapa.position.x, 0, etapa.position.z);
    fuentesNube[0].b.set(etapa.position.x, 0, Math.max(cubiertaZ + 1, etapa.position.z - Math.min(60, 12 + h * 0.4)));
    fuentesNube[0].potencia = 25 * on * sopla * parp;
    const tinte = o.sitio === 'zona' ? lin('#C9B79C') : lin('#EEF2F4');
    nube.fijar((i, p) => {
      const e = s - tCerca - azar(i, 1) * (ATERRIZAJE.duracion - tCerca + 0.5);
      if (e <= 0) return;
      const az = azar(i, 2) * Math.PI * 2;
      const rr = (r + (45 + 50 * azar(i, 3)) * (1 - Math.exp(-e / 1.8))) * Math.sqrt(fp);
      p.p.set(desfase + Math.cos(az) * rr - 0.6 * e, Math.sin(az) * rr + 0.4 * e, cubiertaZ + 1 + (1.5 + 3 * azar(i, 4)) * e * suave(0.6, 1, rr / (60 * Math.sqrt(fp))));
      p.tam = Math.max((7 + 3.5 * e + 9 * azar(i, 5)) * Math.sqrt(fp), 12 * mpp) * k;
      p.c.copy(tinte).multiplyScalar(0.92 + 0.08 * azar(i, 6));
      p.a = 0.75 * suave(0, 0.4, e) * Math.exp(-e / 18);
    }, (P) => luzNube(P, k, fuentesNube));
  };
  return {grupo, actualizar, liberar: () => liberar(grupo)};
};


// ── Conexión con la misión del mapa (src/capa-ataques.ts) ──────────────────────────────────────────────────────────────

export type OpcionesVehiculoMision = {
  /** Clave del cohete (no Starship). */
  vehiculo: string;
  en: THREE.Vector3;
  escala: number;
  /** Segundo de vídeo del encendido de la misión. */
  inicio: number;
  /** Segundo de vídeo (desde el encendido) en que la misión despega y en que acaba el regreso del propulsor. */
  despegueEn: number;
  regresoEn?: number;
  /** Rumbo del ascenso (grados desde el norte). */
  rumbo: number;
  /** 'amerizaje' en la misión = barcaza en el mar para Falcon; si no, zona de aterrizaje junto a la plataforma. */
  regreso?: 'torre' | 'amerizaje';
};

/**
 * Efectos propios de un cohete del catálogo en la misión del mapa: suelo de su despegue (deluge, polvo, resplandor) a la
 * vez que el despegue de la misión, y, si es recuperable (Falcon), el aterrizaje de su propulsor (dos en Falcon Heavy:
 * los laterales en LZ-1 y LZ-2) en zona de aterrizaje (~9 km al lado, como LZ-1 desde el SLC-40) o en barcaza (~600 km
 * por el rumbo, como la ASDS en el Atlántico).
 */
export const efectosVehiculoMision = (o: OpcionesVehiculoMision): Efecto[] => {
  const d = datosDespegue(o.vehiculo);
  const out: Efecto[] = [despegueCohete({en: o.en, escala: o.escala, inicio: o.inicio + o.despegueEn - d.ignicion, vehiculo: o.vehiculo,
    foso: o.rumbo + 180, soloSuelo: true})];
  if (d.recuperable && o.regresoEn != null) {
    const a = ((90 - o.rumbo) * Math.PI) / 180;
    const dir = new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
    const lado = new THREE.Vector3(-dir.y, dir.x, 0);
    const barcaza = o.regreso === 'amerizaje';
    const sitio = o.en.clone().addScaledVector(barcaza ? dir : lado, (barcaza ? 600000 : 9000) * o.escala);
    const ini = o.inicio + o.regresoEn - ATERRIZAJE.duracion;
    out.push(aterrizajePropulsor({en: sitio, escala: o.escala, inicio: ini, sitio: barcaza ? 'barcaza' : 'zona'}));
    if (o.vehiculo === 'falcon-heavy' && !barcaza) out.push(aterrizajePropulsor({en: sitio, escala: o.escala, inicio: ini, sitio: 'zona', desfase: 300}));
  }
  return out;
};

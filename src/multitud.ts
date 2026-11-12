// Multitudes de época del estilo «videojuego» (docs/noche/tareas/modo-videojuego.md, puntos 3 y 4): detrás de cada
// formación de época (falange, cohorte, arqueros, caballería…) va el resto de la unidad, cientos de figuras low-poly
// instanciadas (InstancedMesh: un dibujo por parte, unas 8 llamadas para todo el campo) con el paso real entre hombres;
// marcan el paso, cargan, los arqueros tiran voleas en arco sobre la formación enemiga más cercana y las masas en
// movimiento levantan polvo. Qué se siembra y cómo se mueve lo decide src/videojuego.ts (probado en Node); aquí solo se
// coloca y se pinta. Capa propia con sus materiales, luces y renderer (regla 22: nada compartido con las piezas).
// Sin IA generativa: geometría de cajas y conos hecha aquí; los colores de túnica, del bando de la pieza.
import type {CustomLayerInterface, Map as MapLibre} from 'maplibre-gl';
import {MercatorCoordinate} from 'maplibre-gl';
import * as THREE from 'three';
import {piezaPorClave} from './catalogo3d';
import {desfaseZoom} from './camara';
import type {Modelo3d} from './modelos3d';
import {tamanoDe} from './modelos3d';
import {ESCALA_PIEZAS} from './escala-estado';
import {arcoFlecha, cupoMultitud, escalaUnidadesJuego, edadHumo, edadHumoCanon, esArtilleria, edadPolvo, HUMO_POR_DESCARGA, radioHumo, radioPolvo, estadoMultitud, faseFlecha, FLECHAS_VOLEA, kitMultitud, MAX_MULTITUD,
  planMultitud, POLVO_POR_FORMACION, poseMultitud, type EstadoMultitud, type KitMultitud, type PlanMultitud} from './videojuego';
import {situarCamara} from './camara-capa3d';

/** Por debajo de este zoom no hay multitud (a escala de región las figuras serían polvo de píxeles). */
export const ZOOM_MULTITUD = 9.5;
const MAX_FLECHAS = 600;
const MAX_POLVO = 400;

// ── Geometría (metros; z arriba, y adelante; base en z = 0) ──────────────────────────────────────────────────────────
const caja = (w: number, d: number, h: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, d, h).translate(x, y, z + h / 2);
const unir = (gs: THREE.BufferGeometry[], tonos: number[][]) => {
  const pos: number[] = [], col: number[] = [];
  gs.forEach((g, k) => {
    const p = (g.index ? g.toNonIndexed() : g).getAttribute('position');
    for (let v = 0; v < p.count; v++) {
      pos.push(p.getX(v), p.getY(v), p.getZ(v));
      col.push(...tonos[k]);
    }
    g.dispose();
  });
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  r.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  r.computeVertexNormals();
  return r;
};
const BLANCO = [1, 1, 1], OSCURO = [0.55, 0.55, 0.58];
/** Cuerpo teñible (túnica = color del bando por instancia): piernas algo más oscuras, torso y brazos. */
const geoCuerpo = () => unir([caja(0.18, 0.2, 0.82, -0.11, 0, 0), caja(0.18, 0.2, 0.82, 0.11, 0, 0),
  caja(0.5, 0.3, 0.62, 0, 0, 0.8), caja(0.13, 0.16, 0.56, -0.32, 0.04, 0.84), caja(0.13, 0.16, 0.56, 0.32, 0.04, 0.84)],
[OSCURO, OSCURO, BLANCO, BLANCO, BLANCO]);
const PIEL = [0.86, 0.66, 0.5], BRONCE = [0.78, 0.6, 0.3], HIERRO = [0.62, 0.64, 0.68], MADERA = [0.45, 0.31, 0.18],
  CUERO = [0.42, 0.28, 0.16], CABALLO = [0.42, 0.28, 0.18];
/** Cabeza y equipo, sin teñir (cada kit lo suyo). */
const geoEquipo = (kit: KitMultitud) => {
  const cabeza = new THREE.IcosahedronGeometry(0.13, 0).translate(0, 0.02, 1.56);
  const casco = new THREE.ConeGeometry(0.16, 0.2, 6).rotateX(Math.PI / 2).translate(0, 0.01, 1.68);
  const g: THREE.BufferGeometry[] = [cabeza, casco], t: number[][] = [PIEL, kit === 'fusil' ? [0.15, 0.15, 0.18] : BRONCE];
  if (kit === 'lanza') {
    g.push(new THREE.CylinderGeometry(0.025, 0.025, 2.6, 4).rotateX(Math.PI / 2 - 0.25).translate(0.34, 0.3, 1.3)); t.push(MADERA);
    g.push(new THREE.ConeGeometry(0.05, 0.22, 4).rotateX(Math.PI / 2 - 0.25).translate(0.34, 0.65, 2.6)); t.push(HIERRO);
    g.push(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 8).rotateX(Math.PI / 2).translate(-0.33, 0.24, 1.0)); t.push(BRONCE);
  } else if (kit === 'arco') {
    g.push(new THREE.TorusGeometry(0.55, 0.025, 3, 8, Math.PI).rotateY(Math.PI / 2).rotateX(-0.5).translate(-0.3, 0.3, 1.25)); t.push(MADERA);
    g.push(caja(0.12, 0.12, 0.5, 0.18, -0.2, 0.9)); t.push(CUERO); // aljaba
  } else if (kit === 'fusil') {
    g.push(new THREE.CylinderGeometry(0.025, 0.025, 1.5, 4).rotateX(Math.PI / 2 + 0.25).translate(0.3, -0.1, 1.45)); t.push([0.3, 0.22, 0.15]);
    g.push(caja(0.36, 0.06, 0.12, 0, 0.16, 1.12)); t.push([0.92, 0.92, 0.9]); // correajes
  } else {
    // Jinete: caballo (cuerpo, cuello, cabeza y cuatro patas), lanza corta; el jinete es un cuerpo teñido subido.
    g.push(caja(0.5, 1.7, 0.6, 0, 0, 0.85)); t.push(CABALLO);
    g.push(caja(0.26, 0.55, 0.5, 0, 0.85, 1.25)); t.push(CABALLO);
    g.push(caja(0.22, 0.55, 0.24, 0, 1.15, 1.6)); t.push(CABALLO);
    for (const [x, y] of [[-0.17, 0.65], [0.17, 0.65], [-0.17, -0.65], [0.17, -0.65]]) { g.push(caja(0.11, 0.11, 0.85, x, y, 0)); t.push([0.3, 0.2, 0.13]); }
    g.push(new THREE.CylinderGeometry(0.02, 0.02, 2.8, 4).rotateX(0.35).translate(0.35, 0.9, 2.1)); t.push(MADERA);
    // Cabeza y casco del jinete, a su altura (el cuerpo teñido va subido 0,95 m).
    cabeza.translate(0, 0, 0.95);
    casco.translate(0, 0, 0.95);
  }
  return unir(g, t);
};
const ALTO_JINETE = 0.95;

type Formacion = {clave: string; kit: KitMultitud; plan: PlanMultitud; color: THREE.Color; o: MercatorCoordinate; cota: number;
  largo: number; escalaM: number; rumbo: number; estado: EstadoMultitud; op: number; objetivo: MercatorCoordinate | null};

class CapaMultitud implements CustomLayerInterface {
  id = 'mm-multitud';
  type = 'custom' as const;
  renderingMode = '3d' as const;
  activo = false;
  datos: Modelo3d[] = [];
  tiempo = 0;
  private map!: MapLibre;
  private renderer: THREE.WebGLRenderer | null = null;
  private gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  private camara = new THREE.Camera();
  private escena = new THREE.Scene();
  private cuerpo: THREE.InstancedMesh;
  private equipo = new Map<KitMultitud, THREE.InstancedMesh>();
  private flechas: THREE.InstancedMesh;
  private polvo: THREE.InstancedMesh;
  private planes = new Map<string, PlanMultitud>();
  /** Figuras, flechas y bocanadas pintadas en el último fotograma (la prueba y el perfil lo leen). */
  cuenta = {figuras: 0, flechas: 0, polvo: 0, formaciones: 0, ms: 0};

  constructor() {
    this.escena.add(new THREE.HemisphereLight('#DCEBFF', '#4A5A3A', 1.5));
    const sol = new THREE.DirectionalLight('#FFF1D6', 2.4);
    sol.position.set(0.6, -0.8, 1.2);
    this.escena.add(sol);
    const mat = () => {
      const m = new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true});
      m.userData.propio = true;
      return m;
    };
    const instanciada = (g: THREE.BufferGeometry, n: number, m = mat()) => {
      const im = new THREE.InstancedMesh(g, m, n);
      im.count = 0;
      im.frustumCulled = false;
      im.setColorAt(0, new THREE.Color());
      this.escena.add(im);
      return im;
    };
    this.cuerpo = instanciada(geoCuerpo(), MAX_MULTITUD);
    for (const kit of ['lanza', 'arco', 'fusil', 'jinete'] as const) this.equipo.set(kit, instanciada(geoEquipo(kit), MAX_MULTITUD));
    // Flecha: asta y punta a lo largo de +y (exagerada ×3 para leerse a escala de batalla, como las figuras del mapa).
    this.flechas = instanciada(unir([new THREE.CylinderGeometry(0.03, 0.03, 2.4, 3),
      new THREE.ConeGeometry(0.08, 0.3, 4).translate(0, 1.35, 0)], [[0.25, 0.18, 0.1], [0.2, 0.2, 0.22]]), MAX_FLECHAS);
    // Polvo y humo comparten malla: material blanco y el color va por instancia (tierra para el polvo, gris para el humo).
    const mp = new THREE.MeshLambertMaterial({color: '#FFFFFF', transparent: true, opacity: 0.55, depthWrite: false, flatShading: true});
    mp.userData.propio = true;
    this.polvo = instanciada(new THREE.IcosahedronGeometry(1, 0), MAX_POLVO, mp);
  }

  onAdd(map: MapLibre, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    if (!this.renderer || this.gl !== gl) {
      this.renderer?.dispose();
      this.renderer = new THREE.WebGLRenderer({canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true});
      this.renderer.autoClear = false;
      this.gl = gl;
    }
  }

  onRemove() {
    this.renderer?.renderLists.dispose();
  }

  /** Formaciones con multitud de los datos actuales, con su sitio, escala, estado y objetivo de tiro. */
  private formaciones(origen: MercatorCoordinate): Formacion[] {
    const z = this.map.getZoom();
    const mundo = 512 * Math.pow(2, z);
    const zRef = z - desfaseZoom(this.map.getContainer().clientHeight);
    const reduccion = Math.min(1, Math.max(0.55, 0.55 + 0.225 * (zRef - 3)));
    const caja = this.map.getContainer();
    const formato = escalaUnidadesJuego(caja.clientWidth, caja.clientHeight);
    const conKit = this.datos.filter((d) => d.op > 0.05).map((d) => ({d, p: piezaPorClave(d.modelo)}))
      .map(({d, p}) => ({d, p, kit: p ? kitMultitud(d.modelo, p.tipo) : null})).filter((x) => x.kit && x.p);
    const cupo = cupoMultitud(conKit.length);
    const lista = conKit.map(({d, p, kit}, i) => {
      const metros = p!.metros ?? [10, 10, 2];
      // A escala real (docs/ESCALA-REAL.md): un largo de la pieza son sus metros de ficha en Mercator, como en la capa 3D.
      const largo = p!.metros && !ESCALA_PIEZAS.noAEscala
        ? metros[0] * MercatorCoordinate.fromLngLat({lng: d.en[0], lat: d.en[1]}, 0).meterInMercatorCoordinateUnits()
        : (70 * d.tam * tamanoDe(d.modelo) * reduccion * formato) / mundo;
      const clave = `${d.modelo}|${i}|${cupo}`;
      let plan = this.planes.get(clave);
      if (!plan) this.planes.set(clave, plan = planMultitud(kit!, metros[0], metros[1], cupo, i + 1 + (d.semilla ?? 0) * 31));
      const cota = this.map.getTerrain() ? this.map.queryTerrainElevation({lng: d.en[0], lat: d.en[1]}) ?? 0 : 0;
      const o = MercatorCoordinate.fromLngLat({lng: d.en[0], lat: d.en[1]}, cota);
      return {clave, kit: kit!, plan, color: new THREE.Color(d.color), o, cota: o.z - origen.z, largo, escalaM: largo / metros[0],
        rumbo: d.rumbo, estado: 'quieta' as EstadoMultitud, op: d.op, objetivo: null as MercatorCoordinate | null, vel: d.velocidad ?? 0};
    });
    // Enemigo más cercano (otro color): decide la carga y el blanco de las voleas.
    for (const f of lista) {
      let mejor: (typeof lista)[number] | null = null, dmin = Infinity;
      for (const g of lista) {
        if (g === f || g.color.equals(f.color)) continue;
        const dd = Math.hypot(g.o.x - f.o.x, g.o.y - f.o.y);
        if (dd < dmin) { dmin = dd; mejor = g; }
      }
      f.estado = estadoMultitud(f.vel, dmin / Math.max(1e-12, f.largo));
      // Alcance del arco: hasta 8 largos de pieza (a escala del mapa, como todo lo demás).
      if (mejor && dmin < 8 * f.largo) f.objetivo = mejor.o;
    }
    return lista;
  }

  private componer(origen: MercatorCoordinate) {
    const t0 = performance.now();
    const t = this.tiempo;
    const forms = this.formaciones(origen);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'ZXY'), p = new THREE.Vector3(),
      s = new THREE.Vector3(), col = new THREE.Color(), blanco = new THREE.Color();
    let nf = 0, nfl = 0, np = 0;
    const nk = {lanza: 0, arco: 0, fusil: 0, jinete: 0};
    for (const f of forms) {
      const giro = (-f.rumbo * Math.PI) / 180, cg = Math.cos(giro), sg = Math.sin(giro);
      // De unidades de pieza a Mercator relativo al origen (y invertida, como en src/decorado.ts).
      const lugar = (x: number, y: number, zM: number) => p.set(f.o.x - origen.x + (x * cg - y * sg) * f.largo,
        -(f.o.y - origen.y) + (x * sg + y * cg) * f.largo, f.cota + zM * f.escalaM);
      const jin = f.kit === 'jinete';
      const eq = this.equipo.get(f.kit)!;
      f.plan.forEach((h, k) => {
        if (nf >= MAX_MULTITUD) return;
        const pose = poseMultitud(t, f.estado, h.fase, jin);
        const dx = pose.desorden ? Math.sin(h.fase * 3.1) * pose.desorden * f.escalaM / f.largo : 0;
        const dy = pose.desorden ? Math.cos(h.fase * 2.3) * pose.desorden * f.escalaM / f.largo : 0;
        // Entrada: la masa aparece de la primera fila hacia atrás (op de la pieza).
        if (f.op < 1 && k / f.plan.length > f.op) return;
        lugar(h.x + dx, h.y + dy, pose.alza);
        e.set(pose.inclina, pose.balanceo, giro);
        q.setFromEuler(e);
        s.setScalar(f.escalaM);
        m.compose(p, q, s);
        eq.setMatrixAt(nk[f.kit]++, m);
        eq.setColorAt(nk[f.kit] - 1, blanco.setScalar(0.9 + 0.1 * Math.sin(h.fase * 5)));
        if (jin) {
          lugar(h.x + dx, h.y + dy, pose.alza + ALTO_JINETE);
          s.setScalar(f.escalaM * 0.9);
          m.compose(p, q, s);
        }
        this.cuerpo.setMatrixAt(nf, m);
        this.cuerpo.setColorAt(nf++, col.copy(f.color).multiplyScalar(0.85 + 0.15 * Math.sin(h.fase * 7)));
      });
      // Voleas: flechas desde la masa de arqueros hacia el centro de la formación enemiga, con dispersión.
      if (f.kit === 'arco' && f.objetivo && f.op > 0.5) {
        const tx = f.objetivo.x - origen.x, ty = -(f.objetivo.y - origen.y);
        for (let k = 0; k < FLECHAS_VOLEA && nfl < 600; k++) {
          const u = faseFlecha(t, k);
          if (u == null) continue;
          const h = f.plan[(k * 7) % f.plan.length];
          lugar(h.x, h.y, 1.6);
          const sx = p.x, sy = p.y, sz = p.z;
          const ex = tx + Math.sin(k * 12.9) * 0.6 * f.largo, ey = ty + Math.cos(k * 7.7) * 0.6 * f.largo;
          const d = Math.hypot(ex - sx, ey - sy);
          const a = arcoFlecha(u, d, d * 0.28);
          const rx = (ex - sx) / (d || 1), ry = (ey - sy) / (d || 1);
          p.set(sx + rx * a.avance, sy + ry * a.avance, sz + a.alto);
          // Flecha a lo largo de +y: gira hacia el rumbo y se inclina con la tangente.
          e.set(a.angulo, 0, Math.atan2(-rx, ry), 'ZXY');
          q.setFromEuler(e);
          s.setScalar(f.escalaM * 3);
          this.flechas.setMatrixAt(nfl, m.compose(p, q, s));
          this.flechas.setColorAt(nfl++, blanco.setScalar(1));
        }
      }
      // Polvo tras la última fila y entre las filas de las masas en marcha o carga (más bajo los cascos de la caballería).
      // A escala de la pieza (largos), no de metros: si no, a escala de batalla no se ve. Sutil: tierra clara al 30 %.
      const npf = Math.round(POLVO_POR_FORMACION[f.estado] * (jin ? 1.5 : 1));
      if (npf && f.plan.length && f.op > 0.3) {
        const fondo = f.plan[f.plan.length - 1].y;
        const ancho = Math.max(...f.plan.map((h) => Math.abs(h.x)));
        for (let k = 0; k < npf && np < MAX_POLVO; k++) {
          const edad = edadPolvo(t, k, npf);
          lugar(Math.sin(k * 91.7) * ancho, fondo * (0.6 + 0.4 * ((k * 0.618) % 1)) - edad * 0.25, 0.5 + edad * 2);
          s.setScalar(f.largo * Math.max(0.005, radioPolvo(edad, f.estado === 'carga')));
          this.polvo.setMatrixAt(np, m.compose(p, q.identity(), s.set(s.x, s.y, s.z * 0.55)));
          this.polvo.setColorAt(np++, col.set('#D8C49C').multiplyScalar(1 - edad * 0.15));
        }
      }
      // Humo de pólvora: la fusilería con enemigo a tiro descarga cada PERIODO_FUEGO s y deja una cortina delante.
      if (f.kit === 'fusil' && f.objetivo && f.op > 0.5 && f.plan.length) {
        // La multitud va detrás de su pieza (y < −0,5): el humo sale delante de la pieza, no entre las filas (allí la tapaba).
        const frente = Math.max(...f.plan.map((h) => h.y));
        const ancho = Math.max(...f.plan.map((h) => Math.abs(h.x)));
        for (let k = 0; k < HUMO_POR_DESCARGA && np < MAX_POLVO; k++) {
          const edad = edadHumo(t, k);
          if (edad == null) continue;
          lugar(((k / (HUMO_POR_DESCARGA - 1)) * 2 - 1) * ancho, Math.max(frente, 0.5) + 0.1 + edad * 0.2, 1.5 + edad * 2);
          s.setScalar(f.largo * radioHumo(edad));
          this.polvo.setMatrixAt(np, m.compose(p, q.identity(), s));
          this.polvo.setColorAt(np++, col.setScalar(0.93 - edad * 0.12));
        }
      }
    }
    // Artillería de época: humo en la boca al disparar contra la formación enemiga más cercana (a tiro: 12 largos).
    {
      const mundo = 512 * Math.pow(2, this.map.getZoom());
      this.datos.forEach((d, i) => {
        if (d.op < 0.5 || !esArtilleria(d.modelo)) return;
        const cota = this.map.getTerrain() ? this.map.queryTerrainElevation({lng: d.en[0], lat: d.en[1]}) ?? 0 : 0;
        const o = MercatorCoordinate.fromLngLat({lng: d.en[0], lat: d.en[1]}, cota);
        const caja = this.map.getContainer();
        const mts = piezaPorClave(d.modelo)?.metros;
        const largo = mts && !ESCALA_PIEZAS.noAEscala ? mts[0] * o.meterInMercatorCoordinateUnits()
          : (70 * d.tam * tamanoDe(d.modelo) * escalaUnidadesJuego(caja.clientWidth, caja.clientHeight)) / mundo;
        const col0 = new THREE.Color(d.color);
        let mejor: Formacion | null = null, dmin = Infinity;
        for (const g of forms) {
          if (g.color.equals(col0)) continue;
          const dd = Math.hypot(g.o.x - o.x, g.o.y - o.y);
          if (dd < dmin) { dmin = dd; mejor = g; }
        }
        if (!mejor || dmin > 12 * Math.max(largo, mejor.largo)) return;
        const rx = (mejor.o.x - o.x) / dmin, ry = -(mejor.o.y - o.y) / dmin;
        for (let k = 0; k < 6 && np < MAX_POLVO; k++) {
          const edad = edadHumoCanon(t, k, i);
          if (edad == null) continue;
          const avance = largo * (0.55 + edad * (0.5 + 0.15 * k));
          const lado = Math.sin(k * 2.7) * largo * 0.15 * edad;
          p.set(o.x - origen.x + rx * avance - ry * lado, -(o.y - origen.y) + ry * avance + rx * lado, o.z - origen.z + largo * (0.08 + edad * 0.25));
          s.setScalar(largo * (0.1 + 0.3 * Math.sqrt(edad)));
          this.polvo.setMatrixAt(np, m.compose(p, q.identity(), s));
          this.polvo.setColorAt(np++, col.setScalar(0.95 - edad * 0.15));
        }
      });
    }
    const fin = (im: THREE.InstancedMesh, n: number) => {
      im.count = n;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    };
    fin(this.cuerpo, nf);
    for (const [kit, im] of this.equipo) fin(im, nk[kit]);
    fin(this.flechas, nfl);
    fin(this.polvo, np);
    this.cuenta = {figuras: nf, flechas: nfl, polvo: np, formaciones: forms.length, ms: performance.now() - t0};
    ultima = this.cuenta;
    return nf + nfl + np;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, opciones: {defaultProjectionData: {mainMatrix: ArrayLike<number>}}) {
    if (!this.activo || !this.renderer || !this.datos.length || this.map.getZoom() < ZOOM_MULTITUD) {
      this.cuenta = {figuras: 0, flechas: 0, polvo: 0, formaciones: 0, ms: 0};
      return;
    }
    const c = this.map.getCenter();
    const o = MercatorCoordinate.fromLngLat(c, 0);
    if (!this.componer(o)) return;
    // Cámara real (src/camara-capa3d.ts): ojo del sombreador en su sitio, no en el origen local de la capa.
    situarCamara(this.camara, new THREE.Matrix4().fromArray(Array.from(opciones.defaultProjectionData.mainMatrix))
      .multiply(new THREE.Matrix4().makeTranslation(o.x, o.y, 0).scale(new THREE.Vector3(1, -1, 1))), 'multitud');
    this.renderer.resetState();
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.render(this.escena, this.camara);
    this.renderer.resetState();
  }
}

let ultima: CapaMultitud['cuenta'] | null = null;
/** Recuento del último fotograma pintado en cualquier mapa (render.html: window.eeMultitud). */
export const ultimaMultitud = () => ultima;
const capas = new WeakMap<MapLibre, CapaMultitud>();
/** Recuento del último fotograma (prueba y perfil de rendimiento). */
export const cuentaMultitud = (map: MapLibre) => capas.get(map)?.cuenta ?? null;

/**
 * Enciende o apaga las multitudes de época (solo con el estilo videojuego). `datos`: las mismas piezas que la capa 3D;
 * solo las formaciones de época con equipo (src/videojuego.ts, kitMultitud) llevan multitud. `t`: tiempo del vídeo.
 */
export const fijarMultitud = (map: MapLibre, activo: boolean, datos: Modelo3d[], t = 0) => {
  // Medida de rendimiento antes/después (scripts/videojuego/perf-multitud.mjs): apaga la multitud sin tocar el proyecto.
  if ((globalThis as {eeSinMultitud?: boolean}).eeSinMultitud) activo = false;
  let capa = capas.get(map);
  if (!capa) {
    if (!activo) return;
    capa = new CapaMultitud();
    capas.set(map, capa);
  }
  capa.activo = activo;
  capa.datos = activo ? datos : [];
  capa.tiempo = t;
  if (activo && !map.getLayer(capa.id)) {
    const antes = ['mm-3d', 'mm-columnas', 'mm-fichas-sombra', 'mm-fichas', 'mm-pins-papel', 'mm-textos'].find((id) => map.getLayer(id));
    map.addLayer(capa, antes);
  }
  if (activo) map.triggerRepaint();
};

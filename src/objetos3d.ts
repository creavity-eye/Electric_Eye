// Objects · 3D viewer: any piece of the 3D catalogue (src/catalogo3d.ts) taken apart Anatomy-style. Each mesh of the
// detailed build (crearPiezaDetalle keeps every part as its own mesh) slides out along the line from the object's
// centre, eased like the Anatomy kit; X-ray turns every part into a ghost; clicking a part lights it up and names it.
// "Record" captures the canvas to a WebM (MediaRecorder): assemble → apart → X-ray → reassemble, in 9:16 or 16:9.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {catalogo3d} from './catalogo3d';
import {crearPiezaDetalle} from './modelos3d';
import {ESTILOS} from './anatomia-estilos';
import {ferroSinFusion} from './ferrocarriles-historicos';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

type Parte = {m: THREE.Mesh; base: THREE.Vector3; dir: THREE.Vector3; mats: THREE.Material[]; borde: THREE.LineSegments};
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const montarVisor3d = (raiz: HTMLElement) => {
  const piezas = catalogo3d().filter((p) => p.familia !== 'monumento');
  raiz.innerHTML = '';
  const barra = document.createElement('div');
  barra.className = 'obj-barra';
  const lienzo = document.createElement('div');
  lienzo.className = 'obj-lienzo';
  const rotulo = document.createElement('div');
  rotulo.className = 'obj-rotulo';
  const tarjeta = document.createElement('div');
  tarjeta.className = 'obj-tarjeta';
  const [tFig, tTit, tPista, tDato] = ['obj-fig', 'obj-tit', 'obj-pista', 'obj-dato'].map((c) => {
    const n = document.createElement('span');
    n.className = c;
    tarjeta.append(n);
    return n;
  });
  tFig.textContent = 'Fig 1';
  tPista.textContent = 'TAKE IT APART · CLICK A PART';
  lienzo.append(rotulo, tarjeta);
  raiz.append(barra, lienzo);

  const buscar = document.createElement('input');
  buscar.type = 'search';
  buscar.placeholder = 'Search: locomotive, Rocket, Abrams, F-16…';
  buscar.setAttribute('list', 'obj-lista');
  buscar.setAttribute('aria-label', 'Object');
  const lista = document.createElement('datalist');
  lista.id = 'obj-lista';
  for (const p of piezas) {
    const o = document.createElement('option');
    o.value = p.nombre_en ?? p.nombre;
    o.dataset.clave = p.clave;
    lista.append(o);
  }
  const control = (texto: string, titulo: string) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = texto;
    b.title = titulo;
    return b;
  };
  const sep = document.createElement('label');
  sep.className = 'obj-desliz';
  sep.textContent = 'Apart ';
  const desliz = document.createElement('input');
  desliz.type = 'range';
  desliz.min = '0';
  desliz.max = '1';
  desliz.step = '0.01';
  desliz.value = '0';
  sep.append(desliz);
  const bApart = control('Take apart', 'Animate the exploded view');
  const bRayos = control('X-ray', 'See through the shell');
  bRayos.setAttribute('aria-pressed', 'false');
  const estilo = document.createElement('select');
  estilo.setAttribute('aria-label', 'Style');
  // «Anatomy line» (default): white matte parts, thin grey outlines, near-isometric camera and the Fig card.
  estilo.append(new Option('Anatomy line', 'linea'));
  estilo.value = 'linea';
  for (const e of ESTILOS) estilo.append(new Option(e.nombre.en, e.id));
  const formato = document.createElement('select');
  formato.setAttribute('aria-label', 'Video format');
  formato.append(new Option('16:9', '16x9'), new Option('9:16', '9x16'));
  const bGrabar = control('● Record video', 'Records assemble → apart → X-ray → reassemble (≈10 s) as WebM');
  bGrabar.className = 'obj-grabar';
  barra.append(buscar, lista, sep, bApart, bRayos, estilo, formato, bGrabar);

  // ── Scene ──
  const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  lienzo.prepend(renderer.domElement);
  const escena = new THREE.Scene();
  escena.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  escena.environmentIntensity = 1.2;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;
  const camara = new THREE.PerspectiveCamera(35, 16 / 9, 0.01, 1000);
  const orbita = new OrbitControls(camara, renderer.domElement);
  orbita.enableDamping = true;
  const hemi = new THREE.HemisphereLight(0xffffff, 0xc8c8c4, 2.4);
  escena.add(hemi);
  const sol = new THREE.DirectionalLight(0xffffff, 3.2);
  const relleno = new THREE.DirectionalLight(0xfff1e0, 1.4);
  relleno.position.set(-6, 3, -4);
  escena.add(relleno);
  sol.position.set(5, 8, 6);
  escena.add(sol);
  let objeto: THREE.Group | null = null;
  let partes: Parte[] = [];
  let radio = 1;
  let apart = 0;
  let rayos = false;
  let elegida: Parte | null = null;
  const fantasma = new THREE.MeshStandardMaterial({color: 0x9ff3ff, transparent: true, opacity: 0.28, depthWrite: false, emissive: 0x2a8fa0, emissiveIntensity: 0.4});
  const luz = new THREE.MeshStandardMaterial({color: 0xff8a2a, emissive: 0xff6a00, emissiveIntensity: 0.9});
  // Anatomy's four-tone shading (kit/iso.css, light theme: shade-0…3 and the lit top), as toon bands: one fixed key
  // light from above-left makes tops the lightest band and each side a step darker, flat, with no specular.
  const bandas = new Uint8Array([0xc4, 0xd2, 0xdf, 0xec, 0xfb].flatMap((v) => [v, v, v - 2, 255]));
  const rampa = new THREE.DataTexture(bandas, 5, 1, THREE.RGBAFormat);
  rampa.minFilter = rampa.magFilter = THREE.NearestFilter;
  rampa.needsUpdate = true;
  const blanco = new THREE.MeshToonMaterial({color: 0xffffff, gradientMap: rampa});
  const linea = new THREE.LineBasicMaterial({color: 0x5a5a5e});
  // Key light used only by the line style (the PBR lights are dimmed while it is on).
  const clave = new THREE.DirectionalLight(0xffffff, 0);
  clave.position.set(-3, 10, 5);
  escena.add(clave);
  const lineal = () => estilo.value === 'linea';
  const luces = () => {
    const l = lineal();
    clave.intensity = l ? 1.7 : 0;
    sol.intensity = l ? 0 : 3.2;
    relleno.intensity = l ? 0 : 1.4;
    hemi.intensity = l ? 0.7 : 2.4;
    renderer.toneMapping = l ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    escena.environmentIntensity = l ? 0 : 1.2;
  };
  const titulo = () => buscar.value.toUpperCase();
  const dato = () => {
    tTit.textContent = titulo();
    tDato.textContent = elegida ? `part ${partes.indexOf(elegida) + 1} of ${partes.length}` : apart > 0.05 ? `apart · ${partes.length} parts` : `assembled · ${partes.length} parts`;
  };

  const pintarMats = () => {
    for (const p of partes) {
      if (p === elegida) p.m.material = luz;
      else if (rayos) p.m.material = fantasma;
      else if (lineal()) p.m.material = blanco;
      else p.m.material = p.mats.length === 1 ? p.mats[0] : p.mats;
      p.borde.visible = lineal() && !rayos;
    }
    luces();
    tarjeta.hidden = !lineal();
    rotulo.hidden = lineal();
    dato();
  };
  const cargar = (clave: string) => {
    if (objeto) escena.remove(objeto);
    elegida = null;
    rotulo.textContent = '';
    ferroSinFusion(true);
    const g = crearPiezaDetalle(clave);
    ferroSinFusion(false);
    if (!g) return;
    // Catalogue pieces are built Z-up (map space); the viewer is Y-up.
    g.rotation.x = -Math.PI / 2;
    objeto = g;
    escena.add(g);
    g.updateMatrixWorld(true);
    const caja = new THREE.Box3().setFromObject(g);
    const centro = caja.getCenter(new THREE.Vector3());
    radio = caja.getSize(new THREE.Vector3()).length() / 2 || 1;
    partes = [];
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const c = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());
      const dir = c.sub(centro);
      if (dir.lengthSq() < 1e-6) dir.set(0, 1, 0);
      // Like Anatomy's assemblies: parts travel outwards, a little more upwards so the stack reads.
      dir.y = dir.y * 1.3 + Math.sign(dir.y || 1) * 0.05;
      const borde = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 28), linea);
      borde.raycast = () => {};
      m.add(borde);
      partes.push({m, borde, base: m.position.clone(), dir: m.parent!.worldToLocal(dir.clone().add(m.parent!.getWorldPosition(new THREE.Vector3()))).sub(m.parent!.worldToLocal(m.parent!.getWorldPosition(new THREE.Vector3()))), mats: Array.isArray(m.material) ? m.material : [m.material]});
    });
    orbita.target.copy(centro);
    encuadrar();
    camara.near = radio / 100;
    camara.far = radio * 50;
    camara.updateProjectionMatrix();
    pintarMats();
    ponerApart(apart);
  };
  // Near-isometric in «Anatomy line» (narrow lens from far away), normal lens otherwise; the exploded view fits.
  const encuadrar = () => {
    camara.fov = lineal() ? 9 : 35;
    const d = (radio * 1.55) / Math.tan(THREE.MathUtils.degToRad(camara.fov / 2));
    camara.position.copy(orbita.target).add(new THREE.Vector3(1, 0.82, 1).normalize().multiplyScalar(d));
    camara.near = d / 50;
    camara.far = d * 4;
    camara.updateProjectionMatrix();
  };
  const ponerApart = (v: number) => {
    apart = v;
    const k = ease(v) * 0.5;
    for (const p of partes) p.m.position.copy(p.base).addScaledVector(p.dir, k);
    dato();
  };
  const ponerEstilo = () => {
    const e = lineal() ? {v: {page: '#fbfbfa', hi: '#26262a', dot: '#e8574a'} as Record<string, string>} : ESTILOS.find((x) => x.id === estilo.value) ?? ESTILOS[0];
    escena.background = new THREE.Color(e.v.page ?? '#f2f2ef');
    // The ghost must read on the background: dark blue on light pages, the style's line colour on dark ones.
    const fondo = new THREE.Color(e.v.page ?? '#f2f2ef');
    const claro = fondo.r * 0.3 + fondo.g * 0.59 + fondo.b * 0.11 > 0.5;
    fantasma.color.set(claro ? '#1f5fbf' : e.v.hi ?? '#9ff3ff');
    fantasma.emissive.set(claro ? '#0a2a66' : '#2a8fa0');
    luz.color.set(e.v.dot ?? '#ff8a2a');
    luz.emissive.set(e.v.dot ?? '#ff6a00');
  };
  const tam = () => {
    const ancho = lienzo.clientWidth || 800;
    const alto = formato.value === '9x16' ? Math.min(lienzo.clientHeight || 700, ancho * 16 / 9) : ancho * 9 / 16;
    const w = formato.value === '9x16' ? alto * 9 / 16 : ancho;
    renderer.setSize(w, alto);
    tarjeta.style.width = `${w}px`;
    tarjeta.style.height = `${alto}px`;
    tarjeta.style.bottom = 'auto';
    camara.aspect = w / alto;
    camara.updateProjectionMatrix();
  };

  // ── Interaction ──
  buscar.addEventListener('change', () => {
    const o = [...lista.options].find((x) => x.value === buscar.value);
    if (o?.dataset.clave) cargar(o.dataset.clave);
  });
  desliz.addEventListener('input', () => ponerApart(+desliz.value));
  let anim: {de: number; a: number; t0: number} | null = null;
  bApart.addEventListener('click', () => {
    anim = {de: apart, a: apart > 0.5 ? 0 : 1, t0: performance.now()};
  });
  bRayos.addEventListener('click', () => {
    rayos = !rayos;
    bRayos.setAttribute('aria-pressed', String(rayos));
    pintarMats();
  });
  estilo.addEventListener('change', () => {
    ponerEstilo();
    pintarMats();
    if (objeto) encuadrar();
  });
  formato.addEventListener('change', tam);
  const ray = new THREE.Raycaster();
  renderer.domElement.addEventListener('click', (ev) => {
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), camara);
    const hit = ray.intersectObjects(partes.map((p) => p.m), false)[0];
    elegida = hit ? partes.find((p) => p.m === hit.object) ?? null : null;
    rotulo.textContent = elegida ? `Part ${partes.indexOf(elegida) + 1} of ${partes.length}` : '';
    dato();
    pintarMats();
  });

  // ── Recording: a fixed ~10 s sequence ──
  let guion: {t0: number; rec: MediaRecorder} | null = null;
  bGrabar.addEventListener('click', () => {
    if (guion || !objeto) return;
    const rec = new MediaRecorder(renderer.domElement.captureStream(30), {mimeType: 'video/webm'});
    const trozos: Blob[] = [];
    rec.ondataavailable = (e) => trozos.push(e.data);
    rec.onstop = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(trozos, {type: 'video/webm'}));
      a.download = `object-${formato.value}.webm`;
      a.click();
      bGrabar.textContent = '● Record video';
      guion = null;
    };
    rec.start();
    bGrabar.textContent = 'Recording…';
    guion = {t0: performance.now(), rec};
  });

  const bucle = (ahora: number) => {
    if (!raiz.isConnected) return;
    requestAnimationFrame(bucle);
    if (anim) {
      const x = Math.min(1, (ahora - anim.t0) / 1400);
      ponerApart(anim.de + (anim.a - anim.de) * x);
      desliz.value = String(apart);
      if (x >= 1) anim = null;
    }
    if (guion) {
      const s = (ahora - guion.t0) / 1000;
      const giro = s * 0.35;
      const d = camara.position.distanceTo(orbita.target);
      camara.position.set(orbita.target.x + Math.sin(giro + Math.PI / 4) * d * 0.78, orbita.target.y + d * 0.55, orbita.target.z + Math.cos(giro + Math.PI / 4) * d * 0.78);
      camara.lookAt(orbita.target);
      ponerApart(s < 1.5 ? 0 : s < 3.5 ? (s - 1.5) / 2 : s < 8 ? 1 : Math.max(0, 1 - (s - 8) / 2));
      const xr = s > 4.5 && s < 7.5;
      if (xr !== rayos) {
        rayos = xr;
        pintarMats();
      }
      if (s > 10.5) guion.rec.stop();
    } else orbita.update();
    renderer.render(escena, camara);
  };
  new ResizeObserver(tam).observe(lienzo);
  ponerEstilo();
  tam();
  const inicial = (piezas.find((p) => p.clave === 'loco-rocket-1829') ?? piezas.find((p) => /locomot/i.test(p.nombre))) ?? piezas[0];
  if (inicial) {
    buscar.value = inicial.nombre_en ?? inicial.nombre;
    cargar(inicial.clave);
  }
  requestAnimationFrame(bucle);
};

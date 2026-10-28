// Esquema: diagrama de flujo animado a pantalla completa, sin mapa (modo «esquema» de las cadenas de valor,
// servidor/cadenas.mjs). Para procesos técnicos: «cómo se hace un chip» (oblea → litografía EUV → grabado → deposición →
// corte → encapsulado → prueba). Cada paso entra a su tiempo (ritmo) con una ilustración vectorial sencilla y precisa,
// y una flecha con partículas lo une al siguiente. 16:9: una fila (≤ 5 pasos) o dos; 9:16: una columna dentro de la caja
// segura del reel (ilustración a la izquierda, texto a la derecha). Lo llama src/overlay.ts en el editor y en el render.
import type {ElemEsquema} from './proyecto';

type C = CanvasRenderingContext2D;
const SANS = '"Inter", "Helvetica Neue", Arial, sans-serif';
const suave = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

const circulo = (c: C, x: number, y: number, r: number) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); };
const caja = (c: C, x: number, y: number, w: number, h: number, r = 0) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

/** Corte transversal de una oblea (sustrato y capas) que usan grabado, deposición e implante. */
const corte = (c: C, r: number, capas: {color: string; alto: number; huecos?: boolean}[]) => {
  const w = r * 1.7, x0 = -w / 2;
  let y = r * 0.62;
  c.fillStyle = '#5b6b82';
  c.fillRect(x0, y - r * 0.32, w, r * 0.32);
  y -= r * 0.32;
  for (const k of capas) {
    c.fillStyle = k.color;
    if (k.huecos) for (let i = 0; i < 5; i++) c.fillRect(x0 + (i * w) / 5 + w * 0.03, y - k.alto, w / 5 - w * 0.08, k.alto);
    else c.fillRect(x0, y - k.alto, w, k.alto);
    y -= k.alto;
  }
  return y;
};

/** Ilustraciones (centro 0,0, radio r). Colores fijos y sobrios: se leen en cualquier estilo. */
const PIEZAS: Record<string, (c: C, r: number, f: number) => void> = {
  oblea: (c, r) => {
    const g = c.createLinearGradient(-r, -r, r, r);
    g.addColorStop(0, '#dfe7f2'); g.addColorStop(0.45, '#8ea3c4'); g.addColorStop(0.55, '#c9b8e8'); g.addColorStop(1, '#6d7f9e');
    circulo(c, 0, 0, r * 0.82); c.fillStyle = g; c.fill();
    c.save(); circulo(c, 0, 0, r * 0.76); c.clip();
    c.strokeStyle = 'rgba(30,40,60,.35)'; c.lineWidth = Math.max(1, r * 0.012);
    for (let i = -6; i <= 6; i++) { const d = (i * r) / 8; c.beginPath(); c.moveTo(d, -r); c.lineTo(d, r); c.moveTo(-r, d); c.lineTo(r, d); c.stroke(); }
    c.restore();
    c.fillStyle = '#0d1424'; circulo(c, 0, r * 0.82, r * 0.06); c.fill(); // muesca
  },
  litografia: (c, r, f) => {
    // Fuente EUV (plasma de estaño, 13,5 nm) → espejos → retícula → obleas: la luz rebota, no atraviesa lentes.
    const haz = (pts: number[][]) => { c.beginPath(); c.moveTo(pts[0][0] * r, pts[0][1] * r); for (const p of pts.slice(1)) c.lineTo(p[0] * r, p[1] * r); c.stroke(); };
    const g = c.createRadialGradient(-r * 0.7, r * 0.45, 0, -r * 0.7, r * 0.45, r * 0.3);
    g.addColorStop(0, '#f5e8ff'); g.addColorStop(0.4, '#b46cff'); g.addColorStop(1, 'rgba(120,60,255,0)');
    c.fillStyle = g; circulo(c, -r * 0.7, r * 0.45, r * 0.3); c.fill();
    c.strokeStyle = `rgba(190,120,255,${0.65 + 0.35 * Math.sin(f * 9)})`; c.lineWidth = r * 0.05;
    haz([[-0.7, 0.45], [-0.35, -0.55], [0.15, -0.2], [0.35, -0.75], [0.6, 0.55]]);
    c.fillStyle = '#c7d2e3';
    for (const [x, y, a] of [[-0.35, -0.55, 0.5], [0.15, -0.2, -0.4], [0.35, -0.75, 0.3]]) {
      c.save(); c.translate(x * r, y * r); c.rotate(a); caja(c, -r * 0.16, -r * 0.035, r * 0.32, r * 0.07, r * 0.02); c.fill(); c.restore();
    }
    c.fillStyle = '#f2c14e'; caja(c, r * 0.18, -r * 0.88, r * 0.36, r * 0.08, 2); c.fill(); // retícula
    c.fillStyle = '#8ea3c4'; caja(c, r * 0.32, r * 0.55, r * 0.56, r * 0.1, 3); c.fill(); // oblea
  },
  grabado: (c, r, f) => {
    const top = corte(c, r, [{color: '#9fb3d1', alto: r * 0.22}, {color: '#e5735a', alto: r * 0.12, huecos: true}]);
    c.strokeStyle = '#b8f0ff'; c.fillStyle = '#b8f0ff'; c.lineWidth = r * 0.03;
    for (let i = 0; i < 5; i++) {
      const x = -r * 0.85 + (i + 0.5) * (r * 1.7 / 5) + r * 0.17, y = top - r * 0.5 + ((f * 1.6 + i * 0.3) % 1) * r * 0.35;
      c.beginPath(); c.moveTo(x, y - r * 0.18); c.lineTo(x, y); c.stroke();
      c.beginPath(); c.moveTo(x - r * 0.05, y - r * 0.05); c.lineTo(x, y + r * 0.03); c.lineTo(x + r * 0.05, y - r * 0.05); c.fill();
    }
  },
  deposicion: (c, r, f) => {
    const top = corte(c, r, [{color: '#9fb3d1', alto: r * 0.18}, {color: '#d4a64a', alto: r * 0.08 + r * 0.06 * ((f * 0.5) % 1)}]);
    c.fillStyle = '#f7d77a';
    for (let i = 0; i < 14; i++) {
      const x = -r * 0.8 + ((i * 37) % 16) / 16 * r * 1.6, y = top - r * 0.9 + (((f * 0.9 + i * 0.13) % 1) * r * 0.85);
      circulo(c, x, y, r * 0.035); c.fill();
    }
  },
  implante: (c, r, f) => {
    corte(c, r, [{color: '#9fb3d1', alto: r * 0.2}]);
    c.fillStyle = '#7ee0a8';
    for (let i = 0; i < 10; i++) { const p = (f * 1.2 + i * 0.1) % 1; circulo(c, -r * 0.7 + i * r * 0.15, -r * 0.8 + p * r * 1.2, r * 0.03); c.fill(); }
  },
  corte: (c, r, f) => {
    PIEZAS.oblea(c, r, f);
    c.strokeStyle = '#0d1424'; c.lineWidth = r * 0.035;
    for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * r * 0.3, -r * 0.8); c.lineTo(i * r * 0.3, r * 0.8); c.stroke(); }
    const s = Math.sin(f * 3) * 0.06;
    c.fillStyle = '#c9b8e8'; c.strokeStyle = '#f2c14e'; c.lineWidth = r * 0.03;
    caja(c, r * (0.45 + s), -r * (0.95 + s), r * 0.3, r * 0.3, 3); c.fill(); c.stroke();
  },
  encapsulado: (c, r) => {
    c.fillStyle = '#2f6b45'; caja(c, -r * 0.8, r * 0.15, r * 1.6, r * 0.22, 4); c.fill(); // sustrato
    c.fillStyle = '#d9b44a';
    for (let i = 0; i < 12; i++) { circulo(c, -r * 0.72 + i * r * 0.13, r * 0.42, r * 0.04); c.fill(); } // bolas BGA
    c.fillStyle = '#b8c6dc'; caja(c, -r * 0.42, -r * 0.08, r * 0.84, r * 0.2, 3); c.fill(); // chip
    c.fillStyle = '#1b1f2a'; caja(c, -r * 0.55, -r * 0.55, r * 1.1, r * 0.42, 6); c.fill(); // tapa
    c.fillStyle = '#e8edf5'; c.font = `700 ${r * 0.16}px ${SANS}`; c.textAlign = 'center'; c.fillText('SoC', 0, -r * 0.28);
  },
  prueba: (c, r, f) => {
    c.fillStyle = '#1b1f2a'; caja(c, -r * 0.5, -r * 0.1, r * 1.0, r * 0.6, 6); c.fill();
    c.strokeStyle = '#9fb3d1'; c.lineWidth = r * 0.025;
    for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-r * 0.75 + i * r * 0.18, -r * 0.8); c.lineTo(-r * 0.35 + i * r * 0.2, -r * 0.1); c.stroke(); }
    const ok = (f % 2) > 0.6;
    c.strokeStyle = ok ? '#4ade80' : '#64748b'; c.lineWidth = r * 0.09; c.lineCap = 'round';
    c.beginPath(); c.moveTo(r * 0.3, -r * 0.55); c.lineTo(r * 0.45, -r * 0.4); c.lineTo(r * 0.75, -r * 0.8); c.stroke();
  },
  mineral: (c, r) => {
    c.fillStyle = '#8b7d6b'; c.beginPath(); c.moveTo(-r * 0.85, r * 0.6); c.lineTo(-r * 0.3, -r * 0.1); c.lineTo(r * 0.2, r * 0.2); c.lineTo(r * 0.85, r * 0.6); c.fill();
    for (const [x, h] of [[-0.2, 0.75], [0.05, 0.95], [0.3, 0.7]]) {
      c.fillStyle = 'rgba(230,240,255,.92)'; c.beginPath();
      c.moveTo((x - 0.09) * r, r * 0.3); c.lineTo((x - 0.09) * r, (0.3 - h + 0.15) * r); c.lineTo(x * r, (0.3 - h) * r); c.lineTo((x + 0.09) * r, (0.3 - h + 0.15) * r); c.lineTo((x + 0.09) * r, r * 0.3); c.fill();
    }
  },
  fabrica: (c, r) => {
    c.fillStyle = '#cfd8e6'; c.fillRect(-r * 0.8, -r * 0.05, r * 1.6, r * 0.6);
    c.fillStyle = '#9fb3d1';
    for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-r * 0.8 + i * r * 0.4, -r * 0.05); c.lineTo(-r * 0.8 + i * r * 0.4 + r * 0.4, -r * 0.3); c.lineTo(-r * 0.4 + i * r * 0.4, -r * 0.05); c.fill(); }
    c.fillStyle = '#7d8aa3'; c.fillRect(r * 0.45, -r * 0.75, r * 0.14, r * 0.7);
    c.fillStyle = '#38bdf8'; for (let i = 0; i < 5; i++) c.fillRect(-r * 0.7 + i * r * 0.3, r * 0.15, r * 0.16, r * 0.14);
  },
  barco: (c, r) => {
    c.fillStyle = '#20324d'; c.beginPath(); c.moveTo(-r * 0.9, 0); c.lineTo(r * 0.9, 0); c.lineTo(r * 0.7, r * 0.3); c.lineTo(-r * 0.8, r * 0.3); c.fill();
    const col = ['#e5735a', '#38bdf8', '#f2c14e', '#4ade80', '#c084fc'];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { c.fillStyle = col[(i + j * 2) % 5]; c.fillRect(-r * 0.7 + i * r * 0.22, -r * 0.16 - j * r * 0.15, r * 0.2, r * 0.14); }
    c.fillStyle = '#e8edf5'; c.fillRect(r * 0.62, -r * 0.42, r * 0.18, r * 0.42);
  },
  avion: (c, r) => {
    c.fillStyle = '#e8edf5';
    caja(c, -r * 0.85, -r * 0.1, r * 1.7, r * 0.2, r * 0.1); c.fill();
    c.beginPath(); c.moveTo(-r * 0.15, 0); c.lineTo(r * 0.25, 0); c.lineTo(-r * 0.25, r * 0.7); c.lineTo(-r * 0.45, r * 0.7); c.fill();
    c.beginPath(); c.moveTo(-r * 0.15, 0); c.lineTo(r * 0.25, 0); c.lineTo(-r * 0.25, -r * 0.7); c.lineTo(-r * 0.45, -r * 0.7); c.fill();
    c.beginPath(); c.moveTo(-r * 0.7, 0); c.lineTo(-r * 0.6, 0); c.lineTo(-r * 0.85, -r * 0.3); c.lineTo(-r * 0.95, -r * 0.3); c.fill();
  },
  montaje: (c, r, f) => {
    c.fillStyle = '#1b1f2a'; caja(c, -r * 0.25, -r * 0.6, r * 0.5, r * 1.0, r * 0.08); c.fill();
    c.fillStyle = '#38bdf8'; caja(c, -r * 0.2, -r * 0.54, r * 0.4, r * 0.88, r * 0.05); c.fill();
    c.strokeStyle = '#f2c14e'; c.lineWidth = r * 0.08; c.lineCap = 'round';
    const a = Math.sin(f * 2) * 0.2;
    c.beginPath(); c.moveTo(r * 0.85, r * 0.6); c.lineTo(r * 0.7, -r * 0.1); c.lineTo(r * (0.3 + a * 0.3), -r * 0.3); c.stroke();
  },
  tienda: (c, r) => {
    c.fillStyle = '#e8edf5'; caja(c, -r * 0.5, -r * 0.3, r * 1.0, r * 0.85, 6); c.fill();
    c.strokeStyle = '#e8edf5'; c.lineWidth = r * 0.07; c.beginPath(); c.arc(0, -r * 0.3, r * 0.25, Math.PI, 0); c.stroke();
  },
  cafeto: (c, r) => {
    c.strokeStyle = '#6b4f2a'; c.lineWidth = r * 0.06; c.beginPath(); c.moveTo(-r * 0.8, r * 0.5); c.quadraticCurveTo(0, -r * 0.1, r * 0.8, -r * 0.5); c.stroke();
    c.fillStyle = '#3f8f4f';
    for (const [x, y, a] of [[-0.45, 0.05, -0.8], [0.0, -0.35, 2.3], [0.45, -0.15, -0.6], [-0.1, 0.4, 2.6]]) {
      c.save(); c.translate(x * r, y * r); c.rotate(a); c.beginPath(); c.ellipse(0, 0, r * 0.28, r * 0.11, 0, 0, Math.PI * 2); c.fill(); c.restore();
    }
    c.fillStyle = '#c0392b';
    for (const [x, y] of [[-0.2, 0.15], [-0.08, 0.2], [0.18, -0.05], [0.28, -0.1], [0.24, 0.02]]) { circulo(c, x * r, y * r, r * 0.08); c.fill(); }
  },
  tostado: (c, r, f) => {
    c.fillStyle = '#4b5563'; caja(c, -r * 0.7, -r * 0.35, r * 1.2, r * 0.7, r * 0.3); c.fill();
    c.fillStyle = '#1f2937'; circulo(c, -r * 0.1, 0, r * 0.25); c.fill();
    c.fillStyle = '#6b3e1f';
    for (let i = 0; i < 6; i++) { const a = f * 3 + i; c.beginPath(); c.ellipse(-r * 0.1 + Math.cos(a) * r * 0.13, Math.sin(a) * r * 0.13, r * 0.06, r * 0.04, a, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#9ca3af'; c.fillRect(r * 0.5, -r * 0.8, r * 0.12, r * 0.5);
  },
  taza: (c, r, f) => {
    c.fillStyle = '#e8edf5'; c.beginPath(); c.moveTo(-r * 0.5, -r * 0.1); c.lineTo(r * 0.4, -r * 0.1); c.lineTo(r * 0.3, r * 0.5); c.lineTo(-r * 0.4, r * 0.5); c.fill();
    c.strokeStyle = '#e8edf5'; c.lineWidth = r * 0.07; c.beginPath(); c.arc(r * 0.45, r * 0.15, r * 0.16, -1.2, 1.2); c.stroke();
    c.fillStyle = '#5b3a1e'; c.fillRect(-r * 0.46, -r * 0.1, r * 0.82, r * 0.08);
    c.strokeStyle = 'rgba(232,237,245,.6)'; c.lineWidth = r * 0.04;
    for (let i = 0; i < 3; i++) { const x = -r * 0.25 + i * r * 0.22, d = Math.sin(f * 2 + i) * r * 0.06; c.beginPath(); c.moveTo(x, -r * 0.2); c.bezierCurveTo(x + d, -r * 0.4, x - d, -r * 0.55, x, -r * 0.75); c.stroke(); }
  },
};
export const PIEZAS_ESQUEMA = Object.keys(PIEZAS);

/** Partes una frase en líneas que caben en `ancho` (como mucho `max` líneas). */
const lineas = (c: C, texto: string, ancho: number, max: number) => {
  const r: string[] = [];
  let l = '';
  for (const w of texto.split(/\s+/)) {
    const prueba = l ? `${l} ${w}` : w;
    if (c.measureText(prueba).width > ancho && l) { r.push(l); l = w; } else l = prueba;
  }
  if (l) r.push(l);
  return r.slice(0, max);
};

/** Pinta el esquema en el cuadro (w×h) en el segundo t. `op` es su opacidad (fundido de entrada y salida). */
export const pintarEsquema = (c: C, w: number, h: number, e: ElemEsquema, t: number, op: number, ini: number) => {
  const vertical = h > w;
  const u = Math.min(w, h) / 1080;
  const s = t - ini;
  c.save();
  c.globalAlpha = op;
  // Fondo: azul noche con rejilla técnica tenue (tapa el mapa: es un plano sin mapa).
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#0b1324'); g.addColorStop(1, '#111d36');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(148,180,230,.07)'; c.lineWidth = 1;
  const paso = 48 * u;
  for (let x = (s * 6 * u) % paso; x < w; x += paso) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
  for (let y = 0; y < h; y += paso) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }

  // Zona útil: en 9:16 la caja segura del reel (arriba 220, abajo 380, derecha 140 de 1080×1920).
  const k = w / 1080;
  const zona = vertical ? {x0: 60 * k, x1: w - 150 * k, y0: 300 * k, y1: h - 390 * k} : {x0: w * 0.05, x1: w * 0.95, y0: h * 0.08, y1: h * 0.9};
  c.textAlign = 'center';
  c.fillStyle = '#e8edf5';
  const tt = (vertical ? 50 : 44) * u;
  c.font = `800 ${tt}px ${SANS}`;
  const tl = lineas(c, e.titulo, zona.x1 - zona.x0, 2);
  tl.forEach((l, i) => c.fillText(l, (zona.x0 + zona.x1) / 2, zona.y0 + tt + i * tt * 1.15));
  c.fillStyle = e.color; c.fillRect((zona.x0 + zona.x1) / 2 - 40 * u, zona.y0 + tt * (tl.length + 0.3) * 1.1, 80 * u, 4 * u);
  const yCont = zona.y0 + tt * (tl.length + 1.2) * 1.1;
  const n = e.pasos.length;
  if (!n) { c.restore(); return; }

  // Posiciones de cada paso.
  type Caja = {x: number; y: number; r: number};
  const pos: Caja[] = [];
  if (vertical) {
    const alto = (zona.y1 - yCont) / n;
    const r = Math.min(alto * 0.4, 80 * u);
    for (let i = 0; i < n; i++) pos.push({x: zona.x0 + r + 10 * u, y: yCont + alto * (i + 0.5), r});
  } else {
    const filas = n <= 5 ? 1 : 2;
    const porFila = Math.ceil(n / filas);
    const alto = (zona.y1 - yCont) / filas;
    const ancho = (zona.x1 - zona.x0) / porFila;
    const r = Math.min(ancho * 0.3, alto * 0.24, 92 * u);
    for (let i = 0; i < n; i++) {
      // Serpiente: la segunda fila va de derecha a izquierda, así la flecha baja recta por el lado de un paso a otro.
      const f = Math.floor(i / porFila), j0 = i % porFila;
      const enFila = f === filas - 1 ? n - porFila * f : porFila;
      const j = f % 2 ? porFila - 1 - j0 : j0;
      const x0 = zona.x0 + ((zona.x1 - zona.x0) - porFila * ancho) / 2 + (f % 2 ? 0 : (porFila - enFila) * 0);
      pos.push({x: x0 + ancho * (j + 0.5), y: yCont + alto * f + r * 1.25, r});
    }
  }
  const entra = (i: number) => 0.6 + i * e.ritmo;
  const actual = Math.min(n - 1, Math.max(0, Math.floor((s - 0.6) / e.ritmo)));

  // Flechas con partículas entre pasos.
  for (let i = 0; i < n - 1; i++) {
    const a = pos[i], b = pos[i + 1];
    const p = suave((s - entra(i) - 0.4) / Math.max(0.3, e.ritmo - 0.5));
    if (p <= 0) continue;
    let pts: number[][];
    if (vertical) pts = [[a.x, a.y + a.r * 1.08], [b.x, b.y - b.r * 1.08]];
    
    else if (Math.abs(a.x - b.x) < 1) { const xl = a.x + a.r * 1.75; pts = [[a.x + a.r * 1.12, a.y], [xl, a.y], [xl, b.y], [b.x + b.r * 1.12, b.y]]; }
    else pts = [[a.x + Math.sign(b.x - a.x) * a.r * 1.12, a.y], [b.x - Math.sign(b.x - a.x) * b.r * 1.12, b.y]];
    const largos = pts.slice(1).map((q, j) => Math.hypot(q[0] - pts[j][0], q[1] - pts[j][1]));
    const total = largos.reduce((x, y) => x + y, 0);
    const punto = (d: number) => {
      let j = 0;
      while (j < largos.length - 1 && d > largos[j]) { d -= largos[j]; j++; }
      const f = Math.min(1, d / largos[j]);
      return [pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f, Math.atan2(pts[j + 1][1] - pts[j][1], pts[j + 1][0] - pts[j][0])];
    };
    c.strokeStyle = 'rgba(148,180,230,.45)'; c.lineWidth = 3 * u; c.setLineDash([8 * u, 7 * u]);
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    let d = 0;
    for (let j = 0; j < largos.length; j++) {
      if (d + largos[j] <= total * p) c.lineTo(pts[j + 1][0], pts[j + 1][1]);
      else { const q = punto(total * p); c.lineTo(q[0], q[1]); break; }
      d += largos[j];
    }
    c.stroke(); c.setLineDash([]);
    const fin = punto(total * p);
    c.fillStyle = e.color;
    c.save(); c.translate(fin[0], fin[1]); c.rotate(fin[2]);
    c.beginPath(); c.moveTo(4 * u, 0); c.lineTo(-10 * u, -8 * u); c.lineTo(-10 * u, 8 * u); c.fill(); c.restore();
    if (p >= 1) for (let q = 0; q < 3; q++) {
      const pp = punto(((s * 0.55 + q / 3) % 1) * total);
      c.fillStyle = e.color; circulo(c, pp[0], pp[1], 5 * u); c.fill();
    }
  }

  // Pasos: disco con la ilustración, número, nombre y detalle.
  for (let i = 0; i < n; i++) {
    const ent = suave((s - entra(i)) / 0.5);
    if (ent <= 0) continue;
    const {x, y, r} = pos[i];
    const paso = e.pasos[i];
    c.save();
    c.globalAlpha = op * ent;
    c.translate(x, y);
    c.scale(0.8 + 0.2 * ent, 0.8 + 0.2 * ent);
    if (i === actual) { c.shadowColor = e.color; c.shadowBlur = 28 * u; }
    const fondo = c.createRadialGradient(0, -r * 0.3, r * 0.1, 0, 0, r);
    fondo.addColorStop(0, '#22345a'); fondo.addColorStop(1, '#15213b');
    circulo(c, 0, 0, r); c.fillStyle = fondo; c.fill();
    c.shadowBlur = 0;
    c.lineWidth = 3 * u; c.strokeStyle = i === actual ? e.color : 'rgba(148,180,230,.5)'; c.stroke();
    c.save(); circulo(c, 0, 0, r * 0.96); c.clip();
    (PIEZAS[paso.pieza] ?? PIEZAS.fabrica)(c, r * 0.72, s);
    c.restore();
    // Número del paso.
    c.fillStyle = e.color; circulo(c, -r * 0.74, -r * 0.74, r * 0.22); c.fill();
    c.fillStyle = '#0b1324'; c.font = `800 ${r * 0.24}px ${SANS}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(i + 1), -r * 0.74, -r * 0.73);
    c.restore();
    c.save();
    c.globalAlpha = op * ent;
    c.textBaseline = 'alphabetic';
    const tam = (vertical ? 34 : 26) * u, tamD = (vertical ? 25 : 19) * u;
    if (vertical) {
      c.textAlign = 'left';
      const tx = x + r + 26 * u, ancho = zona.x1 - tx;
      c.font = `700 ${tam}px ${SANS}`; c.fillStyle = '#e8edf5';
      const l1 = lineas(c, paso.texto, ancho, 2);
      const total = l1.length * tam * 1.15 + (paso.detalle ? 2 * tamD * 1.2 : 0);
      let yy = y - total / 2 + tam * 0.85;
      for (const l of l1) { c.fillText(l, tx, yy); yy += tam * 1.15; }
      if (paso.detalle) { c.font = `400 ${tamD}px ${SANS}`; c.fillStyle = '#a9b8d4'; for (const l of lineas(c, paso.detalle, ancho, 2)) { c.fillText(l, tx, yy); yy += tamD * 1.2; } }
    } else {
      c.textAlign = 'center';
      const ancho = Math.min(r * 3.1, (zona.x1 - zona.x0) / Math.ceil(n / (n <= 5 ? 1 : 2)) * 0.92);
      c.font = `700 ${tam}px ${SANS}`; c.fillStyle = '#e8edf5';
      let yy = y + r + tam * 1.35;
      for (const l of lineas(c, paso.texto, ancho, 2)) { c.fillText(l, x, yy); yy += tam * 1.15; }
      if (paso.detalle) { c.font = `400 ${tamD}px ${SANS}`; c.fillStyle = '#a9b8d4'; for (const l of lineas(c, paso.detalle, ancho, 3)) { c.fillText(l, x, yy); yy += tamD * 1.2; } }
    }
    c.restore();
  }
  c.restore();
};

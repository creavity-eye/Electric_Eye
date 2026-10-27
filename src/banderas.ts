// Banderitas de las fichas: dibujadas a mano, sin imágenes ni emojis (Windows no dibuja los emojis de bandera). En
// CaspianReport son mini-hexágonos de vértice arriba, la misma forma que la ficha, sin aro ni disco (f_0077, f_0087,
// f_0156, f_0208). Solo diseños simples y seguros; un país que no está aquí no lleva bandera en vez de una inventada.

type Dibujo = (c: CanvasRenderingContext2D, x: number, y: number, s: number) => void;

const franjasH = (...colores: string[]): Dibujo => (c, x, y, s) => {
  colores.forEach((col, i) => {
    c.fillStyle = col;
    c.fillRect(x, y + (s * i) / colores.length, s, s / colores.length + 0.5);
  });
};
const franjasV = (...colores: string[]): Dibujo => (c, x, y, s) => {
  colores.forEach((col, i) => {
    c.fillStyle = col;
    c.fillRect(x + (s * i) / colores.length, y, s / colores.length + 0.5, s);
  });
};
const estrella = (c: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) => {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / 5;
    const rr = i % 2 ? r * 0.42 : r;
    c[i ? 'lineTo' : 'moveTo'](cx + rr * Math.cos(a), cy + rr * Math.sin(a));
  }
  c.closePath();
  c.fillStyle = color;
  c.fill();
};
const disco = (c: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) => {
  c.beginPath();
  c.arc(cx, cy, r, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
};
const con = (base: Dibujo, extra: Dibujo): Dibujo => (c, x, y, s) => {
  base(c, x, y, s);
  extra(c, x, y, s);
};
const liso = (color: string): Dibujo => franjasH(color);

const BANDERAS: Record<string, Dibujo> = {
  // Oriente Medio
  IRN: franjasH('#239F40', '#FFFFFF', '#DA0000'),
  IRQ: con(franjasH('#CE1126', '#FFFFFF', '#000000'), (c, x, y, s) => {
    c.fillStyle = '#007A3D';
    c.fillRect(x + s * 0.3, y + s * 0.44, s * 0.4, s * 0.12);
  }),
  SAU: con(liso('#006C35'), (c, x, y, s) => {
    c.fillStyle = '#FFFFFF';
    c.fillRect(x + s * 0.25, y + s * 0.62, s * 0.5, s * 0.05);
  }),
  KWT: con(franjasH('#007A3D', '#FFFFFF', '#CE1126'), (c, x, y, s) => {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + s * 0.28, y + s / 3);
    c.lineTo(x + s * 0.28, y + (2 * s) / 3);
    c.lineTo(x, y + s);
    c.closePath();
    c.fillStyle = '#000000';
    c.fill();
  }),
  ARE: con(franjasH('#00732F', '#FFFFFF', '#000000'), (c, x, y, s) => {
    c.fillStyle = '#FF0000';
    c.fillRect(x, y, s * 0.27, s);
  }),
  YEM: franjasH('#CE1126', '#FFFFFF', '#000000'),
  EGY: con(franjasH('#CE1126', '#FFFFFF', '#000000'), (c, x, y, s) => disco(c, x + s / 2, y + s / 2, s * 0.08, '#C09300')),
  ISR: con(liso('#FFFFFF'), (c, x, y, s) => {
    c.fillStyle = '#0038B8';
    c.fillRect(x, y + s * 0.14, s, s * 0.12);
    c.fillRect(x, y + s * 0.74, s, s * 0.12);
    c.strokeStyle = '#0038B8';
    c.lineWidth = s * 0.05;
    const r = s * 0.17;
    for (const g of [-Math.PI / 2, Math.PI / 2]) {
      c.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = g + (i * 2 * Math.PI) / 3;
        c[i ? 'lineTo' : 'moveTo'](x + s / 2 + r * Math.cos(a), y + s / 2 + r * Math.sin(a));
      }
      c.closePath();
      c.stroke();
    }
  }),
  JOR: con(franjasH('#000000', '#FFFFFF', '#007A3D'), (c, x, y, s) => {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + s * 0.5, y + s / 2);
    c.lineTo(x, y + s);
    c.closePath();
    c.fillStyle = '#CE1126';
    c.fill();
  }),
  LBN: con(franjasH('#ED1C24', '#FFFFFF', '#FFFFFF', '#ED1C24'), (c, x, y, s) => estrella(c, x + s / 2, y + s / 2, s * 0.16, '#00A651')),
  TUR: con(liso('#E30A17'), (c, x, y, s) => {
    disco(c, x + s * 0.42, y + s / 2, s * 0.22, '#FFFFFF');
    disco(c, x + s * 0.47, y + s / 2, s * 0.18, '#E30A17');
    estrella(c, x + s * 0.68, y + s / 2, s * 0.1, '#FFFFFF');
  }),
  QAT: con(liso('#8A1538'), (c, x, y, s) => {
    c.fillStyle = '#FFFFFF';
    c.fillRect(x, y, s * 0.33, s);
  }),
  OMN: con(franjasH('#FFFFFF', '#DB161B', '#008000'), (c, x, y, s) => {
    c.fillStyle = '#DB161B';
    c.fillRect(x, y, s * 0.3, s);
  }),
  PAK: con(liso('#01411C'), (c, x, y, s) => {
    c.fillStyle = '#FFFFFF';
    c.fillRect(x, y, s * 0.25, s);
    disco(c, x + s * 0.62, y + s / 2, s * 0.2, '#FFFFFF');
    disco(c, x + s * 0.68, y + s * 0.45, s * 0.18, '#01411C');
  }),
  // Europa
  RUS: franjasH('#FFFFFF', '#0039A6', '#D52B1E'),
  UKR: franjasH('#0057B7', '#FFD700'),
  POL: franjasH('#FFFFFF', '#DC143C'),
  DEU: franjasH('#000000', '#DD0000', '#FFCE00'),
  FRA: franjasV('#002395', '#FFFFFF', '#ED2939'),
  ITA: franjasV('#009246', '#FFFFFF', '#CE2B37'),
  ESP: franjasH('#AA151B', '#F1BF00', '#F1BF00', '#AA151B'),
  NLD: franjasH('#AE1C28', '#FFFFFF', '#21468B'),
  BEL: franjasV('#000000', '#FDDA24', '#EF3340'),
  AUT: franjasH('#ED2939', '#FFFFFF', '#ED2939'),
  HUN: franjasH('#CE2939', '#FFFFFF', '#477050'),
  ROU: franjasV('#002B7F', '#FCD116', '#CE1126'),
  BGR: franjasH('#FFFFFF', '#00966E', '#D62612'),
  LTU: franjasH('#FDB913', '#006A44', '#C1272D'),
  LVA: franjasH('#9E3039', '#9E3039', '#FFFFFF', '#9E3039', '#9E3039'),
  EST: franjasH('#0072CE', '#000000', '#FFFFFF'),
  BLR: franjasH('#C8313E', '#C8313E', '#4AA657'),
  ARM: franjasH('#D90012', '#0033A0', '#F2A800'),
  AZE: franjasH('#00B5E2', '#EF3340', '#509E2F'),
  GEO: con(liso('#FFFFFF'), (c, x, y, s) => {
    c.fillStyle = '#FF0000';
    c.fillRect(x + s * 0.42, y, s * 0.16, s);
    c.fillRect(x, y + s * 0.42, s, s * 0.16);
  }),
  SWE: con(liso('#006AA7'), (c, x, y, s) => {
    c.fillStyle = '#FECC00';
    c.fillRect(x + s * 0.3, y, s * 0.15, s);
    c.fillRect(x, y + s * 0.42, s, s * 0.16);
  }),
  FIN: con(liso('#FFFFFF'), (c, x, y, s) => {
    c.fillStyle = '#002F6C';
    c.fillRect(x + s * 0.3, y, s * 0.17, s);
    c.fillRect(x, y + s * 0.41, s, s * 0.18);
  }),
  GBR: con(liso('#012169'), (c, x, y, s) => {
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = s * 0.16;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + s, y + s);
    c.moveTo(x + s, y);
    c.lineTo(x, y + s);
    c.stroke();
    c.strokeStyle = '#C8102E';
    c.lineWidth = s * 0.06;
    c.stroke();
    c.fillStyle = '#FFFFFF';
    c.fillRect(x + s * 0.38, y, s * 0.24, s);
    c.fillRect(x, y + s * 0.38, s, s * 0.24);
    c.fillStyle = '#C8102E';
    c.fillRect(x + s * 0.43, y, s * 0.14, s);
    c.fillRect(x, y + s * 0.43, s, s * 0.14);
  }),
  // América
  USA: con(franjasH('#B22234', '#FFFFFF', '#B22234', '#FFFFFF', '#B22234', '#FFFFFF', '#B22234'), (c, x, y, s) => {
    c.fillStyle = '#3C3B6E';
    c.fillRect(x, y, s * 0.48, s * 0.54);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) disco(c, x + s * (0.09 + i * 0.15), y + s * (0.1 + j * 0.16), s * 0.025, '#FFFFFF');
  }),
  CAN: con(franjasV('#FF0000', '#FFFFFF', '#FFFFFF', '#FF0000'), (c, x, y, s) => estrella(c, x + s / 2, y + s / 2, s * 0.17, '#FF0000')),
  MEX: con(franjasV('#006847', '#FFFFFF', '#CE1126'), (c, x, y, s) => disco(c, x + s / 2, y + s / 2, s * 0.09, '#8C6A3D')),
  VEN: con(franjasH('#FFCC00', '#00247D', '#CF142B'), (c, x, y, s) => {
    for (let i = 0; i < 8; i++) {
      const a = Math.PI + (Math.PI * (i + 0.5)) / 8;
      disco(c, x + s / 2 + s * 0.22 * Math.cos(a), y + s * 0.62 + s * 0.22 * Math.sin(a), s * 0.025, '#FFFFFF');
    }
  }),
  COL: franjasH('#FCD116', '#FCD116', '#003893', '#CE1126'),
  CUB: con(franjasH('#002A8F', '#FFFFFF', '#002A8F', '#FFFFFF', '#002A8F'), (c, x, y, s) => {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + s * 0.45, y + s / 2);
    c.lineTo(x, y + s);
    c.closePath();
    c.fillStyle = '#CF142B';
    c.fill();
    estrella(c, x + s * 0.15, y + s / 2, s * 0.09, '#FFFFFF');
  }),
  BRA: con(liso('#009C3B'), (c, x, y, s) => {
    c.beginPath();
    c.moveTo(x + s / 2, y + s * 0.12);
    c.lineTo(x + s * 0.92, y + s / 2);
    c.lineTo(x + s / 2, y + s * 0.88);
    c.lineTo(x + s * 0.08, y + s / 2);
    c.closePath();
    c.fillStyle = '#FFDF00';
    c.fill();
    disco(c, x + s / 2, y + s / 2, s * 0.2, '#002776');
  }),
  ARG: con(franjasH('#74ACDF', '#FFFFFF', '#74ACDF'), (c, x, y, s) => disco(c, x + s / 2, y + s / 2, s * 0.08, '#F6B40E')),
  CHL: con(franjasH('#FFFFFF', '#D52B1E'), (c, x, y, s) => {
    c.fillStyle = '#0039A6';
    c.fillRect(x, y, s * 0.4, s / 2);
    estrella(c, x + s * 0.2, y + s / 4, s * 0.09, '#FFFFFF');
  }),
  PER: franjasV('#D91023', '#FFFFFF', '#D91023'),
  // Asia
  CHN: con(liso('#EE1C25'), (c, x, y, s) => {
    estrella(c, x + s * 0.27, y + s * 0.3, s * 0.15, '#FFFF00');
    for (const [dx, dy] of [[0.5, 0.15], [0.58, 0.27], [0.58, 0.42], [0.5, 0.53]]) estrella(c, x + s * dx, y + s * dy, s * 0.05, '#FFFF00');
  }),
  TWN: con(liso('#FE0000'), (c, x, y, s) => {
    c.fillStyle = '#000095';
    c.fillRect(x, y, s * 0.5, s * 0.5);
    disco(c, x + s * 0.25, y + s * 0.25, s * 0.12, '#FFFFFF');
  }),
  JPN: con(liso('#FFFFFF'), (c, x, y, s) => disco(c, x + s / 2, y + s / 2, s * 0.24, '#BC002D')),
  KOR: con(liso('#FFFFFF'), (c, x, y, s) => {
    c.beginPath();
    c.arc(x + s / 2, y + s / 2, s * 0.22, Math.PI, 0);
    c.fillStyle = '#CD2E3A';
    c.fill();
    c.beginPath();
    c.arc(x + s / 2, y + s / 2, s * 0.22, 0, Math.PI);
    c.fillStyle = '#0047A0';
    c.fill();
  }),
  PRK: con(franjasH('#024FA2', '#FFFFFF', '#ED1C27', '#ED1C27', '#ED1C27', '#FFFFFF', '#024FA2'), (c, x, y, s) => {
    disco(c, x + s * 0.35, y + s / 2, s * 0.15, '#FFFFFF');
    estrella(c, x + s * 0.35, y + s / 2, s * 0.13, '#ED1C27');
  }),
  VNM: con(liso('#DA251D'), (c, x, y, s) => estrella(c, x + s / 2, y + s / 2, s * 0.26, '#FFFF00')),
  IND: con(franjasH('#FF9933', '#FFFFFF', '#138808'), (c, x, y, s) => {
    c.strokeStyle = '#000080';
    c.lineWidth = s * 0.03;
    c.beginPath();
    c.arc(x + s / 2, y + s / 2, s * 0.12, 0, Math.PI * 2);
    c.stroke();
  }),
  IDN: franjasH('#FF0000', '#FFFFFF'),
  THA: franjasH('#A51931', '#F4F5F8', '#2D2A4A', '#2D2A4A', '#F4F5F8', '#A51931'),
  PHL: con(franjasH('#0038A8', '#CE1126'), (c, x, y, s) => {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + s * 0.45, y + s / 2);
    c.lineTo(x, y + s);
    c.closePath();
    c.fillStyle = '#FFFFFF';
    c.fill();
    disco(c, x + s * 0.15, y + s / 2, s * 0.07, '#FCD116');
  }),
  MMR: con(franjasH('#FECB00', '#34B233', '#EA2839'), (c, x, y, s) => estrella(c, x + s / 2, y + s * 0.55, s * 0.3, '#FFFFFF')),
  // África
  NGA: franjasV('#008751', '#FFFFFF', '#008751'),
  ZAF: franjasH('#E03C31', '#FFFFFF', '#007749', '#FFFFFF', '#001489'),
  ETH: franjasH('#078930', '#FCDD09', '#DA121A'),
  SDN: con(franjasH('#D21034', '#FFFFFF', '#000000'), (c, x, y, s) => {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + s * 0.4, y + s / 2);
    c.lineTo(x, y + s);
    c.closePath();
    c.fillStyle = '#007229';
    c.fill();
  }),
  MAR: con(liso('#C1272D'), (c, x, y, s) => estrella(c, x + s / 2, y + s / 2, s * 0.2, '#006233')),
  DZA: con(franjasV('#006233', '#FFFFFF'), (c, x, y, s) => {
    disco(c, x + s / 2, y + s / 2, s * 0.2, '#D21034');
    disco(c, x + s * 0.55, y + s / 2, s * 0.17, '#FFFFFF');
  }),
  LBY: franjasH('#E70013', '#000000', '#000000', '#239E46'),
  // Unión Soviética (1922–1991): roja con la estrella amarilla arriba, junto al asta (la hoz y el martillo no se leen a
  // este tamaño).
  SUN: con(liso('#CC0000'), (c, x, y, s) => estrella(c, x + s * 0.3, y + s * 0.3, s * 0.16, '#FFD700')),
};

/** Bandera del país en un año: Rusia antes de 1992 era la Unión Soviética (Stalin en Yalta, 1945, no lleva la tricolor). */
export const banderaDeEpoca = (iso: string | undefined, anio: number | null) =>
  iso?.toUpperCase() === 'RUS' && anio != null && anio >= 1922 && anio <= 1991 ? 'SUN' : iso;

/** ¿Hay banderita para este país (ISO-3)? */
export const hayBandera = (iso?: string) => Boolean(iso && BANDERAS[iso.toUpperCase()]);

/**
 * Banderita en mini-hexágono de vértice arriba centrada en (cx, cy), de radio r (vértice a centro): la bandera
 * llena el hexágono entero (ancho √3·r, alto 2·r), plana y mate, sin aro, sin brillo y sin sombra.
 */
export const dibujarBandera = (c: CanvasRenderingContext2D, iso: string, cx: number, cy: number, r: number) => {
  const dib = BANDERAS[iso.toUpperCase()];
  if (!dib) return;
  const w = Math.sqrt(3) * r;
  c.save();
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    c[i ? 'lineTo' : 'moveTo'](cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  c.closePath();
  c.clip();
  // Los dibujos son cuadrados (s × s): se estiran a la caja del hexágono.
  c.translate(cx - w / 2, cy - r);
  c.scale(w / 100, (2 * r) / 100);
  dib(c, 0, 0, 100);
  c.restore();
};

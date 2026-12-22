// Tejados por región, compartido por las teselas de cobertura (servidor/cobertura-teselas.mjs) y los edificios del mapa
// (src/ciudad2d.ts). Puro: sin dependencias de Node.
// ── Tejados por región (crítico 11-11: pueblos y ciudades como manchas de un color) ─────────────────────────────────
// Un pueblo visto de z12–16 es un mosaico de cubiertas de 8–15 m de materiales distintos, con saturación baja (la foto de
// 10 m de Sentinel-2 y las paletas cartográficas lo dejaban de un solo tono). Materiales con albedo y color medidos en
// ortofotos (PNOA de Sevilla, Kartverket de Oslo, IGAC de Necoclí, Google/Maxar de Marrakech; reflectancias típicas de
// cubiertas: teja cerámica ≈ 0,25–0,35, zinc nuevo/galvanizado ≈ 0,35–0,6, fibrocemento ≈ 0,4–0,5, azotea encalada ≈ 0,5–0,7,
// tapial/adobe ≈ 0,3–0,4, pizarra ≈ 0,1–0,15, tela asfáltica ≈ 0,1–0,2). Colores ya apagados (sRGB):
export const MATERIALES_TEJADO = {
  teja: [164, 120, 100], tejaVieja: [140, 114, 102], zinc: [176, 180, 182], zincOxido: [140, 116, 98], fibrocemento: [196, 196, 188],
  terraza: [214, 206, 190], encalada: [226, 224, 216], adobe: [178, 146, 112], pizarra: [74, 78, 84], asfalto: [96, 92, 90],
  chapaAzul: [104, 126, 148], chapaRoja: [146, 90, 82], tejaGris: [104, 108, 112], verde: [112, 128, 108],
  // Trópico americano MEDIDO (13-11, execution/medir_pueblo.py): mediana de cada tejado de OSM en la ortofoto (Esri z17)
  // de Necoclí (1428 tejados) y Turbo (2253), agrupada en k-medias, ×1,08 (la ganancia medida de la ortofoto a la foto EOX
  // del casco, 1,08–1,10 en Necoclí y Turbo, en gris: sin cambiar el matiz, que es lo que da el gris del zinc; así el casco
  // no se oscurece al entrar la cobertura a z13 sobre la foto). Zinc gastado y oxidado domina (L 0,35–0,5);
  // blanco y teja son minoría (≈ 5 % cada uno), azul ≈ 1–2 %.
  zincOscuro: [106, 103, 87], zincGastado: [131, 126, 108], fibroGastado: [160, 152, 133], zincClaro: [191, 184, 167],
  zincNegro: [80, 80, 63], blancoTropico: [245, 243, 233], tejaUraba: [186, 144, 122], chapaAzulTropico: [108, 140, 160],
  // Andes tropicales MEDIDOS (Villa de Leyva, 220 tejados, mismo método): teja de barro de pardo a naranja, alguna encalada.
  tejaAndina: [149, 116, 94], tejaAndinaOscura: [130, 98, 76], tejaAndinaClara: [174, 133, 104], tejaAndinaViva: [202, 155, 123],
  tejaAndinaVieja: [97, 79, 59], tejaMusgo: [59, 47, 35], encaladaAndina: [227, 196, 166],
  // Sahel MEDIDO (Tombuctú, 1234 tejados): azoteas de barro (banco) de beige claro a pardo; casi nada de chapa.
  barroClaro: [207, 194, 159], barro: [187, 177, 142], barroMuyClaro: [223, 211, 176], barroMedio: [165, 156, 122],
  barroPardo: [144, 135, 102], barroOscuro: [123, 115, 82], barroViejo: [99, 93, 60],
  // Sahara central MEDIDO (22-12, encargo sahara-ocre; juez absoluto: el casco de Tamanrasset salía en tejados gris claro y
  // blancos de la mezcla «mena» donde Esri y Bing dan adobe ocre rosado): Tamanrasset, In Salah, Djanet y Sebha (4627 edificios
  // de OSM, 3220 tejados medidos al sol con `medir_pueblo.py referencia --iluminado`, mezclados con `medir_pueblo.py paleta`:
  // scripts/pueblo/paleta-sahara-central.json). Adobe y tapial de ocre rosado a pardo, alguna azotea encalada.
  adobeOcre: [208, 176, 138], adobePardo: [166, 151, 116], adobeOscuro: [111, 108, 82], adobeClaro: [221, 199, 164],
  encaladaSahara: [236, 219, 188], tapialClaro: [206, 193, 158],
};
/**
 * Mezcla de materiales de cubierta según la región (lon, lat): pesos que suman 1. Regiones amplias por clima y tradición
 * constructiva; cada una conserva minoría de otros materiales (ninguna ciudad real es de un solo material).
 */
/** Sahara central (sur de Argelia y Fezzan), con paleta y suelo medidos (22-12). */
export const esSaharaCentral = (lon, lat) => lat >= 22 && lat < 30 && lon > -5 && lon < 20;
export const tejadosRegion = (lon, lat) => {
  const a = Math.abs(lat);
  const R = {};
  const pon = (o, k = 1) => { for (const [m, w] of Object.entries(o)) R[m] = (R[m] ?? 0) + w * k; };
  const europa = lon > -12 && lon < 45 && lat > 34, mena = lat > 12 && lat < 38 && lon > -18 && lon < 62 && !(europa && lat > 37);
  // Andes tropicales (cajas gruesas de la cordillera: Colombia, Ecuador, sierra del Perú y Bolivia; fuera la costa y los llanos).
  const andes = (lon > -77.8 && lon < -72.8 && lat > 1 && lat < 7.3) || (lon > -79.3 && lon < -77.8 && lat > -4.5 && lat <= 1)
    || (lon > -76 && lon < -67 && lat > -18 && lat < -8);
  const sahel = lat >= 12 && lat < 22 && lon > -18 && lon < 40;
  // Sahara central (sur de Argelia y Fezzan: Tamanrasset, In Salah, Djanet, Sebha); al norte, las ciudades del Mzab y la costa
  // (azoteas encaladas: «mena»).
  const saharaCentral = esSaharaCentral(lon, lat);
  if (andes) pon({tejaAndina: 0.24, tejaAndinaOscura: 0.19, tejaAndinaClara: 0.16, tejaAndinaViva: 0.15, tejaAndinaVieja: 0.12,
    tejaMusgo: 0.08, encaladaAndina: 0.06}); // medido en Villa de Leyva
  else if (sahel) pon({barroClaro: 0.28, barro: 0.22, barroMuyClaro: 0.13, barroMedio: 0.13, barroPardo: 0.1, barroOscuro: 0.08,
    barroViejo: 0.06}); // medido en Tombuctú
  else if (saharaCentral) pon({adobeOcre: 0.332, adobePardo: 0.252, adobeOscuro: 0.142, adobeClaro: 0.132, encaladaSahara: 0.1,
    tapialClaro: 0.042}); // medido en Tamanrasset, In Salah, Djanet y Sebha
  else if (mena) pon({terraza: 0.42, encalada: 0.16, adobe: 0.24, fibrocemento: 0.08, zinc: 0.05, tejaVieja: 0.05}); // azoteas y tapial
  else if (europa && lat >= 54) pon({pizarra: 0.28, tejaGris: 0.18, teja: 0.16, zinc: 0.12, asfalto: 0.12, verde: 0.06, chapaRoja: 0.08});
  else if (europa && lat >= 46) pon({teja: 0.32, tejaVieja: 0.18, pizarra: 0.16, zinc: 0.14, tejaGris: 0.1, terraza: 0.1});
  else if (europa) pon({teja: 0.38, tejaVieja: 0.22, terraza: 0.16, encalada: 0.1, fibrocemento: 0.08, zinc: 0.06}); // Mediterráneo
  else if (lon > 95 && lon < 150 && lat > 20) pon({tejaGris: 0.3, chapaAzul: 0.16, terraza: 0.2, pizarra: 0.12, zinc: 0.12, verde: 0.04, teja: 0.06}); // Asia oriental
  else if (a < 23.5 && lon < -30) pon({zincGastado: 0.3, zincOscuro: 0.2, fibroGastado: 0.19, zincClaro: 0.13, blancoTropico: 0.06,
    zincNegro: 0.05, tejaUraba: 0.05, chapaAzulTropico: 0.02}); // trópico americano (medido en Necoclí y Turbo)
  else if (a < 23.5) pon({zinc: 0.3, zincOxido: 0.16, fibrocemento: 0.2, teja: 0.16, terraza: 0.08, chapaAzul: 0.05, chapaRoja: 0.05}); // trópico
  else if ((lon < -50 && lat > 24) || (lon > 110 && lat < -10)) pon({asfalto: 0.34, tejaGris: 0.18, zinc: 0.14, terraza: 0.16, teja: 0.1, verde: 0.08}); // Norteamérica, Australia
  else if (lat > 45) pon({zinc: 0.24, pizarra: 0.18, tejaGris: 0.16, chapaRoja: 0.12, verde: 0.1, asfalto: 0.12, teja: 0.08}); // norte frío (Rusia, Asia central)
  else pon({teja: 0.26, fibrocemento: 0.2, zinc: 0.18, terraza: 0.2, adobe: 0.08, tejaVieja: 0.08}); // templado/árido del resto
  return R;
};
export const listaTejados = (lon, lat) => {
  const R = tejadosRegion(lon, lat);
  let acc = 0;
  return Object.entries(R).map(([m, w]) => [acc += w, MATERIALES_TEJADO[m]]);
};

/** Los `n` materiales de más peso en la región, en hex (para la paleta de los edificios extruidos del mapa). */
export const paletaTejadosHex = (lon, lat, n = 8) => {
  const R = tejadosRegion(lon, lat);
  const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  const orden = Object.entries(R).sort((x, y) => y[1] - x[1]).slice(0, n);
  // Repartidos por peso en 12 casillas (el estilo elige casilla con un hash del edificio).
  const total = orden.reduce((q, [, w]) => q + w, 0);
  const casillas = [];
  for (const [m, w] of orden) for (let k = 0; k < Math.max(1, Math.round((12 * w) / total)); k++) casillas.push(hex(MATERIALES_TEJADO[m]));
  while (casillas.length < 12) casillas.push(casillas[casillas.length % orden.length]);
  return casillas.slice(0, 12);
};

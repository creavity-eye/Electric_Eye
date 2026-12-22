// Estilo «Coberturas del suelo» (ESA WorldCover 2021, CC BY 4.0; scripts/generar-coberturas.py): clases, colores y
// la leyenda viva, que solo nombra las coberturas que se ven en el encuadre.
import type * as maplibregl from 'maplibre-gl';

/** Clases en el orden del índice de las teselas y de public/data/coberturas-rejilla.png (0 = agua, sin entrada). */
/** `nombre_en`: la leyenda viva de un vídeo en inglés (clases de ESA WorldCover: Shrubland, Grassland, Cropland, Built-up…). */
export const CLASES_COBERTURA: {nombre: string; nombre_en: string; color: string}[] = [
  {nombre: 'Agua', nombre_en: 'Water', color: 'rgba(0,0,0,0)'},
  {nombre: 'Bosque', nombre_en: 'Forest', color: 'rgb(62,107,64)'},
  {nombre: 'Matorral', nombre_en: 'Shrubland', color: 'rgb(151,150,92)'},
  {nombre: 'Pastizal', nombre_en: 'Grassland', color: 'rgb(196,190,118)'},
  {nombre: 'Cultivos', nombre_en: 'Cropland', color: 'rgb(226,196,120)'},
  {nombre: 'Ciudad', nombre_en: 'Built-up', color: 'rgb(176,64,52)'},
  {nombre: 'Desierto y suelo desnudo', nombre_en: 'Desert and bare ground', color: 'rgb(232,214,182)'},
  {nombre: 'Nieve y hielo', nombre_en: 'Snow and ice', color: 'rgb(246,249,252)'},
  {nombre: 'Humedal', nombre_en: 'Wetland', color: 'rgb(128,140,108)'},
  {nombre: 'Manglar', nombre_en: 'Mangroves', color: 'rgb(70,104,78)'},
  {nombre: 'Tundra (musgo y liquen)', nombre_en: 'Tundra (moss and lichen)', color: 'rgb(170,165,140)'},
];

// Rejilla de 1/4° (1440 × 720, equirectangular, un índice de clase por píxel).
let rejilla: Uint8Array | null = null;
let pedida = false;
const cargarRejilla = () => {
  if (pedida) return;
  pedida = true;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = 1440;
    c.height = 720;
    const ctx = c.getContext('2d', {willReadFrequently: true})!;
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, 1440, 720).data;
    const r = new Uint8Array(1440 * 720);
    for (let i = 0; i < r.length; i++) r[i] = d[i * 4];
    rejilla = r;
  };
  img.src = new URL('data/coberturas-rejilla.png', document.baseURI).href;
};
/** La rejilla de 1/4° si ya llegó (la pide si no; null mientras tanto): src/desierto-region.ts. */
export const rejillaCoberturas = (): Uint8Array | null => { cargarRejilla(); return rejilla; };
/** Promesa que se cumple al tener la rejilla (el render la espera antes del primer fotograma). */
export const rejillaCoberturasLista = () => new Promise<void>((ok) => {
  cargarRejilla();
  const mirar = () => (rejilla ? ok() : setTimeout(mirar, 50));
  mirar();
});

/**
 * Fracción de la TIERRA visible que ocupa cada clase (muestreo de 32 × 18 puntos del encuadre). Lo que no llega al 2 %
 * no entra en la leyenda: la leyenda viva solo nombra lo que se ve (docs/APRENDIZAJES.md, regla 2).
 */
// Leyenda fina: las clases de ESA WorldCover 10 m en los mismos puntos, del servidor (servidor/cobertura-teselas.mjs,
// /cobertura/fracciones). Mientras llega (o sin servidor), la rejilla de 1/4°. Se recuerda por encuadre.
const finas = new Map<string, number[] | null>();
const pedirFinas = (clave: string, z: number, pts: string) => {
  if (finas.has(clave)) return finas.get(clave);
  finas.set(clave, null);
  if (finas.size > 200) finas.delete(finas.keys().next().value!);
  fetch(new URL(`cobertura/fracciones?z=${z}&p=${pts}`, document.baseURI).href).then((r) => r.ok ? r.json() : null)
    .then((v) => { if (Array.isArray(v)) finas.set(clave, v); }).catch(() => {});
  return null;
};
/** Promesa que se cumple cuando la leyenda fina del encuadre ha llegado (o en 8 s): el render la espera. */
export const coberturasFinasListas = (map: maplibregl.Map) => new Promise<void>((ok) => {
  const t0 = Date.now();
  const mirar = () => { coberturasEnMapa(map)(); const k = claveDe(map); (finas.get(k) || Date.now() - t0 > 8000) ? ok() : setTimeout(mirar, 100); };
  mirar();
});
const puntosDe = (map: maplibregl.Map) => {
  const c = map.getContainer();
  const [W, H] = [c.clientWidth, c.clientHeight];
  const pts: [number, number][] = [];
  for (let j = 0; j < 18; j++) for (let i = 0; i < 32; i++) {
    const ll = map.unproject([(i + 0.5) / 32 * W, (j + 0.5) / 18 * H]);
    pts.push([ll.lng, ll.lat]);
  }
  return pts;
};
const claveDe = (map: maplibregl.Map) => puntosDe(map).filter((_, i) => i % 97 === 0).map(([a, b]) => `${a.toFixed(3)},${b.toFixed(3)}`).join(';');
export const coberturasEnMapa = (map: maplibregl.Map) => (): Map<number, number> => {
  if (map.getZoom() >= 6) {
    const pts = puntosDe(map);
    const fin = pedirFinas(claveDe(map), Math.round(map.getZoom()), pts.map(([a, b]) => `${a.toFixed(4)},${b.toFixed(4)}`).join(';'));
    if (fin) {
      const out = new Map<number, number>();
      let tierra = 0;
      for (const k of fin) if (k > 0) { tierra++; out.set(k, (out.get(k) ?? 0) + 1); }
      // Umbral 1 %: con 10 m, la ciudad o el humedal ocupan poco pero se ven (y deben nombrarse).
      for (const [k, n] of out) { if (n / tierra < 0.01 || n < 2) out.delete(k); else out.set(k, n / tierra); }
      if (tierra) return out;
    }
  }
  cargarRejilla();
  const out = new Map<number, number>();
  if (!rejilla) return out;
  const c = map.getContainer();
  const [W, H] = [c.clientWidth, c.clientHeight];
  let tierra = 0;
  for (let j = 0; j < 18; j++) {
    for (let i = 0; i < 32; i++) {
      const ll = map.unproject([(i + 0.5) / 32 * W, (j + 0.5) / 18 * H]);
      if (!isFinite(ll.lat) || Math.abs(ll.lat) > 90) continue;
      const lon = ((ll.lng + 180) % 360 + 360) % 360;
      const k = rejilla[Math.min(719, Math.floor((90 - ll.lat) * 4)) * 1440 + Math.min(1439, Math.floor(lon * 4))];
      if (!k) continue;
      tierra++;
      out.set(k, (out.get(k) ?? 0) + 1);
    }
  }
  for (const [k, n] of out) {
    if (n / tierra < 0.02 || n < 3) out.delete(k);
    else out.set(k, n / tierra);
  }
  return out;
};

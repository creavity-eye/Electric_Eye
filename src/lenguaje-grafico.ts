// Lenguaje gráfico único de los vídeos (documental cinematográfico): todas las placas de texto que van sobre la imagen
// (título, título de reel, cifra, gráfico de barras, leyenda viva, telemetría de misión, línea de fuente) comparten la
// misma tinta, el mismo filo claro y la misma letra crema; en los estilos de papel (documental, minimal) todas pasan a
// papel. Antes cada una traía su gris (12,16,22 · 17,19,23 · 19,20,23 · 22,19,16 · 22,20,18) y la cifra era una
// tarjeta blanca sobre la foto: el reel saltaba de registro entre plano y plano (QA noche-imagen, 12-11).
// Prueba: scripts/prueba-lenguaje-grafico.mjs (en la puerta).

/** Tinta de placa sobre imagen (alfa de la placa principal). */
export const TINTA = {r: 15, g: 16, b: 19} as const;
export const tinta = (a = 0.88) => `rgba(${TINTA.r},${TINTA.g},${TINTA.b},${a})`;
/** Filo claro de 1 px que separa la placa de una imagen oscura. */
export const FILO = 'rgba(243,236,224,0.28)';
/** Letra principal sobre tinta y letra secundaria. */
export const CREMA = '#F3ECE0';
export const CREMA_2 = 'rgba(243,236,224,0.78)';
/** Antetítulo / etiqueta pequeña espaciada. */
export const ORO = '#D2B98C';
/** Papel (estilos documental y minimal) y su letra. */
export const PAPEL = '#FBF7EE';
export const TINTA_PAPEL = '#1F1A15';
export const TINTA_PAPEL_2 = '#4A4337';

/** Colores de una placa según el registro (papel o imagen). */
export const placa = (papel: boolean, a = 0.88) => papel
  ? {fondo: PAPEL, texto: TINTA_PAPEL, texto2: TINTA_PAPEL_2, filo: 'rgba(31,26,21,0.18)'}
  : {fondo: tinta(a), texto: CREMA, texto2: CREMA_2, filo: FILO};

/** Estilos cuyo registro es papel (títulos y cifras en placa clara). */
export const esEstiloPapel = (estilo: string | undefined) => estilo === 'documental' || estilo === 'minimal';

/**
 * Una cifra no se parte entre líneas (APRENDIZAJES, regla 21): «≈ 1560 KM» salía como «… ≈» / «1560 KM» en el 9:16 de
 * Energía (QA 12-11). Espacio duro tras ≈ ~ < > ± y entre la cifra y su unidad («1560 km», «2,8 M», «40 %»), y dentro de
 * los miles con espacio («1 450»).
 */
export const unirCifras = (t: string) => String(t)
  .replace(/([≈~<>±≤≥]) (?=[\d\p{L}])/gu, '$1\u00A0')
  .replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00A0')
  .replace(/(\d) (?=(?:%|‰|°|km\/h|km²|km|m²|m³|m|mm|cm|kg|t|mph|ft|mi|nmi|kt|MW|GW|TW|kW|GWh|TWh|Mt|bbl|USD|EUR|€|\$|M|mil|millones|millions?|billion|bn|k)(?![\p{L}\d]))/giu, '$1\u00A0');

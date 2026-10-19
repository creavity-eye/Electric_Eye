// Guiones de los tres reels de muestra de 90 s (Irán, Taiwán, Ucrania) para la plantilla de reel narrativo
// (servidor/plantilla-reel.mjs). Cada paso dice qué enseña el plano (centro [lon, lat] y zoom del plano general) y qué
// texto lleva. Cifras y hechos con su fuente entre paréntesis (lo que va entre paréntesis no cuenta como lectura):
//   EIA, «World Oil Transit Chokepoints» y la nota de junio de 2025 sobre Ormuz: ≈ 20 millones de barriles al día en
//     2024 (≈ 20 % del consumo mundial de líquidos del petróleo); 21 millas (≈ 34 km) en su paso más estrecho; el 84 % del
//     crudo y condensado que cruzó en 2024 fue a Asia. La «llave» del giro es el estrecho (≈ 20 % del petróleo).
//   Banco Mundial (WDI, SP.POP.TOTL): Irán, 89,2 millones de habitantes en 2023.
//   Reuters, 8-12-2024: cae Bashar al Asad. Departamento de Defensa de EE. UU., 22-6-2025: bombardeo de Fordo, Natanz e
//     Isfahán. Reuters, 23-6-2025: Irán lanza misiles contra la base de Al Udeid (Catar).
//   Ministerio del Interior de Taiwán, 2024: ≈ 23,4 millones de habitantes. BCG y SIA, «Strengthening the Global
//     Semiconductor Supply Chain» (2021): el 92 % de la capacidad de chips de menos de 10 nm, en Taiwán. Mando del Teatro
//     Oriental del EPL, 1–2 de abril de 2025: maniobras «Strait Thunder-2025A». Administración de Energía de Taiwán: la
//     isla importa ≈ 97 % de su energía. Reuters (2022–2024): ≈ 11 días de reservas de gas natural licuado.
//   DeepStateMap (uso decidido por el usuario el 17-10-2026, ver public/ATRIBUCIONES.md): ≈ 1 200 km de frente y
//     ≈ 117 000 km² ocupados al 17-10-2026 (los mismos datos que el escenario frente-ucrania de la galería); ≈ 19 % del
//     territorio con Crimea (escenario ucrania-2026). OIEA: Zaporiyia, la mayor central nuclear de Europa. Presa de
//     Kajovka destruida el 6-6-2023 (ONU/OCHA). Anexión de Crimea, 2014; invasión a gran escala, 24-2-2022.
//   Distancias «medidas sobre el mapa»: con la herramienta medir del conector (gran círculo).
// `base`: escenario de la galería del que salen los países, la leyenda, las zonas, rutas y piezas (sin sus textos).

export const GUIONES = {
  iran: {
    base: 'iran', nombre: 'Reel 90 s · Irán', titulo: 'Irán',
    pasos: {
      gancho: {centro: [56.3, 26.5], zoom: 4.6, titulo: '¿Qué le queda a Irán?'},
      contexto: [
        {centro: [53, 31.5], zoom: 3.8, rotulos: [{texto: 'Irán', en: [54.5, 32.6]}],
          cartela: {texto: '≈ 89 millones de habitantes', fuente: 'Banco Mundial, 2023', en: [53, 29.6]}},
        {centro: [56.3, 26.3], zoom: 5.6, cartela: {texto: '≈ 20 % del petróleo mundial', fuente: 'EIA, 2024', en: [56.3, 25.6]}},
        {centro: [42, 28.5], zoom: 3.4, rotulos: [{texto: 'Hezbolá', en: [35.6, 33.6]}, {texto: 'Milicias en Irak', en: [43.5, 33]},
          {texto: 'Hutíes', en: [44.6, 16]}]},
      ],
      desarrollo: [
        {centro: [56.4, 26.4], zoom: 6.2, cartela: {texto: '≈ 34 km en el paso más estrecho', fuente: 'EIA', en: [56.6, 26.0]}},
        {centro: [38.5, 34.8], zoom: 5, rotulos: [{texto: 'Siria: cae Asad', en: [38.9, 35.3]}], fecha: 'Dic. 2024'},
        {centro: [44.5, 32], zoom: 3.5, titulo: 'La guerra de 12 días', fecha: 'Junio de 2025'},
        {centro: [51.4, 33.8], zoom: 5.1, rotulos: [{texto: 'Natanz', en: [52.24, 33.72]}, {texto: 'Fordo', en: [50.2, 35.15]},
          {texto: 'Isfahán', en: [50.34, 33.3]}]},
        {centro: [51, 34.2], zoom: 5.4, aviso: {texto: 'EE. UU. bombardea Fordo', fuente: 'Pentágono, 22-6-2025'}},
        {centro: [51.9, 25.8], zoom: 5.3, rotulos: [{texto: 'Al Udeid', en: [51.3, 25.1]}, {texto: 'V Flota', en: [50.6, 26.6]}],
          aviso: {texto: 'Irán responde contra Al Udeid', fuente: 'Reuters, 23-6-2025'}},
      ],
      giro: [
        {centro: [52, 29.5], zoom: 3.6},
        {centro: [56.3, 26.3], zoom: 5.4, aviso: {texto: 'La llave sigue en Ormuz', fuente: 'EIA'}},
      ],
      consecuencia: [
        {centro: [70, 22], zoom: 3, cartela: {texto: '≈ 84 % del crudo va a Asia', fuente: 'EIA, 2024', en: [70, 20]}},
        {centro: [57.4, 25.4], zoom: 5.4, rotulos: [{texto: 'Petroleros', en: [57.6, 25.0]}]},
      ],
      cierre: [{centro: [56.3, 26.5], zoom: 4.6, cierre: 'El escudo, roto; la llave, intacta'},
        {centro: [56.3, 26.5], zoom: 4.6, cta: 'Síguenos para el próximo mapa'}],
    },
  },
  taiwan: {
    base: 'taiwan', nombre: 'Reel 90 s · Taiwán', titulo: 'Taiwán',
    pasos: {
      gancho: {centro: [120.6, 24], zoom: 4.8, titulo: '¿Puede China cercar Taiwán?'},
      contexto: [
        {centro: [121, 23.7], zoom: 5, rotulos: [{texto: 'Taiwán', en: [120.95, 23.55]}],
          cartela: {texto: '≈ 23 millones de habitantes', fuente: 'Ministerio del Interior, 2024', en: [121, 22.6]}},
        {centro: [119.9, 24.6], zoom: 5.6, cartela: {texto: '≈ 130 km de estrecho', fuente: 'medido sobre el mapa', en: [120.55, 25.35]}},
        {centro: [119.2, 25.1], zoom: 6, rotulos: [{texto: 'Kinmen', en: [118.5, 24.15]}, {texto: 'Matsu', en: [119.95, 25.86]}]},
      ],
      desarrollo: [
        {centro: [121, 24.8], zoom: 6.8, rotulos: [{texto: 'Hsinchu', en: [120.97, 24.6]}],
          cartela: {texto: '≈ 92 % de los chips más avanzados', fuente: 'BCG y SIA, 2021', en: [121.2, 24.2]}},
        {centro: [121.8, 23.2], zoom: 4.8, rotulos: [{texto: 'Maniobras (esquema)', en: [121.2, 20.8]}],
          aviso: {texto: 'Strait Thunder, abril de 2025', fuente: 'EPL'}},
        {centro: [121.2, 21], zoom: 5, rotulos: [{texto: 'Canal de Bashi', en: [121.1, 20.6]}]},
        {centro: [122.6, 24.2], zoom: 5.6, rotulos: [{texto: 'Yonaguni (Japón)', en: [123, 24.25]}],
          cartela: {texto: '≈ 110 km de Taiwán', fuente: 'medido sobre el mapa', en: [122.6, 23.4]}},
        {centro: [126, 25.6], zoom: 4.6, rotulos: [{texto: 'Okinawa', en: [127.77, 26.1]}]},
        {centro: [121.5, 24.5], zoom: 4.2},
      ],
      giro: [
        {centro: [121.5, 24.5], zoom: 4},
        {centro: [121, 23.7], zoom: 5, aviso: {texto: 'Importa ≈ 97 % de su energía', fuente: 'Adm. de Energía de Taiwán'}},
      ],
      consecuencia: [
        {centro: [121.4, 24.9], zoom: 6, rotulos: [{texto: 'Taipéi', en: [121.56, 25.0]}],
          cartela: {texto: '≈ 11 días de reservas de gas', fuente: 'Reuters', en: [121.3, 24.3]}},
        {centro: [123, 24], zoom: 3.6},
      ],
      cierre: [{centro: [120.6, 24], zoom: 4.8, cierre: 'El estrecho más vigilado'},
        {centro: [120.6, 24], zoom: 4.8, cta: 'Síguenos para el próximo mapa'}],
    },
  },
  ucrania: {
    base: 'frente-ucrania', nombre: 'Reel 90 s · Ucrania', titulo: 'Ucrania',
    pasos: {
      gancho: {centro: [36.8, 48.5], zoom: 4.8, titulo: '¿Se mueve el frente en Ucrania?'},
      contexto: [
        {centro: [33, 49], zoom: 4.3, rotulos: [{texto: 'Ucrania', en: [31.5, 49.6]}],
          cartela: {texto: '≈ 1 200 km de frente', fuente: 'DeepStateMap', en: [37.5, 47.4]}},
        {centro: [34.3, 45.4], zoom: 5.4, rotulos: [{texto: 'Crimea · 2014', en: [34.3, 45.3]}]},
        {centro: [36, 49], zoom: 4.6, rotulos: [{texto: 'Invasión rusa', en: [37.5, 50.2]}], fecha: '24-2-2022'},
      ],
      desarrollo: [
        {centro: [37.8, 48.4], zoom: 6, rotulos: [{texto: 'Donbás', en: [38.3, 48.2]}],
          cartela: {texto: '≈ 117 000 km² ocupados', fuente: 'DeepStateMap, 17-10-2026', en: [38.3, 47.6]}},
        {centro: [37.4, 48.65], zoom: 7, rotulos: [{texto: 'Leopard 2', en: [36.97, 48.88]}, {texto: 'Bradley', en: [37.65, 48.94]},
          {texto: 'T-90M', en: [37.77, 48.24]}]},
        {centro: [37.5, 48.55], zoom: 6.6, rotulos: [{texto: 'HIMARS', en: [36.96, 49.16]}, {texto: 'TOS-1A', en: [37.82, 48.14]}]},
        {centro: [36, 49.6], zoom: 5.4, rotulos: [{texto: 'Guerra de drones', en: [35.8, 49.75]}]},
        {centro: [34.4, 47.4], zoom: 6, rotulos: [{texto: 'Central de Zaporiyia', en: [34.59, 47.3]}],
          cartela: {texto: 'La mayor de Europa', fuente: 'OIEA', en: [34.5, 47.0]}},
        {centro: [33.6, 46.8], zoom: 5.8, rotulos: [{texto: 'Presa de Kajovka', en: [33.37, 46.78]}], fecha: 'Junio de 2023'},
      ],
      giro: [
        {centro: [34, 48.4], zoom: 4.6},
        {centro: [35, 48], zoom: 4.8, cartela: {texto: '≈ 19 % ocupado, con Crimea', fuente: 'DeepStateMap', en: [36, 46.8]}},
      ],
      consecuencia: [
        {centro: [33, 44.6], zoom: 5, rotulos: [{texto: 'Mar Negro', en: [32.4, 44]}]},
        {centro: [37.4, 44.8], zoom: 5.6, rotulos: [{texto: 'Novorosíisk', en: [37.2, 44.95]}]},
      ],
      cierre: [{centro: [36.8, 48.5], zoom: 4.8, cierre: 'Kilómetro a kilómetro'},
        {centro: [36.8, 48.5], zoom: 4.8, cta: 'Síguenos para el próximo mapa'}],
    },
  },
};

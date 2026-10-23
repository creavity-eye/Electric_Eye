// Guiones de los tres reels de muestra de 90 s (Irán, Taiwán, Ucrania) para la plantilla de reel narrativo
// (servidor/plantilla-reel.mjs). Cada paso dice qué enseña el plano (centro [lon, lat] y zoom del plano general) y qué
// texto lleva. Cifras y hechos con su fuente entre paréntesis (lo que va entre paréntesis no cuenta como lectura):
//   EIA, «World Oil Transit Chokepoints» y la nota de junio de 2025 sobre Ormuz: ≈ 20 millones de barriles al día en
//     2024 (≈ 20 % del consumo mundial de líquidos del petróleo); 21 millas (≈ 34 km) en su paso más estrecho; el 84 % del
//     crudo y condensado que cruzó en 2024 fue a Asia. La «llave» del giro es el estrecho (≈ 20 % del petróleo).
//   Banco Mundial (WDI, SP.POP.TOTL, API consultada el 20-10-2026): Irán, 91 567 738 habitantes en 2024 (90,6 M en 2023;
//   antes ponía «89,2 M en 2023», una edición vieja del WDI).
//   Reuters, 8-12-2024: cae Bashar al Asad. Departamento de Defensa de EE. UU., 22-6-2025: bombardeo de Fordo, Natanz e
//     Isfahán. Reuters, 23-6-2025: Irán lanza misiles contra la base de Al Udeid (Catar).
//   Ministerio del Interior de Taiwán (ris.gov.tw, m0s1-11509.xls): 23 213 251 habitantes a finales de sept. de 2026. BCG y SIA, «Strengthening the Global
//     Semiconductor Supply Chain» (2021): el 92 % de la capacidad de chips de menos de 10 nm, en Taiwán. Mando del Teatro
//     Oriental del EPL, 1–2 de abril de 2025: maniobras «Strait Thunder-2025A». Administración de Energía (MOEA): energía
//     importada 95,4 % del suministro en 2025 (≈ 95 %; web oficial, «能源供給概況（民國114年）»). Administración de Energía,
//     «確保天然氣供應穩定»: reserva de seguridad de gas de 11 días desde 2025 (14 en 2027). Población: 23 224 721 a finales
//     de agosto de 2026 (Min. del Interior, vía UDN).
//   DeepStateMap (uso decidido por el usuario el 17-10-2026, ver public/ATRIBUCIONES.md): ≈ 1 200 km de frente y
//     ≈ 117 000 km² ocupados al 17-10-2026 (los mismos datos que el escenario frente-ucrania de la galería); ≈ 19 % del
//     territorio con Crimea (escenario ucrania-2026). OIEA: Zaporiyia, la mayor central nuclear de Europa. Presa de
//     Kajovka destruida el 6-6-2023 (ONU/OCHA). Anexión de Crimea, 2014; invasión a gran escala, 24-2-2022.
//   Distancias «medidas sobre el mapa»: con la herramienta medir del conector (gran círculo).
// `base`: escenario de la galería del que salen los países, la leyenda, las zonas, rutas y piezas (sin sus textos).

// Un paso por plano (27): cada corte estrena algo (un texto o una pieza del escenario, `piezas`: índices de sus
// elementos, que entran con el plano y se quedan). Ningún rótulo repite el nombre de un país resaltado (el mapa ya lo
// rotula).
export const GUIONES = {
  iran: {
    base: 'iran', nombre: 'Reel 90 s · Irán',
    pasos: {
      gancho: {centro: [56.3, 26.5], zoom: 4.6, titulo: '¿Qué le queda a Irán?', piezas: [18]},
      contexto: [
        {centro: [53, 31.5], zoom: 3.8, cartela: {texto: '≈ 92 millones de habitantes', fuente: 'Banco Mundial, 2024'}},
        {centro: [36.5, 33.4], zoom: 5, rotulos: [{texto: 'Hezbolá', en: [36.2, 34.1]}], piezas: [12]},
        {centro: [44, 33], zoom: 4.6, rotulos: [{texto: 'Milicias en Irak', en: [44, 32.2]}], piezas: [14]},
        {centro: [44.5, 16], zoom: 5, rotulos: [{texto: 'Hutíes', en: [44.2, 16.9]}], piezas: [16]},
        {centro: [56.3, 26.3], zoom: 5.6, cartela: {texto: '≈ 20 % del crudo', fuente: 'EIA, 2024'}},
      ],
      desarrollo: [
        {centro: [56.4, 26.4], zoom: 6.2, rotulos: [{texto: 'Ormuz', en: [56.45, 26.55]}]},
        {centro: [56.4, 26.4], zoom: 6, cartela: {texto: '≈ 34 km de anchura', fuente: 'EIA'}},
        {centro: [38.5, 34.8], zoom: 5, rotulos: [{texto: 'Cae Asad', en: [38.6, 35.6]}], fecha: 'Dic. 2024'},
        {centro: [44.5, 32], zoom: 3.6, titulo: 'La guerra de 12 días', fecha: 'Junio de 2025'},
        // Rutas del escenario (Israel → Natanz y Fordo) con otra traza, ESQUEMÁTICA: por Jordania e Irak, para no tachar
        // Siria ni su nombre (juez de reels, 19-10). No es la ruta real de vuelo, que no es pública.
        {centro: [43, 33], zoom: 4, rotulos: [{texto: 'Ataques de Israel', en: [42.5, 30.9]}],
          piezas: [{i: 28, puntos: [[35.55, 32.85], [36.9, 32.0], [39, 31.6], [44.5, 32.4], [51.73, 33.72]]},
            {i: 29, puntos: [[35.55, 32.85], [36.9, 32.0], [39, 31.6], [44.5, 32.8], [50.99, 34.88]]}]},
        {centro: [51.6, 33.6], zoom: 5.5, rotulos: [{texto: 'Natanz', en: [52.3, 33.72]}], piezas: [21]},
        {centro: [51, 34.9], zoom: 5.7, rotulos: [{texto: 'Fordo', en: [50.9, 35.4]}], piezas: [22]},
        {centro: [51.7, 32.6], zoom: 5.7, rotulos: [{texto: 'Isfahán', en: [51.2, 32.4]}], piezas: [23]},
        {centro: [51.2, 34], zoom: 5.4, aviso: {texto: 'EE. UU. bombardea Fordo', fuente: 'Pentágono, 22-6-2025'}},
        {centro: [51.3, 25.3], zoom: 6, rotulos: [{texto: 'Al Udeid', en: [51.0, 24.8]}], piezas: [31, 36]},
        {centro: [51.6, 27], zoom: 5, aviso: {texto: 'Irán responde contra Al Udeid', fuente: 'Reuters, 23-6-2025'}, piezas: [35]},
        {centro: [50.6, 26.2], zoom: 6, rotulos: [{texto: 'V Flota', en: [50.2, 26.9]}], piezas: [32]},
      ],
      giro: [
        {centro: [53, 29], zoom: 3.8, piezas: [34]},
        {centro: [58.5, 24.5], zoom: 5, rotulos: [{texto: 'Portaaviones de EE. UU.', en: [59.6, 22.3]}], piezas: [33]},
        {centro: [56.3, 26.3], zoom: 5.4, aviso: {texto: 'La llave sigue en Ormuz', fuente: 'EIA'}},
        {centro: [56.3, 26.3], zoom: 6, cartela: {texto: '≈ 20 millones de barriles diarios', fuente: 'EIA, 2024'}},
      ],
      consecuencia: [
        {centro: [57.4, 25.4], zoom: 5.4, rotulos: [{texto: 'Petroleros', en: [57.6, 24.6]}]},
        {centro: [70, 22], zoom: 3, cartela: {texto: '≈ 84 % va a Asia', fuente: 'EIA, 2024'}},
        {centro: [80, 25], zoom: 2.6, rotulos: [{texto: 'Rumbo a Asia', en: [66, 15]}]},
      ],
      cierre: [{centro: [56.3, 26.5], zoom: 4.6, cierre: 'El escudo, roto; la llave, intacta'},
        {centro: [56.3, 26.5], zoom: 4.6, cta: 'Síguenos para el próximo mapa'}],
    },
  },
  taiwan: {
    base: 'taiwan', nombre: 'Reel 90 s · Taiwán',
    // Línea de fuente corta (≤ 2 líneas a 30 px); las maniobras ya dicen «(esquema)» en su rótulo.
    sinCapas: [47.9, 54.67],
    fuente: 'Natural Earth · Rutas: P. Benden (CC BY 4.0) · Min. Interior · BCG/SIA · Energía de Taiwán · Min. Economía · EPL',
    pasos: {
      gancho: {centro: [120.6, 24], zoom: 4.8, titulo: '¿Puede China cercar Taiwán?'},
      contexto: [
        {centro: [121, 23.7], zoom: 5, cartela: {texto: '≈ 23 millones de habitantes', fuente: 'Ministerio del Interior, 2026'}},
        {centro: [119.9, 24.6], zoom: 5.6, cartela: {texto: '≈ 133 km de estrecho', fuente: 'medido sobre el mapa'}, piezas: [7]},
        {centro: [118.6, 24.5], zoom: 6.4, rotulos: [{texto: 'Kinmen', en: [118.4, 24.1]}], piezas: [9]},
        {centro: [120, 26.1], zoom: 6.4, rotulos: [{texto: 'Matsu', en: [119.9, 25.8]}], piezas: [11]},
        {centro: [121, 24.8], zoom: 6.6, rotulos: [{texto: 'Hsinchu', en: [120.7, 24.5]}], piezas: [13]},
      ],
      desarrollo: [
        {centro: [121, 24.8], zoom: 6.4, cartela: {texto: '≈ 92 % de chips punteros', fuente: 'BCG y SIA, 2021'}},
        // Juez de dirección (20-10, nota 8): sin títulos a mitad de vídeo (el nombre de las maniobras es un rótulo) y cada
        // maniobra vive solo su paso (soloPaso): se acumulaban hasta 7 piezas a la vez.
        {centro: [121.8, 23.2], zoom: 4.8, rotulos: [{texto: 'Strait Thunder', en: [122.4, 23.4]}], fecha: 'Abril de 2025'},
        {centro: [122.6, 24.4], zoom: 5.4, piezas: [{i: 14, soloPaso: true}, 19], rotulos: [{texto: 'Maniobras (esquema)', en: [122.7, 25.3]}]},
        {centro: [121.7, 26], zoom: 5.6, piezas: [{i: 15, soloPaso: true}, 20], rotulos: [{texto: 'Cierre del norte', en: [121.7, 26.8]}]},
        {centro: [119.6, 23.3], zoom: 5.6, piezas: [{i: 16, soloPaso: true}, 21], rotulos: [{texto: 'Cierre del estrecho', en: [119.4, 22.6]}]},
        {centro: [120.9, 21.3], zoom: 5.6, piezas: [{i: 17, soloPaso: true}, 22], rotulos: [{texto: 'Canal de Bashi', en: [121.2, 20.6]}]},
        {centro: [122.6, 22.5], zoom: 5.4, piezas: [{i: 18, soloPaso: true}, 23], rotulos: [{texto: 'Portaaviones chino', en: [123.4, 21.7]}]},
        {centro: [122.6, 24.3], zoom: 5.8, piezas: [30, {i: 29, soloPaso: true}]},
        {centro: [122.6, 24.3], zoom: 5.6, cartela: {texto: '≈ 110 km de Taiwán', fuente: 'medido sobre el mapa'}},
        {centro: [127.7, 26.4], zoom: 5.6, rotulos: [{texto: 'Okinawa', en: [127.9, 27]}], piezas: [32]},
        // Antes, aviso «Japón vigila de cerca» con una fuente sin documento concreto: fuera (juez de reels, 19-10).
        {centro: [124, 25.5], zoom: 4.2, rotulos: [{texto: 'Islas Ryukyu', en: [128.4, 27.9]}]},
        {centro: [121.5, 24.5], zoom: 4.2, piezas: [33]},
      ],
      giro: [
        // El giro estrena en el mapa lo que dice: las dos terminales de gas natural licuado de CPC (Taichung y Yong-An).
        {centro: [120.5, 24.27], zoom: 5.2, titulo: 'Pero hay un punto débil', rotulos: [{texto: 'GNL de Taichung', en: [120.2, 24.3]}]},
        {centro: [121, 23.7], zoom: 5, cartela: {texto: '≈ 95 % de energía importada', fuente: 'Adm. de Energía de Taiwán'}},
        {centro: [120.22, 22.82], zoom: 6, rotulos: [{texto: 'GNL de Yong-An', en: [119.95, 22.75]}]},
        {centro: [121.4, 24.9], zoom: 6, cartela: {texto: '≈ 11 días de gas', fuente: 'Min. de Economía de Taiwán'}},
      ],
      consecuencia: [
        {centro: [121.5, 25], zoom: 6.4, rotulos: [{texto: 'Taipéi', en: [121.56, 25.3]}]},
        // Antes, aviso «Un cerco sin disparar» (fuente sin documento concreto, y un título más a mitad de vídeo): el plano
        // enseña el cerco de las maniobras sobre el mapa.
        {centro: [121.5, 24.5], zoom: 4.6, piezas: [{i: 33, soloPaso: true}], rotulos: [{texto: 'Cerco (esquema)', en: [122.6, 25.6]}]},
        {centro: [123, 24], zoom: 3.2, rotulos: [{texto: 'Pacífico', en: [129, 23]}]},
      ],
      // Cierre: cada plano estrena algo en el mapa (la línea del estrecho, la costa de Fujian), no solo el título.
      cierre: [{centro: [120.6, 24], zoom: 4.8, cierre: 'El estrecho más vigilado', piezas: [{i: 7, soloPaso: true}]},
        {centro: [120.6, 24], zoom: 4.8, cta: 'Síguenos para el próximo mapa', rotulos: [{texto: 'Fujian', en: [118.4, 25.4]}]}],
    },
  },
  ucrania: {
    base: 'frente-ucrania', nombre: 'Reel 90 s · Ucrania',
    pasos: {
      gancho: {centro: [36.8, 48.5], zoom: 4.8, titulo: '¿Se mueve el frente en Ucrania?'},
      contexto: [
        {centro: [36.8, 48.5], zoom: 4.6, cartela: {texto: '≈ 1 200 km de frente', fuente: 'DeepStateMap'}},
        {centro: [34.3, 45.4], zoom: 5.6, rotulos: [{texto: 'Crimea · 2014', en: [34.3, 45.0]}]},
        {centro: [36, 49], zoom: 4.6, rotulos: [{texto: 'Invasión rusa', en: [37.5, 50.2]}], fecha: '24-2-2022'},
        {centro: [37.8, 48.4], zoom: 6, rotulos: [{texto: 'Donbás', en: [38.6, 48.0]}]},
        {centro: [37.8, 48.4], zoom: 5.8, cartela: {texto: '≈ 117 000 km² ocupados', fuente: 'DeepStateMap, 17-10-2026'}},
      ],
      desarrollo: [
        {centro: [37.2, 48.6], zoom: 6.1, piezas: [6], rotulos: [{texto: 'Leopard 2', en: [36.97, 48.88]}]},
        {centro: [37.5, 48.65], zoom: 6.1, piezas: [7], rotulos: [{texto: 'Bradley', en: [37.65, 48.94]}]},
        {centro: [37.5, 48.4], zoom: 6.1, piezas: [8], rotulos: [{texto: 'T-90M', en: [37.77, 48.2]}]},
        {centro: [37.1, 48.8], zoom: 6.1, piezas: [12], rotulos: [{texto: 'HIMARS', en: [36.96, 49.1]}]},
        {centro: [37.6, 48.7], zoom: 6.1, piezas: [13, 20], rotulos: [{texto: 'Bohdana', en: [37.4, 48.95]}]},
        {centro: [38, 48.5], zoom: 6.1, piezas: [14], rotulos: [{texto: 'TOS-1A', en: [37.85, 48.75]}]},
        {centro: [37.8, 48.2], zoom: 6.1, piezas: [18, 19], rotulos: [{texto: 'Iskander', en: [37.9, 47.9]}]},
        {centro: [37.6, 48.6], zoom: 6.4, piezas: [25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42],
          titulo: 'Dos líneas, frente a frente'},
        {centro: [36, 49.6], zoom: 5.6, rotulos: [{texto: 'Guerra de drones', en: [35.8, 49.9]}]},
        {centro: [34.5, 47.4], zoom: 6, rotulos: [{texto: 'Central de Zaporiyia', en: [34.59, 47.2]}]},
        {centro: [34.5, 47.4], zoom: 5.8, aviso: {texto: 'La mayor central de Europa', fuente: 'OIEA'}},
        {centro: [33.5, 46.8], zoom: 6, rotulos: [{texto: 'Presa de Kajovka', en: [33.37, 46.6]}], fecha: 'Junio de 2023'},
      ],
      giro: [
        {centro: [37.5, 48.7], zoom: 5.2, piezas: [43]},
        {centro: [35, 48], zoom: 4.8, cartela: {texto: '≈ 19 % ocupado, con Crimea', fuente: 'DeepStateMap'}},
        {centro: [37.6, 48.6], zoom: 6.4, aviso: {texto: 'Avanza kilómetro a kilómetro', fuente: 'DeepStateMap'}},
        {centro: [37.6, 48.6], zoom: 6.8, rotulos: [{texto: 'Pokrovsk', en: [37.18, 48.28]}]},
      ],
      consecuencia: [
        {centro: [32.4, 44.6], zoom: 5, rotulos: [{texto: 'Mar Negro', en: [34, 43.3]}]},
        {centro: [37.6, 44.8], zoom: 6, rotulos: [{texto: 'Novorosíisk', en: [37.8, 44.6]}]},
        {centro: [30.7, 46.5], zoom: 6, rotulos: [{texto: 'Odesa', en: [30.5, 46.2]}]},
      ],
      cierre: [{centro: [36.8, 48.5], zoom: 4.8, cierre: 'Kilómetro a kilómetro'},
        {centro: [36.8, 48.5], zoom: 4.8, cta: 'Síguenos para el próximo mapa'}],
    },
  },
};

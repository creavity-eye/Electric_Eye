// API pública del espacio para el resto de la app y para otras ramas (lanzamiento, estaciones). Documentada en
// docs/ESPACIO.md. Importa solo desde aquí: los módulos internos pueden cambiar.
export {
  ALTURA_APARCAMIENTO, anomaliaExcentrica, cifra, DIAS_TRANSFERENCIA_LUNA, DIAS_TRANSFERENCIA_MARTE, hohmann, IDS_ORBITA, MU_SOL, MU_TIERRA,
  NOMBRES_CUERPO, NOMBRES_PARADA, ORBITAS, PARADAS, periodo, posicionOrbital, RADIO_LUNA, RADIO_MARTE, RADIO_SOL, RADIO_TIERRA,
  RADIO_TIERRA_ECUATORIAL, SEMIEJE_LUNA, SEMIEJE_MARTE_UA, semieje, trazaOrbita, tx, UA,
  type ElementosOrbitales, type IdOrbita, type Idioma, type OrbitaCatalogo, type ParadaEspacio, type Texto,
} from './datos';
export {distancia, efemerides, orientacion, puntoSuperficie, tierraHelio, type Efemerides, type Orientacion, type V3} from './efemerides';
export {
  alCargarEspacio, alturaDeZoom, camaraEspacial, duracionViaje, ESPACIO_POR_DEFECTO, espacioEn, espacioListo, fechaEn, mezclarPoses,
  normalizarEspacio, pintarEspacio, poseParada, precargarEspacio, tramoEn, ULTIMO_ESPACIO, type PoseCamara,
} from './escena';
export type {CamposEspacio, ObjetoOrbital} from './tipos';

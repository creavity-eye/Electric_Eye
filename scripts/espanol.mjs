// Detección de español en textos que deberían estar en inglés (scripts/prueba-idioma.mjs, scripts/prueba-historia-en.mjs):
// letras propias o palabras que no existen en inglés. Nombres propios de la marca quedan fuera.
export const ESPAÑOL = /[áéíóúñ¿¡]|\b(de|del|la|las|el|los|con|para|por|que|sin|una?|y|en|más|nuevo|abrir|guardar|trabajos|capturar|borrador|exportar|vídeo|época|hoy|zona|segura|horizontal|formato|cuadrado)\b/i;

# Arsenal por país · estándar común (léelo entero antes de empezar)

## Objetivo
El usuario (vídeos geopolíticos estilo CaspianReport) quiere el armamento REAL y distintivo de los países militarmente más
activos, modelado en 3D procedural (Three.js r186) con el nivel de calidad de los vehículos que aprobó:
`docs/img/civil-ciudad-detalle-vehiculos.jpg` (tractor, cosechadora, camión minero) en `src/modelos-civiles-ciudad.ts`
(ver `perfil()` ~línea 1585, `ruedaReal()` ~línea 1624 y los constructores de tractor/cosechadora/camión minero). ESE es el
listón: siluetas fieles, perfiles extruidos con bisel y normales suaves, piezas de revolución, texturas de lienzo con semilla
fija (paneles, remaches, desgaste, barro), oclusión en color de vértice, pintura con barniz suave, detalles pequeños que
identifican el modelo. Nada de cajas lisas.

## Países (aprox. los 30 más activos militarmente; ranking orientativo tipo Global Firepower, no exacto)
EE. UU., Rusia, China, India, Corea del Sur, Reino Unido, Francia, Japón, Turquía, Italia, Brasil, Pakistán, Indonesia,
Alemania, Israel, Irán, España, Australia, Egipto, Ucrania, Polonia, Taiwán, Vietnam, Arabia Saudita, Tailandia, Argelia,
Suecia, Canadá, Singapur, Corea del Norte. El usuario nombró expresamente: Irán, China, EE. UU., Alemania, Japón, Corea del
Sur, Corea del Norte, Arabia Saudita, Israel (prioridad máxima).

## API del archivo que entregas (TypeScript, archivo NUEVO propio; no edites otros archivos de src/)
```ts
export type Arma = {
  nombre: string;            // nombre en pantalla en español, p. ej. «J-20 (caza furtivo)»
  tipo: 'avion' | 'helicoptero' | 'blindado' | 'buque' | 'submarino' | 'misil' | 'defensa' | 'lanzador';
  origen: string;            // ISO-3 del país que lo fabrica (USA, CHN, RUS…)
  paises: string[];          // ISO-3 de quien lo usa (incluye importadores: F-15 → USA, SAU, ISR, JPN, KOR, QAT…)
  metros: [number, number, number];  // largo, ancho/envergadura, alto reales
  crear: (pais?: string) => THREE.Group;  // pais ISO-3: esquema de pintura e insignia de ESE país
};
export const ARMAS_<FAMILIA>: Record<string, Arma> = { 'j-20': {...}, ... };
```
- Ejes como `modelos-reales.ts`: x = derecha, y = proa/adelante, z = arriba; construido en metros y normalizado a largo 1
  (guarda los metros en `userData.metros`). Aviones con `userData.vuela = true`; buques con `userData.naval = true` y
  `{manga, proa, popa}` como en modelos-reales.
- `crear(pais)`: el modelo es el mismo; cambian camuflaje/pintura (p. ej. F-16 israelí desierto, turco gris) e insignias
  pequeñas y discretas (escarapela, bandera de popa, número de casco). Insignias genéricas por colores (no escudos
  detallados). Sin logotipos de fabricantes.
- Materiales nuevos por pieza (como `nueva()` en modelos-reales) para poder fundir cada instancia; geometrías y texturas
  compartidas (memo). Presupuesto orientativo: 2–12 k triángulos por pieza.

## Banco de pruebas e imágenes
- Crea `scripts/arsenal-<familia>/` (index.html + main.ts + capturar.mjs), servido con `npx vite --port <tu puerto> --strictPort`
  desde tu worktree. Luz: PMREM RoomEnvironment, NeutralToneMapping o ACES, sol cálido con sombras, relleno frío, contraluz.
  Suelo de atlas beis (#D3C9B5) o mar (#A9C2CC) según el tipo.
- Imágenes en `docs/img/arsenal-<familia>.jpg` (hoja con todas las piezas, rótulo en español: modelo + país de origen) y
  `docs/img/arsenal-<familia>-detalle-*.jpg` (2–4 primeros planos de las más emblemáticas). Míralas tú con ojo crítico y
  repite hasta que estén al nivel de los vehículos de referencia.
- Headless Chromium: /opt/pw-browsers/chromium con playwright-core (node_modules), args
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']. Sin GPU.

## Reglas
- Trabaja SOLO en tu worktree; no hagas push; nunca uses pkill/killall (puede matar tu propia shell); el servidor del puerto
  5174 es de otros: no lo pares. Mata solo los PID que lanzaste tú.
- `npx tsc --noEmit -p .` y `npm run build` deben pasar. No hagas commit de dist/.
- Medidas reales: da fuente o marca la incertidumbre en un comentario. No inventes cifras como si fueran exactas.
- Commit en español, comentarios en el estilo del repo, terminando con:
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01X7ngWhTgCHWH4KjAfksNdX
- Informe final (español, conciso): tabla de piezas (clave, nombre, origen, usuarios, metros, triángulos, incertidumbre),
  rutas de imágenes, hash del commit.

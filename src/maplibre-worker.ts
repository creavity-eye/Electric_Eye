// MapLibre 6 carga sus datos (teselas, GeoJSON) en un worker aparte. Vite lo empaqueta como módulo y aquí se le dice
// a MapLibre dónde está. Se importa antes de crear cualquier mapa (editor y render en segundo plano).
import {setWorkerUrl} from 'maplibre-gl';
import url from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

setWorkerUrl(url);

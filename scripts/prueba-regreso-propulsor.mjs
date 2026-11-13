// Regreso del Super Heavy en TODO lanzamiento de Starship (queja del 10-11, «Necoclí → ISS»: el propulsor volvía fuera
// de cuadro). Sin navegador: servidor/regreso-propulsor.mjs con los planes de cámara que escribe el chat.
//  1) Plan que solo sigue a la nave (el de la queja), con y sin órbita, desde Necoclí, Starbase y Cabo, ES y EN: tras la
//     corrección se ve el encendido de vuelta, el de aterrizaje y la captura en la torre, y antes del corte al espacio.
//  2) Idempotente: una segunda pasada no añade nada; un plan que ya lo enseña no se toca.
//  3) Amerizaje del propulsor (regreso: "amerizaje"): se sigue al propulsor hasta el mar; sin separación o sin regreso,
//     u otro cohete (vehiculo), no se añade nada.
//  4) La cámara sigue ordenada, sin tomas en el mismo instante, y el plan del chat vuelve tras cada inserción.
//  5) La receta de la plantilla del chat «carga-estacion» y la guía del conector piden el regreso del propulsor.
// Uso: node scripts/prueba-regreso-propulsor.mjs
import {readFileSync} from 'node:fs';
import {DISOLVER_ESPACIO, HUECO_MINIMO_ESPACIO, momentosRegreso, planMision, PRELUDIO_ESPACIO, regresoPropulsorVisible, regresosDe, veoPropulsor} from '../servidor/regreso-propulsor.mjs';

let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };
const SITIOS = {necocli: [-76.79, 8.445], starbase: [-97.157, 25.997], cabo: [-80.604, 28.608]};
// Plan de la queja: despegue en primer plano, luego la nave (seguimiento y mapa) hasta el SECO.
const planNave = (origen) => [
  {id: 'a', t: 0, centro: origen, zoom: 12.3, rumbo: -20, inclinacion: 45, seguir: 'starship', curva: 'lineal', vuelo: false},
  {id: 'b', t: 7, centro: origen, zoom: 12.4, rumbo: -10, inclinacion: 45, seguir: 'starship', curva: 'lineal', vuelo: false},
  {id: 'c', t: 7.01, centro: [origen[0] + 0.3, origen[1]], zoom: 8.2, rumbo: 0, inclinacion: 50, curva: 'lineal', vuelo: false, corte: true},
  {id: 'd', t: 13, centro: [origen[0] + 0.3, origen[1]], zoom: 8.4, rumbo: 6, inclinacion: 50, curva: 'lineal', vuelo: false},
  {id: 'e', t: 13.01, centro: origen, zoom: 11.9, rumbo: 40, inclinacion: 60, seguir: 'starship', curva: 'lineal', vuelo: false, corte: true},
  {id: 'f', t: 36, centro: origen, zoom: 11.9, rumbo: 80, inclinacion: 60, seguir: 'starship', curva: 'lineal', vuelo: false},
];
const proyecto = ({origen, orbita = true, regreso = 'torre', fases, vehiculo, idioma = 'es'}) => ({duracion: 66, opciones: {idioma},
  camara: planNave(origen),
  elementos: [{id: 'lz', tipo: 'ataque', modo: 'lanzamiento', origen, desde: 0.5, regreso, sitio: {rumbo: 20},
    ...(orbita ? {orbita: {objetivo: 'iss', duracion: 30}} : {}), ...(fases ? {fases} : {}), ...(vehiculo ? {vehiculo} : {})}]});

const comprobarOrden = (cam, quién) => {
  for (let i = 1; i < cam.length; i++) {
    if (!(cam[i].t > cam[i - 1].t)) mal(`${quién}: tomas desordenadas o repetidas en ${cam[i - 1].t} y ${cam[i].t} s`);
  }
};

// 1) y 2) y 4)
for (const [sitio, origen] of Object.entries(SITIOS)) {
  for (const orbita of [true, false]) {
    for (const idioma of ['es', 'en']) {
      const quién = `${sitio}${orbita ? ' → ISS' : ''} (${idioma})`;
      const p = proyecto({origen, orbita, idioma});
      const [r] = regresosDe(p);
      if (!r) { mal(`${quién}: no reconoce el regreso del propulsor`); continue; }
      const antes = momentosRegreso(r).filter((m) => !veoPropulsor(p.camara, m.t, r, {torre: m.torre}));
      if (antes.length !== 3) mal(`${quién}: el plan de la queja ya debería dejar fuera los 3 momentos (fuera: ${antes.length})`);
      const {camara, notas} = regresoPropulsorVisible(p, {en: idioma === 'en'});
      for (const m of momentosRegreso(r)) {
        if (!veoPropulsor(camara, m.t, r, {torre: m.torre})) mal(`${quién}: «${m.id}» sigue fuera de cámara en ${m.t.toFixed(1)} s`);
        if (m.t > r.espacio) mal(`${quién}: «${m.id}» (${m.t.toFixed(1)} s) cae después del corte al espacio (${r.espacio} s)`);
      }
      if (notas.length !== 3) mal(`${quién}: esperaba 3 notas, hay ${notas.length}`);
      const otro = idioma === 'en' ? /[áéíóúñ]|propulsor|plano/i : /\b(shot|booster|burn|added)\b/i;
      if (notas.some((n) => otro.test(n.replace(/Super Heavy/g, '')))) mal(`${quién}: notas en el otro idioma: ${notas.join(' | ')}`);
      comprobarOrden(camara, quién);
      // Con la subida al espacio a menos de HUECO_MINIMO_ESPACIO s de la captura, la toma de la torre sigue hasta acabar el
      // fundido: ningún corte entre la captura y el espacio (12-11: 1,4 s de plano general a z12 = fogonazo de mapa).
      if (orbita) {
        const cortes = camara.filter((k) => k.corte && k.t > r.captura && k.t < r.espacio + DISOLVER_ESPACIO);
        if (r.espacio - (r.captura + 2.6) < HUECO_MINIMO_ESPACIO && cortes.length) {
          mal(`${quién}: corte de plano en ${cortes.map((k) => k.t).join(', ')} s entre la captura y el fin del fundido al espacio`);
        }
        const enFundido = camara.filter((k) => k.t <= r.espacio + 1).at(-1);
        if (!(enFundido?.zoom >= 16)) mal(`${quién}: durante el fundido al espacio el mapa no sigue en la torre (zoom ${enFundido?.zoom})`);
      }
      const otra = regresoPropulsorVisible({...p, camara});
      if (otra.notas.length) mal(`${quién}: no es idempotente (${otra.notas.join(' | ')})`);
    }
  }
}

// Un plan que ya enseña el regreso no se toca (plantilla de casos.mjs con seguimiento del propulsor y la torre).
{
  const o = SITIOS.starbase;
  const p = proyecto({origen: o, orbita: false});
  p.camara = [
    {id: 'a', t: 0, centro: o, zoom: 12.3, rumbo: 0, inclinacion: 45, seguir: 'starship'},
    {id: 'b', t: 18.5, centro: o, zoom: 11.8, rumbo: 70, inclinacion: 58, seguir: 'propulsor', corte: true},
    {id: 'c', t: 29.9, centro: o, zoom: 11.8, rumbo: 90, inclinacion: 58, seguir: 'propulsor'},
    {id: 'd', t: 29.91, centro: o, zoom: 17.2, rumbo: 20, inclinacion: 52, corte: true},
    {id: 'e', t: 35, centro: o, zoom: 17.3, rumbo: 30, inclinacion: 52},
  ];
  const r = regresoPropulsorVisible(p);
  if (r.notas.length || r.camara.length !== p.camara.length) mal(`plan que ya enseña el regreso: lo cambió (${r.notas.join(' | ')})`);
}
// 3) Amerizaje, sin regreso, otro cohete, cámara vacía.
{
  const p = proyecto({origen: SITIOS.cabo, orbita: false, regreso: 'amerizaje'});
  const {camara} = regresoPropulsorVisible(p);
  const [r] = regresosDe(p);
  if (r.torre) mal('amerizaje: lo trata como captura en la torre');
  for (const m of momentosRegreso(r)) if (!veoPropulsor(camara, m.t, r, {torre: m.torre})) mal(`amerizaje: «${m.id}» fuera de cámara`);
  for (const [qué, x] of [['sin regreso', proyecto({origen: SITIOS.cabo, fases: ['despegue', 'maxq', 'separacion', 'orbita']})],
    ['sin separación', proyecto({origen: SITIOS.cabo, fases: ['despegue', 'maxq', 'regreso']})],
    ['otro cohete', proyecto({origen: SITIOS.cabo, vehiculo: 'falcon-9'})],
    ['cámara vacía', {...proyecto({origen: SITIOS.cabo}), camara: []}]]) {
    if (regresoPropulsorVisible(x).notas.length) mal(`${qué}: añadió planos del propulsor`);
  }
}
// planMision del servidor = el del editor (src/mision-starship.ts, TIEMPOS_MISION).
{
  const src = readFileSync(new URL('../src/mision-starship.ts', import.meta.url), 'utf8');
  const m = src.match(/TIEMPOS_MISION: Record<FaseMision, number> = \{\s*([^}]*)\}/);
  const editor = Object.fromEntries(m[1].split(',').map((x) => x.split(':').map((y) => y.trim())).filter((x) => x[0]).map(([k, v]) => [k, Number(v)]));
  const srv = planMision().en;
  const margen = Number(src.match(/MARGEN_CAPTURA = ([\d.]+)/)[1]);
  // La órbita se retrasa hasta ver la captura entera (MARGEN_CAPTURA), igual en los dos lados.
  if ('orbita' in editor && 'regreso' in editor) editor.orbita = Math.max(editor.orbita, editor.regreso + margen);
  // Y las fases siguientes guardan el orden con 1,5 s de margen (planMision), igual en los dos lados.
  let previo = -Infinity;
  for (const k of ['despegue', 'maxq', 'separacion', 'regreso', 'orbita', 'reingreso', 'amerizaje']) {
    if (!(k in editor)) continue;
    editor[k] = Math.max(editor[k], previo + 1.5);
    previo = editor[k];
  }
  for (const [k, v] of Object.entries(editor)) if (Math.abs(srv[k] - v) > 1e-9) mal(`planMision: ${k} ${srv[k]} en el servidor y ${v} en el editor`);
}
// La subida al espacio del editor dura lo mismo que la que reserva el servidor.
{
  const src = readFileSync(new URL('../src/orbita-acople.ts', import.meta.url), 'utf8');
  const v = Number(src.match(/PRELUDIO_ESPACIO = ([\d.]+)/)?.[1]);
  if (v !== PRELUDIO_ESPACIO) mal(`PRELUDIO_ESPACIO: ${v} en el editor y ${PRELUDIO_ESPACIO} en el servidor`);
  const dis = Number(src.match(/DISOLVER_ESPACIO = ([\d.]+)/)?.[1]);
  if (dis !== DISOLVER_ESPACIO) mal(`DISOLVER_ESPACIO: ${dis} en el editor y ${DISOLVER_ESPACIO} en el servidor`);
}
// 5) Recetas.
{
  const pl = JSON.parse(readFileSync(new URL('../public/plantillas-chat.json', import.meta.url), 'utf8'));
  const lista = Array.isArray(pl) ? pl : pl.plantillas ?? Object.values(pl);
  for (const x of lista.filter((q) => /starship/i.test(JSON.stringify(q.receta ?? '')))) {
    if (!/captura|palillos/i.test(JSON.stringify(x.receta))) mal(`plantilla del chat «${x.id}»: la receta no pide la captura del Super Heavy`);
  }
}
console.log(fallos ? `${fallos} fallos` : 'Regreso del Super Heavy: visible en todo lanzamiento de Starship (ES/EN), idempotente');
process.exit(fallos ? 1 : 0);

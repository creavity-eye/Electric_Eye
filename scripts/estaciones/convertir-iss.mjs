#!/usr/bin/env node
// Convierte el modelo oficial de NASA de la ISS («International Space Station (ISS) (D) (IGOAL)», NASA 3D Resources,
// github.com/nasa/NASA-3D-Resources, 96 MB, 2,55 M triángulos, Draco) en public/modelos/iss.glb (13,6 MB):
//  · los datos del CAD vienen en pulgadas; la raíz SSREF_IGOAL los escalaba con −0,00258 en x, y, z (una inversión: espejo).
//    Aquí 0,0254 (metros) y un giro de 180° sobre x: +x avance, +y cenit, +z estribor (glTF, y arriba);
//  · paneles a beta 0 (cada articulación beta gira 90° sobre el eje del ala), como en la medida de NASA de punta a punta;
//  · piezas sueltas < 0,3 m de diagonal fuera (tornillería, asas, rótulos: invisibles a escala de mapa), simplificación
//    soldando solo por posición (las costuras del CAD impedían colapsar), normales con pliegue de 35°, texturas WebP 512 px
//    y compresión meshopt (el editor la lee con MeshoptDecoder).
// Dependencias (no están en package.json, solo hacen falta para regenerar): npm i @gltf-transform/core
//   @gltf-transform/extensions @gltf-transform/functions meshoptimizer draco3dgltf sharp
// Uso: node scripts/estaciones/convertir-iss.mjs "<ISS (D) (IGOAL).glb>" public/modelos/iss.glb 0.3 0.01 512 0.3
//   (proporción de simplificación, error, lado de textura, diagonal mínima de pieza en m)
// Simplificación con soldadura solo por posición (las costuras de normales/UV del CAD impedían colapsar) y normales
// recalculadas con ángulo de pliegue (aristas duras > 35°, superficies curvas suaves).
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {dedup, prune, textureCompress, meshopt, getBounds, unweld} from '@gltf-transform/functions';
import {MeshoptSimplifier, MeshoptEncoder} from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';
const [,, ent, sal, ratio='0.25', err='0.002', tex='512', islaMin='0'] = process.argv;
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'draco3d.decoder': await draco3d.createDecoderModule(), 'meshopt.encoder': MeshoptEncoder});
const doc = await io.read(ent);
const root = doc.getRoot();
for (const e of root.listExtensionsUsed()) if (e.extensionName==='KHR_draco_mesh_compression') e.dispose();
root.listNodes().find(n=>n.getName()==='SSREF_IGOAL').setScale([0.0254,0.0254,0.0254]).setRotation([1,0,0,0]); // pulgadas→m, sin espejo; +x avance, +y cenit, +z estribor
// Paneles a beta 0 (como en la medida de NASA de 108,5–109 m de punta a punta): cada articulación beta gira 90° sobre el
// eje largo del ala (x del mundo). El modelo de NASA los trae de canto.
const mulQ=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
if (process.env.BETA0 !== 'no') for (const n of root.listNodes().filter(n=>/BETA_ROT/.test(n.getName()))) {
  const W=n.getWorldMatrix(); const cols=[[W[0],W[1],W[2]],[W[4],W[5],W[6]],[W[8],W[9],W[10]]].map(c=>{const l=Math.hypot(...c);return c.map(x=>x/l);});
  // eje x del mundo en el marco local del nodo: R^T · (1,0,0)
  const a=[cols[0][0],cols[1][0],cols[2][0]]; const h=Math.SQRT1_2; const qa=[a[0]*h,a[1]*h,a[2]*h,h];
  n.setRotation(mulQ(n.getRotation(),qa));
}
await doc.transform(dedup(), prune());
const COS = Math.cos(35*Math.PI/180);
let antes=0, despues=0;
for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) {
  if (p.getMode() !== 4) continue;
  const pos = p.getAttribute('POSITION'); const n = pos.getCount();
  const P = pos.getArray(); const uvA = p.getAttribute('TEXCOORD_0');
  let I = p.getIndices()?.getArray(); if (!I) { I = new Uint32Array(n); for (let i=0;i<n;i++) I[i]=i; }
  antes += I.length/3;
  // soldar por posición
  const mapa = new Map(), rep = new Uint32Array(n);
  const v=[0,0,0];
  for (let i=0;i<n;i++){ pos.getElement(i,v); const k=v.map(x=>Math.round(x*1e3)).join(','); let r=mapa.get(k); if(r===undefined){r=i;mapa.set(k,r);} rep[i]=r; }
  const Iw = new Uint32Array(I.length); for (let i=0;i<I.length;i++) Iw[i]=rep[I[i]];
  const pf = new Float32Array(n*3); for (let i=0;i<n;i++){pos.getElement(i,v); pf.set(v,i*3);}
  let Iw2;
  // islas (piezas sueltas) menores que islaMin m de diagonal: tornillería y rótulos invisibles a escala de mapa
  const nodo = root.listNodes().find(x=>x.getMesh()===mesh); const W = nodo? nodo.getWorldMatrix():[1,0,0,0,0,1,0,0,0,0,1];
  const esc = Math.hypot(W[0],W[1],W[2]);
  if (+islaMin>0){ const par=new Int32Array(n).map((_,i)=>i); const f=(x)=>{while(par[x]!==x){par[x]=par[par[x]];x=par[x];}return x;};
    for(let i=0;i<Iw.length;i+=3){const a=f(Iw[i]),b=f(Iw[i+1]),c=f(Iw[i+2]); par[b]=a; par[f(c)]=a;}
    const bb=new Map(); for(let i=0;i<n;i++){ if(rep[i]!==i) continue; const r=f(i); let B=bb.get(r); if(!B) bb.set(r,B=[1e9,1e9,1e9,-1e9,-1e9,-1e9]); for(let k=0;k<3;k++){B[k]=Math.min(B[k],pf[3*i+k]);B[k+3]=Math.max(B[k+3],pf[3*i+k]);} }
    const J=[]; for(let i=0;i<Iw.length;i+=3){const B=bb.get(f(Iw[i])); if(Math.hypot(B[3]-B[0],B[4]-B[1],B[5]-B[2])*esc>=+islaMin) J.push(Iw[i],Iw[i+1],Iw[i+2]);}
    Iw2 = Uint32Array.from(J); } else Iw2 = Iw;
  const objetivo = Math.max(3, Math.floor(Iw2.length*(+ratio)/3)*3);
  let [Is] = Iw2.length ? MeshoptSimplifier.simplify(Iw2, pf, 3, Math.min(objetivo, Iw2.length), +err, []) : [new Uint32Array(0)];
  // quitar degenerados
  const T=[]; for(let i=0;i<Is.length;i+=3){const a=Is[i],b=Is[i+1],c=Is[i+2]; if(a!==b&&b!==c&&a!==c) T.push(a,b,c);}
  despues += T.length/3;
  // geometría sin índices con normales de pliegue
  const nt=T.length/3, NP=new Float32Array(nt*9), NN=new Float32Array(nt*9), NU= uvA? new Float32Array(nt*6):null;
  const fn=new Float32Array(nt*3); const u=[0,0];
  for(let t=0;t<nt;t++){ const q=[0,1,2].map(j=>[pf[T[3*t+j]*3],pf[T[3*t+j]*3+1],pf[T[3*t+j]*3+2]]);
    const e1=q[1].map((x,i)=>x-q[0][i]), e2=q[2].map((x,i)=>x-q[0][i]); let c=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]];
    const l=Math.hypot(...c)||1; c=c.map(x=>x/l); fn.set(c,3*t);
    for(let j=0;j<3;j++){ NP.set(q[j],9*t+3*j); if(NU){uvA.getElement(T[3*t+j],u); NU.set(u,6*t+2*j);} } }
  // agrupar esquinas por vértice soldado
  const esquinas=new Map(); for(let t=0;t<nt;t++) for(let j=0;j<3;j++){const k=T[3*t+j]; let L=esquinas.get(k); if(!L) esquinas.set(k,L=[]); L.push(t);}
  for(let t=0;t<nt;t++) for(let j=0;j<3;j++){ const k=T[3*t+j]; const f=[fn[3*t],fn[3*t+1],fn[3*t+2]]; let s=[0,0,0];
    for(const o of esquinas.get(k)){const g=[fn[3*o],fn[3*o+1],fn[3*o+2]]; if(f[0]*g[0]+f[1]*g[1]+f[2]*g[2]>=COS){s[0]+=g[0];s[1]+=g[1];s[2]+=g[2];}}
    const l=Math.hypot(...s)||1; NN.set([s[0]/l,s[1]/l,s[2]/l],9*t+3*j); }
  const nuevo=(arr,tipo)=>doc.createAccessor().setType(tipo).setArray(arr).setBuffer(pos.getBuffer());
  for (const s of p.listSemantics()) p.setAttribute(s, null);
  p.setIndices(null);
  p.setAttribute('POSITION', nuevo(NP,'VEC3')); p.setAttribute('NORMAL', nuevo(NN,'VEC3')); if(NU) p.setAttribute('TEXCOORD_0', nuevo(NU,'VEC2'));
}
const {weld} = await import('@gltf-transform/functions');
await doc.transform(prune(), weld(), textureCompress({encoder: sharp, targetFormat:'webp', resize:[+tex,+tex], quality:80}), prune(), meshopt({encoder: MeshoptEncoder, level:(process.env.NIVEL||'high')}));
const b = getBounds(root.listScenes()[0]);
console.log('tris', antes, '->', despues, 'size m', b.max.map((v,i)=>(v-b.min[i]).toFixed(2)), 'min', b.min.map(v=>v.toFixed(2)));
await io.write(sal, doc);

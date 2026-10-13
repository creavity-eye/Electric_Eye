// Filtrado trilineal para las texturas del mapa. MapLibre dibuja las teselas raster (el relieve) con
// LINEAR_MIPMAP_NEAREST: al alejarse en una vista inclinada salta de un nivel de detalle al siguiente sin
// mezcla, y con la cámara en movimiento esos saltos se ven como un grano que "hierve" en la tierra del fondo.
// Con LINEAR_MIPMAP_LINEAR los niveles se funden y el relieve lejano queda quieto.
const NEAREST = 0x2701; // LINEAR_MIPMAP_NEAREST
const LINEAR = 0x2703; // LINEAR_MIPMAP_LINEAR
const MIN_FILTER = 0x2801; // TEXTURE_MIN_FILTER

// ?trilineal=0 lo desactiva (solo para comparar en pruebas).
const q = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
const activo = !q || (q.get('trilineal') !== '0' && q.get('antes') !== '1');
for (const Ctx of activo ? [globalThis.WebGL2RenderingContext, globalThis.WebGLRenderingContext] : []) {
  if (!Ctx) continue;
  const original = Ctx.prototype.texParameteri;
  if ((original as {trilineal?: boolean}).trilineal) continue;
  const parche = function (this: WebGLRenderingContext, target: number, pname: number, param: number) {
    return original.call(this, target, pname, pname === MIN_FILTER && param === NEAREST ? LINEAR : param);
  };
  (parche as {trilineal?: boolean}).trilineal = true;
  Ctx.prototype.texParameteri = parche;
}

export {};

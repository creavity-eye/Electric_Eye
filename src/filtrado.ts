// Filtrado trilineal para las texturas del mapa. MapLibre dibuja las teselas raster (el relieve) con
// LINEAR_MIPMAP_NEAREST: al alejarse en una vista inclinada salta de un nivel de detalle al siguiente sin
// mezcla, y con la cámara en movimiento esos saltos se ven como un grano que "hierve" en la tierra del fondo.
// Con LINEAR_MIPMAP_LINEAR los niveles se funden y el relieve lejano queda quieto.
const NEAREST = 0x2701; // LINEAR_MIPMAP_NEAREST
const LINEAR = 0x2703; // LINEAR_MIPMAP_LINEAR
const MIN_FILTER = 0x2801; // TEXTURE_MIN_FILTER

// Anisotropía máxima (12-11, «calidad al techo»): toda textura con mipmaps (teselas raster, foto de satélite, relieve,
// agua) se muestrea además con EXT_texture_filter_anisotropic al máximo de la tarjeta (16× en una RTX). MapLibre solo
// la ponía en las teselas raster con la cámara a más de 20° y dejaba borroso el suelo inclinado justo por debajo, y no la
// ponía en otras texturas. ?anisotropia=0 la quita (solo para comparar en pruebas).
const ANISO = 0x84fe; // TEXTURE_MAX_ANISOTROPY_EXT
const ANISO_MAX = 0x84ff; // MAX_TEXTURE_MAX_ANISOTROPY_EXT
const MIPMAP = new Set([0x2700, 0x2701, 0x2702, 0x2703]);
const maximos = new WeakMap<object, number>();
const anisoMax = (gl: WebGLRenderingContext) => {
  let m = maximos.get(gl);
  if (m == null) {
    m = gl.getExtension('EXT_texture_filter_anisotropic') ? Number(gl.getParameter(ANISO_MAX)) || 0 : 0;
    maximos.set(gl, m);
  }
  return m;
};
/** Anisotropía que se aplica en este contexto (0 si la tarjeta no la tiene o está apagada). */
export const anisotropiaDe = (gl: WebGLRenderingContext) => (anisotropiaActiva ? anisoMax(gl) : 0);

// ?trilineal=0 lo desactiva (solo para comparar en pruebas).
const q = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
const activo = !q || (q.get('trilineal') !== '0' && q.get('antes') !== '1');
const anisotropiaActiva = !q || (q.get('anisotropia') !== '0' && q.get('antes') !== '1');
for (const Ctx of activo || anisotropiaActiva ? [globalThis.WebGL2RenderingContext, globalThis.WebGLRenderingContext] : []) {
  if (!Ctx) continue;
  const original = Ctx.prototype.texParameteri;
  if ((original as {trilineal?: boolean}).trilineal) continue;
  const parche = function (this: WebGLRenderingContext, target: number, pname: number, param: number) {
    const r = original.call(this, target, pname, pname === MIN_FILTER && param === NEAREST && activo ? LINEAR : param);
    if (pname === MIN_FILTER && MIPMAP.has(param) && anisotropiaActiva) {
      const m = anisoMax(this);
      if (m > 1) this.texParameterf(target, ANISO, m);
    }
    return r;
  };
  (parche as {trilineal?: boolean}).trilineal = true;
  Ctx.prototype.texParameteri = parche;
}

export {};

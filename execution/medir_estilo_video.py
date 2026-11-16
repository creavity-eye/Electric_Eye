#!/usr/bin/env python3
"""Mide variables de fotografía en hojas de contacto (6x5, 1 fps) o imágenes sueltas.
Uso: python3 execution/medir_estilo_video.py <slug> [--tramos tramos.json] [--imagenes a.jpg b.jpg ...]
Por fotograma: luminancia media (0-1), contraste (p95-p5 de luminancia), R/B medio (temperatura aprox.: >1 cálido),
saturación HSV media, fracción de sombra (lum < 0,15), fracción quemada (lum > 0,97), R/B de luces (p90+) y de sombras (p10-), nitidez centro/bordes (varianza del laplaciano;
>1,5 = profundidad de campo corta). Salida: referencias/videos/<slug>/medidas.json y resumen por tramo."""
import json, sys, glob
from pathlib import Path
import numpy as np
from PIL import Image

def lap_var(g):
    l = -4*g[1:-1,1:-1] + g[:-2,1:-1] + g[2:,1:-1] + g[1:-1,:-2] + g[1:-1,2:]
    return float(l.var())

def medir(im):
    a = np.asarray(im.convert('RGB'), dtype=np.float32) / 255
    r, g, b = a[...,0], a[...,1], a[...,2]
    lum = 0.2126*r + 0.7152*g + 0.0722*b
    mx, mn = a.max(-1), a.min(-1)
    sat = np.where(mx > 0, (mx-mn)/np.maximum(mx,1e-6), 0)
    h, w = lum.shape
    c = lum[h//4:3*h//4, w//4:3*w//4]
    borde = np.concatenate([lum[:h//6].ravel(), lum[-h//6:].ravel()]).reshape(-1, w) if h >= 12 else lum
    vc, vb = lap_var(c), lap_var(borde)
    return dict(lum=float(lum.mean()), contraste=float(np.percentile(lum,95)-np.percentile(lum,5)),
                rb=float((r.mean()+1e-3)/(b.mean()+1e-3)), sat=float(sat.mean()),
                sombra=float((lum < 0.15).mean()), quemado=float((lum > 0.97).mean()),
                rb_luces=float((r[lum >= np.percentile(lum, 90)].mean()+1e-3)/(b[lum >= np.percentile(lum, 90)].mean()+1e-3)),
                rb_sombras=float((r[lum <= np.percentile(lum, 10)].mean()+1e-3)/(b[lum <= np.percentile(lum, 10)].mean()+1e-3)), dof=float((vc+1e-6)/(vb+1e-6)),
                # Profundidad (perspectiva aérea): luminancia del tercio de arriba menos la del de abajo (AI Telly aéreo 0,15–0,44)
                # y contraste local (desviación en bloques de 16 px) arriba / abajo (< 1 = el fondo se funde en el aire).
                prof_lum=float(lum[:h//3].mean() - lum[-h//3:].mean()), prof_contraste=prof_c(lum),
                # Saturación del 10 % más saturado (colores de neón, mar de tinta) y viñeta (esquinas / centro).
                sat_p90=float(np.percentile(sat, 90)),
                vineta=float(np.concatenate([lum[:h//8, :w//8].ravel(), lum[:h//8, -w//8:].ravel(), lum[-h//8:, :w//8].ravel(), lum[-h//8:, -w//8:].ravel()]).mean() / max(1e-4, lum[h//3:2*h//3, w//3:2*w//3].mean())))

def prof_c(lum, B=16):
    h, w = lum.shape
    if h < 3*B: return 1.0
    bl = lum[:h//B*B, :w//B*B].reshape(h//B, B, w//B, B).std(axis=(1, 3))
    n = bl.shape[0]//3
    return float(bl[:n].mean() / max(1e-4, bl[-n:].mean()))

def fotogramas_hoja(p):
    im = Image.open(p); W, H = im.size; tw, th = W//6, H//5
    for k in range(30):
        x, y = (k%6)*tw, (k//6)*th
        yield k, im.crop((x+4, y+4, x+tw-4, y+th-4))

def main():
    slug = sys.argv[1]; base = Path('referencias/videos')/slug
    if '--imagenes' in sys.argv:
        out = {p: medir(Image.open(p).resize((640, 360))) for p in sys.argv[sys.argv.index('--imagenes')+1:]}
        print(json.dumps(out, indent=1)); return
    filas = []
    for p in sorted(glob.glob(str(base/'hojas/hoja-*.jpg'))):
        n = int(Path(p).stem.split('-')[1])
        for k, im in fotogramas_hoja(p):
            m = medir(im); m['t'] = (n-1)*30 + k
            if m['lum'] > 0.02: filas.append(m)
    tramos = json.loads(Path(sys.argv[sys.argv.index('--tramos')+1]).read_text(encoding='utf-8')) if '--tramos' in sys.argv else {'todo': [0, 1e9]}
    res = {}
    for nombre, (a, b) in tramos.items():
        sel = [f for f in filas if a <= f['t'] < b]
        if sel:
            res[nombre] = {k: [round(float(np.percentile([f[k] for f in sel], q)), 3) for q in (25, 50, 75)]
                           for k in ('lum','contraste','rb','sat','sombra','dof')} | {'n': len(sel)}
    (base/'medidas.json').write_text(json.dumps({'tramos': res, 'fotogramas': filas}, indent=0), encoding='utf-8')
    for k, v in res.items(): print(k, v)

if __name__ == '__main__':
    main()

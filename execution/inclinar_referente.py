#!/usr/bin/env python3
"""Referente en la geometría del fotograma (14-11, barrido verde): proyecta una imagen plana (plano impreso, ortofoto,
satélite cenital) como la vería la cámara de MapLibre con inclinación `pitch` (campo vertical 36,87°), a 960×540, para
medirla con los MISMOS detectores que el fotograma inclinado (regla 10: juez absoluto en la misma geometría).
Uso: python3 execution/inclinar_referente.py entrada salida [pitch=45] [escala=1 (menor = más cerca)]"""
import sys, math
import numpy as np
from PIL import Image
src = np.asarray(Image.open(sys.argv[1]).convert('RGB'), dtype=np.float32)
pitch = math.radians(float(sys.argv[3]) if len(sys.argv) > 3 else 45)
esc = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
H, W = 540, 960
fov = math.radians(36.87)
f = (H / 2) / math.tan(fov / 2)
v, u = np.mgrid[0:H, 0:W].astype(np.float32)
x = (u - W / 2) / f
y = -(v - H / 2) / f  # arriba positivo
# cámara a altura 1 mirando con ángulo pitch desde la vertical; rayo en coordenadas de cámara (x, y, -1)
cp, sp = math.cos(pitch), math.sin(pitch)
# dirección en mundo: eje adelante (suelo) Yw, arriba Zw
dz = -cp + y * sp     # componente vertical
dy = sp + y * cp      # adelante
dx = x
t = 1.0 / np.maximum(-dz, 1e-3)
X, Y = dx * t, dy * t
# centro del cuadro (y=0) cae en Y = tan(pitch): ahí se ancla el centro de la imagen origen; 1 unidad = W/2 px origen/escala
sh, sw = src.shape[:2]
k = (sw / 2) / (math.tan(fov / 2) * W / H) * esc / (1 / cp)
px = sw / 2 + X * k
py = sh / 2 - (Y - math.tan(pitch)) * k
ok = (px >= 0) & (px < sw - 1) & (py >= 0) & (py < sh - 1) & (dz < 0)
px = np.clip(px, 0, sw - 1.001); py = np.clip(py, 0, sh - 1.001)
x0, y0 = px.astype(int), py.astype(int); fx, fy = (px - x0)[..., None], (py - y0)[..., None]
out = (src[y0, x0] * (1 - fx) * (1 - fy) + src[y0, x0 + 1] * fx * (1 - fy) + src[y0 + 1, x0] * (1 - fx) * fy + src[y0 + 1, x0 + 1] * fx * fy)
out[~ok] = src.mean((0, 1))
Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(sys.argv[2], quality=92)

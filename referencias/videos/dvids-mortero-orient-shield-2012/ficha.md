# Referencia: Orient Shield 2012 B-roll (DVIDS 159872)
- Duración: 138 s · 720×406 (copia de 800 kb/s de DVIDS) · fotogramas extraídos: 138 (1/s, en .tmp) · cortes de plano: 24
- Fuente: DVIDS, https://www.dvidshub.net/video/159872/orient-shield-2012 (VIRIN 121031-A-EY302-002, SGT Daniel K. Johnson,
  U.S. Army, 31-10-2012). Licencia: dominio público (obra del Gobierno de EE. UU.; DVIDS la marca «PUBLIC DOMAIN»; también en
  Wikimedia Commons como «L16 81mm mortar fired by JGSDF soldiers during Orient Shield 2012»).

## Plano a plano (lo que importa al humo)
- t10–13: mortero L16 de 81 mm disparando en el campo de Aibano. t11–12: la nube del disparo sale de la boca y del suelo
  junto al tubo, gris clara, y se apoya en la tierra sin ningún borde: su base se aclara hasta dejar ver la tierra y se
  ensancha a ras de suelo (el viento la tumba hacia la izquierda). t13: ya es un velo que deja ver la hierba de detrás.

## Qué aplicar en Electric Eye
- La base de una nube de polvo o de disparo no tiene borde recto contra el suelo: se funde en un degradado irregular
  (src/particulas-suaves.ts). Medido: `execution/detector_bache.py contacto_recto(lados=1)` = 0,18 en t12
  (referencias/humo/dvids-mortero-t12.jpg; los bordes de la hierba y el tubo cuentan también), dentro del rango que exige
  scripts/prueba-humo-suave.mjs (≤ 0,25).

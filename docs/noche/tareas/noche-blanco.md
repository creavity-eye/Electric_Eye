# noche-blanco · El blanco de la noche dramática como ISS035

**Origen:** tras `noche-luz-iss` (23-11) la noche dramática de Nueva York a z10 en el mismo suelo que ISS035-E-8056 tiene
blanco 2,5 % frente a 6,0 % de la foto: las chispas de Midtown son más tenues y escasas, y en la foto el blanco viene
también de los patios industriales de Nueva Jersey (focos de halogenuros/LED blancos). La placa blanca quemada NO debe
volver (`placa` ≤ 0,0014 a z10 y z12) ni el filete de las orillas.

## Qué hacer
- Medir con `execution/encuadre_iss.py` + `execution/medir_noche.py` dónde está el blanco de la foto (Midtown, patios de
  NJ, puertos) y dónde el nuestro, por zonas; subirlo donde la foto lo tiene: chispas de Midtown más brillantes (sin
  fundirse), focos blancos de los usos industriales/portuarios de OSM. Color del blanco: el de la foto (algo azulado).
- `scripts/prueba-luz-urbana.mjs`: blanco ≥ 0,8 × el de la ISS en el mismo encuadre, placa baja, en node y navegador.
- Lámina `docs/img/noche-blanco.jpg` (antes / después / ISS035, z10 y z12) mirada con juez absoluto.
Sin puerta completa (la pasa el coordinador). Aprendizaje en CLAUDE.md con su prueba.

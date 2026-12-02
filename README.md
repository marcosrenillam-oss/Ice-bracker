# ABISAL

Juego para móvil en vertical (PWA, Three.js + Vite): eres una pequeña criatura bioluminiscente que
**come, crece, muta y desciende** por un océano cada vez más oscuro.

## Cómo se juega
- **Arrastra** en cualquier parte de la pantalla para nadar (joystick flotante).
- **Toca** para embestir: acelera y muerde fuerte (también sirve para esquivar las ondas de los jefes).
- Come todo lo que sea **más pequeño que tú**. Lo grande se muerde hasta derrotarlo… o te devora.
- Al comer ganas **biomasa** (subes de nivel y creces) y **ADN** (mutaciones).

## Progresión
- **6 zonas**: Arrecife de Luz, Bosque de Kelp, Zona Crepuscular, Medianoche, El Abismo y La Fosa,
  cada una con su luz, niebla, decorado y fauna propia (23 especies).
- **Jefes** al fondo de cada zona (Morena Reina, Pez Lanza, Medusa Corona, Reina Rape, Calamar Colosal
  y Leviatán Primigenio) con ataques: embestidas, cargas, crías, ondas expansivas, tinta y señuelos.
- **10 mutaciones visibles** en el cuerpo: mandíbulas, aletas, cola, ojos, fotóforos, caparazón,
  espinas, tentáculos, cuerpo abisal (para bajar más hondo) y regeneración.
- **Pieles** que se desbloquean comiendo en cada zona, **bestiario** con retratos 3D y **ciclos**
  (nueva partida + tras vencer al Leviatán).

## Desarrollo
```bash
npm install
npm run dev      # servidor local
npm run build    # genera dist/
npm run icons    # regenera los iconos (usa Playwright)
```
La partida se guarda sola en el navegador (localStorage).

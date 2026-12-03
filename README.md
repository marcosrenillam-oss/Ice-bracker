# Wasabi Wagon

Un juego acogedor de gestión de un food truck de sushi, en 3D, para el móvil en vertical. La abuela Hana te deja su vieja furgoneta y su libreta de recetas; con Kiri, el zorro cocinero, recorres los pueblos de la costa, cocinas a mano y ahorras para abrir el Restaurante Hana.

## Cómo se juega

- **Base**: el camión aparcado frente a casa. Arrastra para girarlo. Abajo, cinco pestañas:
  - **Ruta**: elige el consejo del día de un vecino (propinas, paciencia, más clientes, pescado gratis o baile), mira los objetivos y escoge el barrio.
  - **Camión**: pintura, toldo, techo, ruedas, el vestuario de Kiri y las mejoras (cuchillo, bandeja, altavoz, nevera, farolillo y cartel).
  - **Mercado**: llena la nevera. Cada día hay un ingrediente a mitad de precio.
  - **Recetas**: aprende platos nuevos (nigiri, maki, uramaki, temaki, gunkan, té, miso…).
  - **Diario**: la libreta de la abuela Hana con el progreso de la historia, estadísticas y clientes habituales.
- **Carretera**: cambia de carril tocando a un lado o deslizando; recoge monedas y cajas de pescado, esquiva conos y coches.
- **Servicio** (vista de cocinero, primera persona):
  - Toca los ingredientes que pide el cliente; la guía marca los que faltan.
  - Toca la tabla para formar nigiri y onigiri, desliza hacia arriba para enrollar y de lado para cortar.
  - Toca el plato en la barra para servirlo. Si nadie lo pide, tócalo dos veces para tirarlo.
  - El botón **Bailar** anima a la cola (más paciencia) y atrae clientes; tiene un tiempo de recarga.
- **Festival de Faroles**: cada cuatro días, de noche junto al mar. Un camión rival compite contigo; si vendes más que él ganas un premio.

## Desarrollo

```bash
npm install
npm run dev      # servidor local
npm run build    # compila a dist/
npm run icons    # regenera los iconos de public/icons (usa Playwright)
```

Hecho con Three.js y Vite. Es una PWA a pantalla completa: en iOS, «Añadir a pantalla de inicio».
El progreso se guarda en el navegador (localStorage).

## Créditos

Los personajes (Cube Pets), los árboles y plantas (Nature Kit), los coches del camino (Car Kit), la vajilla y la
comida (Food Kit), los muebles del interior (Furniture Kit) y las casas y el mobiliario del barrio (Fantasy Town Kit y
City Kit Suburban) son de [Kenney](https://kenney.nl), con licencia CC0. Están en `public/models/`, cada kit con su `LICENSE.txt`.

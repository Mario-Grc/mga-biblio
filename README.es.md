<img src="public/favicon.svg" alt="Logo de mgaBiblio" width="100">

# mgaBiblio

[English](README.md) / [Español](README.es.md)

Una PWA para catalogar mi propia biblioteca y uno de los proyectos en los que experimento con LLM y agentes de programación. Escaneas un ISBN y la app busca el libro. Funciona sin cuenta, en español y en inglés, y tus libros no salen del navegador.

[Link a la web](https://mga-biblio.web.app)

## Capturas

<img src="assets/biblioteca-pc.png" alt="Pantalla principal de la app en un PC" width="800px">

<div style="display: flex; gap: 1rem; flex-wrap: wrap; width: 800px;">
  <img src="assets/biblioteca-movil.png" alt="Pantalla principal de la app en un móvil" style="flex: 1; min-width: 0;">
  <img src="assets/busqueda-movil.png" alt="Vista de búsqueda en un móvil" style="flex: 1; min-width: 0;">
</div>

## Qué hace

- Escanear el código de barras, buscar por título o autor, o meter el libro a mano con tu propia portada. Open Library viene activada y Google Books no, y las dos se apagan en Ajustes.
- Biblioteca con búsqueda, filtros, ordenación, vistas por estantería y un mosaico donde cada libro ocupa según sus páginas.
- Fichas de libro con valoración, notas, estanterías, favorito, cambio de portada y préstamo.
- Lista de deseos con precios editables y el total de lo que hayas puesto.
- Préstamos con los activos separados del historial y una marca en el menú cuando algo vence.
- Exportar e importar en JSON y CSV. Los datos locales se pueden borrar desde Ajustes y tus preferencias se quedan.
- Instalable y utilizable sin conexión. Todo vive en IndexedDB, así que recargar no pierde nada.

## Qué falta

Las estadísticas aún no están hechas. La entrada del menú lleva a una pantalla temporal. Después vendrán el escaneo seguido y los recordatorios de préstamos. El modo con cuenta, con sincronización en Firestore, va el último a propósito, porque la app local no debería necesitar un servidor para nada.

## Cómo está hecho

Angular 22 con TypeScript 6. Signals, componentes standalone, Signal Forms, sin zone.js. SCSS sobre variables CSS, iconos Phosphor copiados en local, fuentes alojadas en el proyecto, Transloco para las traducciones, Dexie para IndexedDB y Vitest para las pruebas. Las pantallas hablan con una interfaz `LibraryRepository` en `core/`, así que la interfaz no sabe nada de Dexie ni, más adelante, de Firebase.

## Probarla

Node 26 o superior, probado con la 26.13.

```bash
npm install
npm start
npm run build
npm test
npm run design-check
```

Abre `http://localhost:4200` y elige «Probar sin cuenta». El escáner necesita localhost o HTTPS, porque el navegador no entrega la cámara por HTTP en una dirección de tu red local.

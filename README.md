# visualizer58

Demo de un editor 3D ligero que funciona directamente en el navegador. No necesita instalar paquetes ni conectarse a servicios externos.

**Autor:** darklord523

## Instalación y ejecución

1. Descarga o descomprime la carpeta del proyecto.
2. Abre `index.html` en un navegador moderno.

También puedes servir la carpeta localmente desde una terminal:

```bash
cd visualizer58
python3 -m http.server 4173
```

Después, abre <http://localhost:4173>. No se necesita `npm install` ni configurar un servidor de producción.

## Cómo funciona

El editor dibuja figuras 3D en un lienzo HTML y permite orbitar la vista arrastrando el fondo, y acercar o alejar con la rueda del ratón. Añade figuras desde **Añadir figura** y selecciónalas en el lienzo o en la lista de escena.

- **Mover, rotar y escalar:** elige la herramienta de la barra superior o usa `W`, `E` y `R`. Arrastra la figura para aplicar la herramienta activa, o introduce valores en **Propiedades → Transformación**.
- **Figuras y materiales:** cubo, esfera, cilindro, cono, torus, nudo, cápsula e icosaedro. Ajusta color, rugosidad, metalicidad y bordes desde el panel de propiedades.
- **Escena:** duplica con `Ctrl+D` (o `⌘D` en Mac), elimina con `Supr` o el botón de papelera, cambia el nombre y muestra u oculta la cuadrícula.
- **Guardar y exportar:** **Guardar** almacena el proyecto en el almacenamiento local de este navegador. **Exportar escena** descarga un archivo JSON con los objetos y sus transformaciones.
- **Rigging:** muestra una estructura de articulaciones de prueba sobre la figura seleccionada. No incluye animación ni edición de huesos.
- **Laser tray:** previsualiza una línea de recorrido a diferentes alturas. Es una simulación visual; no exporta trayectorias CAM ni controla una máquina láser.

## Estado de la demo

Las herramientas de rigging y Laser tray son experimentales y pueden cambiar. La escena guardada permanece en el navegador donde se creó; exporta el JSON para conservar o compartir una copia.

# Luma Calendar — v0.1.4 (demostración)

Calendario móvil original, pensado para orientación vertical. Esta versión inicial es un prototipo funcional local con eventos exclusivamente ficticios. No solicita permisos, no inicia sesión con Google y no accede a calendarios reales.

## Probar

No hay dependencias npm de producción ni compilación. Sirve la carpeta con un servidor HTTP:

```sh
python3 -m http.server 8080
```

En Windows: `py -m http.server 8080`. Abre `http://localhost:8080` en el navegador. Para acceder desde otro dispositivo de una red de confianza, sirve el directorio en la interfaz de red correspondiente, configura el cortafuegos apropiadamente y utiliza la dirección del equipo. En alojamiento HTTPS (por ejemplo, GitHub Pages si está disponible para el repositorio y plan), el manifiesto PWA y el service worker permiten instalación y caché de los archivos de la aplicación, sujeto al navegador. No se ha verificado la instalación en Android todavía.

No abras index.html directamente mediante file://: utiliza HTTP o la versión autónoma entregada por separado.

## Funciones presentes

- Bienvenida con modo demostración y datos ficticios, sin conexión real a Google.
- Dock flotante adaptado al teléfono, tema claro/oscuro/automático, fondo configurable y colores pastel.
- Calendario mensual con puntos o puntos y tres carriles de prioridad de día completo, incluidos intervalos que atraviesan semanas.
- Vista semanal de siete columnas y diaria con escala horaria desplazable, bloques proporcionales, selección y detalles; intervalos libres y marcas de coincidencia.
- Agenda alternada por fechas, búsqueda por texto, fechas, calendario y etiquetas.
- CRUD local de eventos, iconos, etiquetas reutilizables o de uso único, prioridades, recurrencias básicas, excepciones y recordatorios informativos.
- Ajustes por sección, visibilidad de calendarios, historial, exportación JSON y persistencia local.
- Manifest y caché de la interfaz para instalación web en navegadores compatibles.

## Mejora visual v0.1.4

Los bloques horarios semanales que se superponen muestran únicamente el icono del evento, centrado y limitado por el ancho y alto disponibles. Conservan color, duración, nombre accesible, selección y tarjeta de detalles debajo de la cuadrícula. Los bloques sin coincidencias y la vista diaria mantienen su texto.

## Ajustes de navegación y coincidencias v0.1.3

- El aviso de coincidencia es un botón: abre una hoja con pares de eventos y el horario exacto que comparten, con acceso a detalles individuales y regreso a la lista. Los avisos de las vistas y Agenda siguen los filtros activos; el detalle de un evento puede consultar otros calendarios.
- Fundido de 360 ms con desenfoque inicial de 8 px. En Accesibilidad se puede activar, seguir el sistema, reducir o probar la transición. Se mantiene una selección explícita previa de reducir animaciones; el modo activado es predeterminado para esta revisión solicitada.
- Se versionaron las rutas de los archivos de interfaz y se revalida la caché de red para evitar una actualización de interfaz parcial.

## Animaciones de navegación v0.1.2

Fundido, desenfoque y desplazamiento de 3 px en 230 ms al cambiar entre pestañas, vistas de calendario y subpantallas de Ajustes. No se anima al escribir, modificar filtros, elegir un evento o desplazar las horas. El dock permanece fuera de la animación y se respeta la preferencia de movimiento reducido del sistema y de Luma.

## Correcciones de la revisión móvil v0.1.1

- Superficies planas con borde fino; dock esmerilado con sombra reducida y transparencia configurable.
- Desplazamiento de las horas con encadenamiento nativo al documento en ambos extremos.
- Aviso de coincidencias horarias en el día, semana, tarjetas de agenda y detalles; no confunde eventos de día completo con horarios.
- Apariencia: valores numéricos en vivo, muestra de paleta, guardado al terminar el ajuste y botón Guardar cambios.
- Alineación de fechas e iconos de agenda, flecha del selector y corrección del icono Eliminar etiqueta.

## Pruebas

```sh
npm test
```

Se prueban los algoritmos de fechas, recurrencias, coincidencias, prioridad y validación, además de un smoke test de la lógica de interfaz mediante un DOM simulado. Las pruebas de navegador, accesibilidad real, motor de diseño, gestos táctiles, rendimiento y PWA aún deben ejecutarse en Android. No hay compilación de dependencias necesaria.

## Pendientes de integración

- OAuth de Google y Calendar API con una cuenta inicial, solo después de configurar proyecto, permisos y orígenes autorizados. Calendarios de prueba antes de habilitar datos habituales.
- Lectura/escritura incremental, permisos de cada calendario, prevención de duplicados y tratamiento de conflictos. Cuentas adicionales voluntarias después de validar la cuenta inicial.
- Persistencia sincronizada de iconos, prioridades, etiquetas y preferencias. Se evaluarán las propiedades extendidas privadas de los eventos.
- Notificaciones reales, invitados, videollamadas, enlaces accionables y recurrencias avanzadas, así como edición sin Internet con resolución de conflictos. La edición local de la demostración no es una cola de sincronización real.
- Revisión de diseño en POCO, contraste y tamaño de controles, orientación, instalación y pruebas de series de eventos contra Google.

Los eventos de muestra no constituyen una agenda real. No subir credenciales, datos sincronizados, exportaciones personales u otros secretos a GitHub.

## Créditos

Tipografía Manrope (OFL) e iconos Lucide (ISC/MIT), incluidos localmente con sus licencias en assets/. El icono de aplicación es un gráfico original.

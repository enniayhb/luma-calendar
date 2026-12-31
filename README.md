# Luma Calendar — v0.5.5 (Android y vista previa web)

Calendario móvil original, pensado para orientación vertical. Incluye una demostración local y una conexión opcional de lectura, creación, edición y eliminación en Google Calendar. Para Android se configura un cliente OAuth Android; para la vista previa web, uno web. No se envían ejemplos a Google. No se almacenan tokens ni eventos reales en el repositorio. Android conserva una caché local privada de la última consulta; la vista web mantiene los eventos en memoria.

## Probar

Para probar la vista previa web no hace falta compilar. Sirve la carpeta con un servidor HTTP:

```sh
python3 -m http.server 8080
```

En Windows: `py -m http.server 8080`. Abre `http://localhost:8080` en el navegador. Para acceder desde otro dispositivo de una red de confianza, sirve el directorio en la interfaz de red correspondiente, configura el cortafuegos apropiadamente y utiliza la dirección del equipo. En alojamiento HTTPS (por ejemplo, GitHub Pages si está disponible para el repositorio y plan), el manifiesto PWA y el service worker permiten instalación y caché de los archivos de la aplicación, sujeto al navegador. No se ha verificado la instalación en Android todavía.

No abras index.html directamente mediante file://: utiliza HTTP o la versión autónoma entregada por separado.

## Funciones presentes

- Bienvenida con modo demostración y conexión opcional a Google.
- Dock flotante adaptado al teléfono, tema claro/oscuro/automático, fondo configurable y colores pastel.
- Calendario mensual con puntos o puntos y tres carriles de prioridad de día completo, incluidos intervalos que atraviesan semanas.
- Vista semanal de siete columnas y diaria con escala horaria desplazable, bloques proporcionales, selección y detalles; intervalos libres y marcas de coincidencia.
- Agenda alternada por fechas, búsqueda por texto, fechas, calendario y etiquetas.
- CRUD local de eventos, iconos, etiquetas reutilizables o de uso único, prioridades, recurrencias básicas, excepciones y recordatorios informativos.
- Ajustes por sección, visibilidad de calendarios, historial, exportación JSON y persistencia local.
- Manifest y caché de la interfaz para instalación web en navegadores compatibles.

## Ajuste visual (v0.3.1)

Los calendarios con acceso limitado se muestran exclusivamente en Ajustes → Google Calendar, dentro de un apartado desplegable con recuento y lista. Las pantallas principales conservan únicamente el estado de conexión; si falla una consulta, el estado enlaza a los detalles de Google Calendar en Ajustes. No cambia ningún permiso ni evento real. Cambiar de mes con gestos o flechas conserva el desplazamiento de la página; al seleccionar una fecha cubierta por una barra de día completo, la cápsula seleccionada ocupa exactamente el tramo de ese día (mismo ancho y altura que una barra de un día) y usa el color del mismo evento con 18 puntos más de intensidad (máximo 100 %), sin contorno ni relleno de otro color. El número conserva un contraste legible.

## Aplicación Android (v0.3.0)

El objetivo principal ahora es un APK instalable para Android. La aplicación usa Capacitor con los recursos ya incluidos en el paquete y autorización nativa de Google Play Services. El proyecto de Google Cloud creado anteriormente se conserva; OAuth de Android se configura con nombre de paquete y SHA-1 del certificado de firma. GitHub Pages permanece como vista previa.

Consulta [la guía Android](docs/ANDROID.md) para compilar, firmar y configurar Google. Las pruebas automatizadas no sustituyen la prueba en el teléfono.

## Conexión de Google para la vista previa web (v0.2.0)

1. Crea un proyecto de Google Cloud y habilita Google Calendar API.
2. En Google Auth Platform configura Branding, Audience (External, Testing, tu cuenta como usuario de prueba) y Data Access: `https://www.googleapis.com/auth/calendar.calendarlist.readonly` y `https://www.googleapis.com/auth/calendar.events.readonly`.
3. En Clients crea un OAuth Client ID de tipo Web application. En Authorized JavaScript origins añade `https://enniayhb.github.io` (sin ruta). No se necesitan redirect URIs para el modelo de token en ventana emergente.
4. Abre Luma en Chrome, Ajustes → Google Calendar. Pega únicamente el ID de cliente que termina en `.apps.googleusercontent.com`, guarda y pulsa Autorizar cuenta. No pegues el secreto del cliente.
5. Selecciona la cuenta de prueba y concede los permisos de lectura. Luma consulta inicialmente el año anterior y siguiente; al navegar fuera de ese intervalo consulta las fechas solicitadas. Actualiza con el botón de nube o al volver a la pestaña tras dos minutos. Si el token vence o recargas, vuelve a autorizar. Al desconectar se descartan los datos reales en memoria y se recupera la demostración; puedes revocar permisos desde tu cuenta de Google.
6. La API expande recurrencias, convierte los finales exclusivos de día completo y conserva identificadores compuestos de calendario/evento. Se muestran avisos cuando un calendario no se puede consultar. Los ajustes de calendario para datos reales son locales a la sesión. La escritura real, sincronización incremental en segundo plano y pruebas OAuth reales quedan para una etapa posterior.

Documentación oficial: https://developers.google.com/identity/oauth2/web/guides/use-token-model y https://developers.google.com/workspace/calendar/api/auth.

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

Se prueban los algoritmos de fechas, recurrencias, coincidencias, prioridad y validación, además de un smoke test de la lógica de interfaz mediante un DOM simulado. Las pruebas de navegador, accesibilidad real, motor de diseño, gestos táctiles, rendimiento y PWA aún deben ejecutarse en Android. La vista previa web no necesita compilar; Android utiliza Gradle.

## Pendientes de integración

- OAuth de Google y Calendar API con una cuenta inicial, solo después de configurar proyecto, permisos y orígenes autorizados. Calendarios de prueba antes de habilitar datos habituales.
- Lectura/escritura incremental, permisos de cada calendario, prevención de duplicados y tratamiento de conflictos. Cuentas adicionales voluntarias después de validar la cuenta inicial.
- Persistencia sincronizada de iconos, prioridades, etiquetas y preferencias. Se evaluarán las propiedades extendidas privadas de los eventos.
- Notificaciones reales, invitados, videollamadas, enlaces accionables y recurrencias avanzadas, así como edición sin Internet con resolución de conflictos. La edición local de la demostración no es una cola de sincronización real.
- Revisión de diseño en POCO, contraste y tamaño de controles, orientación, instalación y pruebas de series de eventos contra Google.

Los eventos de muestra no constituyen una agenda real. No subir credenciales, datos sincronizados, exportaciones personales u otros secretos a GitHub.

## Créditos

Tipografía Manrope (OFL) e iconos Lucide (ISC/MIT), incluidos localmente con sus licencias en assets/. El icono de aplicación es un gráfico original.


## v0.4.0 — creación en Google y transición ligera

- Fundido de 210 ms y desplazamiento de 4 px, sin desenfoque del contenido; el dock conserva su vidrio.
- OAuth Android y web solicitan `calendar.events` para crear eventos, además de `calendar.calendarlist.readonly`; sigue disponible la conexión de solo lectura. El usuario debe conceder los permisos.
- Solo se ofrecen calendarios con acceso de propietario o escritor. Se envían inicio, fin, recurrencia básica, recordatorios, descripción, ubicación, icono, etiquetas, prioridad visual y enlace. El ID de evento se conserva al reintentar una respuesta incierta dentro del formulario.
- La creación espera confirmación de Google. No se editan ni eliminan eventos existentes de Google, ni se trasladan ejemplos a la cuenta real.
- Para actualizar permisos, añade el nuevo alcance en Google Auth Platform → Acceso a los datos y autoriza de nuevo. No hace falta crear otro cliente Android.

## v0.4.1 — formulario estable

- El formulario abierto conserva su contenedor y sus controles, actualizando el contenido en el DOM sin animar la pantalla ni reiniciar el desplazamiento. La descripción y los campos de texto conservan la composición del teclado y el valor al seleccionar etiquetas, prioridad, día completo, iconos y opciones avanzadas. Los errores de guardado se muestran y llevan el área de error a la vista.
- Prueba de regresión de navegador móvil con Chromium y API Google simulada: `python tests/form-browser.py` (requiere Playwright y Chromium).

### 0.4.2 — revisión de experiencia móvil
- La semana ocupa una pantalla fija: horas desplazables, sin tarjeta inferior duplicada; tocar un evento abre la misma ficha que en día/agenda. Se conserva hora visible al cambiar de periodo y día seleccionado al abrir una cita.
- Android utiliza la conexión de entrada estándar en lugar de la captura simplificada, y el WebView considera los márgenes del teclado. El formulario adapta su altura a la ventana visible y mantiene a la vista el campo activo. Pendiente validar autocorrección y escritura gestual en Gboard físico.
- Se evita seleccionar texto de botones/etiquetas, se muestran descripciones de Google como texto seguro y enlaces mediante acciones, se evita duplicar fechas en búsqueda y se actualiza el texto de recordatorios.
- Selector de la cabecera dedicado a mes y año: lista vertical desplazable de años y doce botones de mes, con navegación directa al mes elegido, conservando el día cuando existe (o ajustándolo al último del mes). No exige una fecha exacta. Los demás selectores nativos (hora, recurrencia, etc.) se mantienen por ahora. Se conserva el dock y se elimina el desenfoque del fondo de las fichas.
- No cambia el esquema de autorización, ni se incorporan edición/eliminación de eventos existentes de Google en esta revisión.

### 0.4.3 — navegación contextual y arranque
- Mes: selector de mes y año sin día. Semana y día: mismo selector con cuadrícula de fechas reales, incluidos años bisiestos; la fecha elegida determina la semana o el día visible. El cambio de filtro de año/mes no navega hasta elegir el día en estas dos vistas.
- Android recuerda únicamente la cuenta elegida y los permisos efectivos en preferencias privadas; solicita a Google Play services un token mediante autorización silenciosa al reabrir, regresar con sesión vencida o recibir un 401 de lectura. Nunca abre el consentimiento automáticamente; si Google lo exige, se solicita que la persona reconecte de forma explícita. Tras actualizar desde 0.4.2 hay que seleccionar cuenta una vez porque la versión anterior no conservaba la identidad. Los tokens y eventos continúan en memoria. Desconectar elimina la cuenta recordada; la revocación del permiso se puede realizar desde Google. Web conserva su modelo OAuth anterior.
- Pantalla de arranque de menos de un segundo, con marca original, armonía pastel, fundido y preferencia de movimiento reducido. Una nueva instalación ve la presentación de Luma firmada ANNIE; las instalaciones ya configuradas mantienen su estado de bienvenida.
- Las operaciones de escritura no se reintentan automáticamente después de un rechazo; si hay un 401, el formulario permanece abierto y el usuario puede volver a intentar guardar con el mismo identificador. Edición/eliminación remota continúan pendientes.

### 0.4.4 — bienvenida refinada
La pantalla de primera instalación presenta un emblema con las cuatro tonalidades pastel de Luma, una descripción breve de calendario y agenda, y el agradecimiento firmado ANNIE. Se elimina la referencia a «código libre» de la bienvenida. Se conserva el arranque breve, la navegación contextual y la recuperación de sesiones Android de 0.4.3.

### 0.5.0 — calendario mensual neutro y edición de Google

- La fecha actual se señala independientemente de la selección. Al abrir Mes, cambiar de periodo, tocar Hoy o volver desde otra pestaña, no hay día seleccionado; los detalles aparecen al tocar una fecha. Las flechas, el gesto horizontal y el selector mes/año siguen la misma regla.
- Se habilita editar y eliminar eventos de Google en calendarios con permiso de escritura, con confirmación previa a la eliminación, comprobación de versión (ETag), y cambios mínimos mediante PATCH. Las recurrencias se editan o eliminan por ocurrencia, no por serie; se conserva el calendario de origen. Los eventos gestionados por otro organizador, tipos especiales y calendarios sin escritura permanecen en lectura.
- Las pruebas simulan la API; no modifican datos reales de Google.

### 0.5.1 — búsqueda, selectores y sincronización silenciosa
- Texto, calendario, etiquetas (incluido «Sin etiqueta»), periodo y fechas funcionan de forma independiente o combinada; no se exige texto. Limpiar búsqueda restablece todos los filtros; los resultados adicionales se cargan por bloques.
- Los desplegables de agenda, búsqueda, formulario y preferencias abren fichas inferiores de Luma. Los controles de fecha y hora mantienen el selector del sistema.
- Android conserva la última consulta de la cuenta en almacenamiento privado del dispositivo, sin tokens. Se descarta al desconectar o autorizar otra cuenta. Al arrancar presenta los datos guardados y actualiza en segundo plano mientras Luma está abierta; no muestra avisos de éxito por cada sincronización. Las operaciones de escritura y errores sí conservan su aviso. Web no almacena el contenido de Google de forma permanente.
- Los eventos recurrentes permiten editar/eliminar una ocurrencia o la serie completa. La edición de toda la serie recupera el recurso original y su ETag; conserva la regla de repetición, y siempre confirma el alcance de los cambios. No se ofrece aún «este evento y los siguientes» para Google.

### 0.5.2 — navegación, sincronización y contraste
- Los intervalos consultados de Google se conservan y se amplían sin declarar consultados los huecos; una consulta reemplaza únicamente su intervalo. La interfaz indica cuándo faltan fechas, sin confundirlo con cero eventos. Las consultas no bloquean abrir/editar el formulario. Las lecturas iniciadas antes de una mutación no pueden sobrescribir su resultado; las operaciones mantienen ETags y confirmaciones.
- La vista diaria al navegar vuelve al horario habitual (o al primer evento si se activó esa preferencia), aprovecha la altura de la pantalla y comparte el botón de creación en la cabecera con la semana. El calendario mensual adapta su espaciado, conserva tramos de prioridad por día y la agenda resume las descripciones sin alterar los datos originales.
- Selectores de fecha y hora propios de Luma en formularios, búsqueda, agenda y horarios habituales. Filtros activos de búsqueda visibles y retirables individualmente. Los posibles duplicados se marcan, no se fusionan ni se borran automáticamente.
- El modo oscuro utiliza superficies pastel de menor luminosidad e iconos de mayor contraste, y Android adapta las barras del sistema al tema elegido. No se cambia el paquete, la clave de firma ni los permisos de Google.

### 0.5.3 — Luma y su constelación
Mascota, bienvenida y novedades animadas una vez por versión, icono adaptativo, selección de fechas, selector de hora con ruedas, lugares recientes sin API externa, previsualización de apariencia y escala tipográfica, cristal regulable y contraste oscuro.

### 0.5.4 — Una visita con Luma
- Visita guiada de cinco pasos con ejemplos interactivos aislados del calendario real; opción de omitirla, finalizarla y repetirla en Ajustes. No necesita permisos ni escribe eventos.
- Las etiquetas de los eventos largos se mantienen dentro de la parte visible de la cuadrícula. La hora inicial respeta las preferencias y calcula las continuaciones entre fechas.
- Editor AM/PM con aviso de duración conservada cuando se ajusta el final y acción explícita para eventos que terminan al día siguiente.
- Apariencia y Accesibilidad tienen un guardado fijo independiente del dock real; el cristal puede apreciarse en la previsualización. Las cuadrículas horarias dejan espacio seguro inferior.

### 0.5.5 — Luma toma vida
- Mascota original con poses de contexto, movimiento sutil, previsualización y animación completa, reducida o estática; respeta el movimiento reducido del sistema.
- Dock oculto mientras el teclado Android está visible; contraste del cristal, vistas previas cercanas y limpieza de estados vacíos.
- Fondo nativo y transición de inicio coordinados. Las descripciones estándar de ayuda de festivos de Google se omiten solo de la tarjeta resumida.

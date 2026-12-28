# Luma Calendar — Android 0.3.0

La aplicación original se conserva como vista previa web. El proyecto Android se genera a partir de los mismos componentes mediante Capacitor 7.6.11. La carpeta `android-native/` contiene las personalizaciones nativas versionadas y `scripts/setup-android.mjs` las aplica después de generar el proyecto Android. Las carpetas generadas `android/` y `android-web/` no deben subirse a Git.

## Desarrollo y compilación

Requisitos: Node 22, JDK 21, Android SDK 35 y Build Tools 35.0.0.

```sh
npm ci
npm test
npm run android:sync
npm run android:open
```

En Linux/macOS, `npm run android:debug` compila un APK local de pruebas. GitHub Actions compila un APK de release **sin firma**. Hay que firmarlo con una clave privada controlada por la propietaria antes de instalarlo. No subir la clave ni contraseñas o tokens al repositorio. Las futuras versiones instalables deben conservar el nombre de paquete, certificado de firma y aumentar versionCode.

El identificador Android es `io.github.enniayhb.luma.calendar` y la orientación prevista es vertical. Se conserva la identidad pastel y el dock. El APK contiene sus recursos localmente, no carga la aplicación desde GitHub Pages. Las configuraciones y eventos locales de la web no se migran automáticamente a la instalación Android.

## Google Calendar (Android)

1. Usar el proyecto de Google Cloud existente con Calendar API habilitada, aplicación externa en prueba, y añadir la cuenta de Google elegida como usuario de prueba.
2. En Google Auth Platform / Clientes crear un cliente OAuth de tipo Android: paquete `io.github.enniayhb.luma.calendar` y huella SHA-1 del certificado del APK **firmado** que se instalará. No se necesita un secreto, cliente web, origen JavaScript ni redirect URI para esta implementación.
3. Dentro de Luma, Ajustes / Google Calendar / Seleccionar cuenta de Google. Android muestra el selector de cuentas y Google Play Services solicita los dos permisos de lectura (calendar.calendarlist.readonly y calendar.events.readonly). Solo se consulta una cuenta al mismo tiempo.
4. La autorización real debe probarse en el dispositivo; el permiso de escritura, los widgets y las notificaciones nativas se desarrollarán después. El token y los datos de Google se mantienen en memoria; la demostración es independiente. El APK no tiene todavía sincronización de fondo.

Si se cambia el certificado de firma hay que registrar el cliente Android correspondiente. La prueba web continúa usando su cliente OAuth web, solo si se decide configurar esa alternativa.

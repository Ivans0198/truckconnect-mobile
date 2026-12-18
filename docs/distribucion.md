# Distribución de la app

Cómo se arma, se instala y se actualiza TruckConnect Driver en un teléfono
Android. La app se entrega con builds de EAS (la nube de Expo) que se
instalan desde un link, sin Play Store. iOS también hace falta, pero queda
para después: ver la última sección.

## El proyecto en Expo

- Organización: `truckconnect` (<https://expo.dev/accounts/truckconnect>).
- Proyecto: `@truckconnect/truckconnect-driver`. El `owner` y el
  `extra.eas.projectId` están en `app.config.ts`. `eas init` no puede
  escribirlos solo en una config dinámica: si el proyecto cambia, se
  editan a mano.
- Para trabajar con él: una cuenta de Expo con acceso a la organización y
  `eas login` en la terminal. Los miembros se invitan desde la organización,
  en **Members**.

## Los builds

Los perfiles están en `eas.json`. `fabrica-eas-check <perfil>` revisa que
estén bien antes de armar un build.

| Perfil                   | Para qué                                                             | Datos                                           | Paquete y nombre                                     |
| ------------------------ | -------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------- |
| `development`            | El dev build de `pnpm android`, con Metro en la laptop               | Datos de prueba si no hay `EXPO_PUBLIC_API_URL` | `au.com.truckconnect.driver`, TruckConnect Driver    |
| `demo`                   | Probar la app y el reparto sin la API                                | Datos de prueba adentro (`EXPO_PUBLIC_DEMO=1`)  | `au.com.truckconnect.driver.demo`, TruckConnect DEMO |
| `demo-street-testflight` | Probar en la calle con un iPhone contra la API real de la demo local | La API de `EXPO_PUBLIC_API_URL`, de EAS         | `au.com.truckconnect.driver.demo`, TruckConnect DEMO |
| `production`             | La app de los conductores                                            | La API real (`EXPO_PUBLIC_API_URL`)             | `au.com.truckconnect.driver`, TruckConnect Driver    |

- El demo es otra app: tiene otro paquete y otro nombre, y muestra una marca
  DEMO fija en todas las pantallas. Puede convivir con la app real en el
  mismo teléfono y nunca la reemplaza.
- Los datos de prueba nunca llegan a producción. `app.config.ts` falla si
  `EXPO_PUBLIC_DEMO=1` llega sin `APP_VARIANT=demo`, y `pnpm build` (en la
  CI) arma el bundle de producción y falla si encuentra los datos de prueba
  (`scripts/check-demo-leak.mjs`).
- `demo` y `production` son APK internos con `autoIncrement`: EAS sube el
  número de build (`versionCode`) en cada uno, y así Android deja instalar
  el nuevo encima del anterior.
- Lo de `env` en `eas.json` se commitea y todo `EXPO_PUBLIC_*` queda dentro
  del APK: ahí van solo URLs y flags. Un secreto se carga en EAS con
  `eas env:create`, nunca en el repo.

## El build demo actual

- Versión 0.1.0, build 4 (2026-12-05), desde `main` en `05f1146`. Trae el
  deslizador de Next step (sin la flecha fija de la derecha), la carga fija
  en la orden activa y la orden con candado al reportar un incidente.
- Link de instalación:
  <https://expo.dev/accounts/truckconnect/projects/truckconnect-driver/builds/d416eeb5-dd3c-4651-bf2e-241db3a212ac>
- Usuario de prueba: `driver@truckconnect.test`, contraseña
  `driver-password`. Son datos falsos, que solo existen dentro del demo.

## Instalar en un teléfono Android

1. Abre el link en el teléfono (o escanea el QR de esa página desde la
   laptop) y toca **Install**.
2. Android pide permiso para instalar apps desde el navegador: acéptalo solo
   para esa vez.
3. Abre **TruckConnect DEMO** y entra con el usuario de prueba.

Play Protect bloquea la instalación ("App blocked to protect your
device") porque la app no viene de Play Store. No toques **OK**: toca
**More details** y después **Install anyway**. Si esa opción no aparece,
en Play Store → tu foto → **Play Protect** → engranaje, apaga **Scan apps
with Play Protect**, instala y vuelve a prenderlo.

El estado de los datos de prueba vive en memoria: al cerrar la app a la
fuerza, las órdenes, el POD y la fatiga vuelven al inicio. La sesión sí
sigue.

## Compartir el demo con los conductores

El mismo link sirve para cualquiera, sin cuenta de Expo. Todos entran con el
mismo usuario de prueba: los datos viven en cada teléfono y no se pisan.

El demo no manda nada a ningún lado. Si un conductor lo usa en una entrega
real, el POD o el registro de fatiga se pierden, y con la fatiga (HVNL) eso
es un problema legal. El mensaje tiene que decirlo:

> Te comparto una versión de prueba de la app de TruckConnect para que la
> conozcas y nos digas qué te parece. **Es solo de práctica: los datos son
> inventados y nada de lo que hagas llega a la oficina.** Sigue usando lo de
> siempre para las entregas y la fatiga.
>
> 1. Abre este link en tu Android y toca Install: <link>
> 2. Si el teléfono dice "App blocked", toca "More details" y después
>    "Install anyway".
> 3. Entra con: driver@truckconnect.test / driver-password
>
> Cualquier cosa rara o que no se entienda, mándame una captura.

Lo que cuenten se convierte en issues con `/fabrica:write-ticket`.

## Armar un build nuevo

Desde `main` actualizado y con el árbol limpio:

```bash
fabrica-eas-check demo
eas build -p android --profile demo
```

EAS sube el código, arma el APK en la nube (10 a 20 minutos) y da el link
nuevo. Actualiza la sección "El build demo actual" y `factory.json` →
`distribution` con ese link.

## Probar en la calle con un iPhone (`demo-street-testflight`)

`demo-testflight` lleva los datos de prueba y no usa ninguna API. Para probar
en la calle contra la API real de la demo local (túnel de Cloudflare) se usa
`demo-street-testflight`: es la misma app de App Store Connect (bundle `.demo`,
`ascAppId` 6844850630), pero sin `EXPO_PUBLIC_DEMO`.

La URL del túnel cambia cada vez que se reinicia la demo, así que no está en
`eas.json`: el perfil lee `EXPO_PUBLIC_API_URL` del entorno `preview` de EAS.
El build falla antes de compilar si esa variable no existe, y el mensaje dice
cómo definirla.

Primera vez:

```bash
eas env:create --environment preview --name EXPO_PUBLIC_API_URL \
  --value https://<tu-túnel>.trycloudflare.com --visibility plaintext
```

Con la demo reiniciada (URL nueva) y para lanzar el build:

```bash
eas env:update --environment preview --variable-name EXPO_PUBLIC_API_URL \
  --value https://<url-nueva>.trycloudflare.com
eas build -p ios --profile demo-street-testflight --auto-submit
```

`EXPO_PUBLIC_API_URL` queda dentro de la app: es una URL, nunca un secreto.
`fabrica-eas-check` todavía pide esa URL dentro de `eas.json` y por eso
rechaza este perfil; no lo corras para `demo-street-testflight`.

## La clave de firma

EAS generó la clave (keystore) del paquete demo en el primer build y la
guarda en la cuenta de Expo. Cada paquete tiene la suya: el primer build de
`production` va a generar otra.

Sin esa clave, ninguna versión nueva se instala encima de la que tienen los
teléfonos. Respáldala en un gestor de contraseñas:

```bash
eas credentials -p android
```

Elige el perfil (`demo` o `production`), **Keystore** y **Download**.

## Qué prueba el demo y qué no

Se prueba en el teléfono:

- instalar, entrar, cerrar a la fuerza y volver a abrir;
- todas las pantallas, con los datos de prueba;
- los permisos: cámara, ubicación y archivos (aceptar, negar y volver desde
  los ajustes);
- la foto y la firma del POD;
- sin red y al volver la red;
- la letra del sistema al máximo y TalkBack;
- que la marca DEMO se vea también sobre los modales nativos.

No se prueba hasta tener la API:

- login real, refresh del token y sesión vencida;
- las respuestas y errores reales del contrato;
- las subidas a la URL prefirmada;
- el GPS en segundo plano mandando posiciones mientras se maneja, y la
  batería en una jornada;
- la cola offline de punta a punta contra el servidor.

## Antes de salir con los conductores

Hace falta, después de publicar la API (fase 9):

- `EXPO_PUBLIC_API_URL` en https en el perfil `production`;
  `fabrica-eas-check production` falla hasta entonces a propósito.
- Actualizaciones sin reinstalar (`expo-updates`, con un canal por perfil).
  Tiene que entrar en el primer build de producción. Un update siempre con
  `eas update --channel <perfil> --environment <perfil>`: sin
  `--environment`, toma las variables de la máquina local.
- Reporte de cierres inesperados (Sentry o similar).
- Aviso de privacidad: la app maneja licencias, certificados médicos y
  registros de fatiga (HVNL).
- Ícono y splash propios: hoy sale el robot genérico de Android, y con el
  aviso de Play Protect la app se ve poco confiable.
- Play Store con prueba interna en vez del link: Play Protect no bloquea y
  la app se actualiza sola. Pide una cuenta de Google Play Console (25 USD,
  una vez) y un build `production` en AAB.
- Permisos de Android 14 para la ubicación en segundo plano, y la exención
  de optimización de batería.
- Push: `expo-notifications`, la credencial de FCM en EAS y el token en el
  back (hueco 2 del contrato).
- Cómo volver a la versión anterior si una sale mal, y a quién llama un
  conductor si algo falla.
- La pasada en el teléfono, repetida con el build de producción.
- iPhone: los conductores también lo necesitan (decidido el 2026-12-04).
  Falta la cuenta de Apple Developer, el identificador `.demo` también en
  iOS, la ubicación en segundo plano de iOS (`isIosBackgroundLocationEnabled`)
  y un perfil iOS en `eas.json`. Para probar, ad hoc con `eas device:create`;
  para los conductores, TestFlight con link público. La CI no prueba nada en
  iOS: la pasada en un iPhone real es obligatoria.

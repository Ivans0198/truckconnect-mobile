// Entry propio: los mocks de desarrollo tienen que estar listos antes de que
// se importe src/api/client.ts, y los imports de ES se elevan. Por eso todo
// va con require. La condición es literal a propósito: Metro reemplaza
// process.env.EXPO_PUBLIC_* y el minificador elimina la rama muerta, así que un
// build de producción (sin __DEV__ ni EXPO_PUBLIC_DEMO) no lleva los mocks.
// Leer la variable por un objeto o una función rompe esa eliminación.
if (__DEV__ || process.env.EXPO_PUBLIC_DEMO === "1") {
  const { shouldStartDevMocks } = require("./src/mocks/should-start-dev-mocks");
  if (
    shouldStartDevMocks({
      isDev: __DEV__,
      isDemo: process.env.EXPO_PUBLIC_DEMO === "1",
      apiUrl: process.env.EXPO_PUBLIC_API_URL,
    })
  ) {
    require("./src/mocks/start-dev-mocks").startDevMocks();
    // Con mocks (así corren los flujos de Maestro) la cámara, la galería y
    // los documentos devuelven archivos de prueba. EXPO_PUBLIC_REAL_PICKER=1
    // deja los del sistema. La condición va literal por lo mismo que la de
    // arriba.
    if (
      __DEV__ &&
      process.env.EXPO_PUBLIC_DEMO !== "1" &&
      process.env.EXPO_PUBLIC_REAL_PICKER !== "1"
    ) {
      require("./src/uploads/fake-pick-file").installFakePicker();
    }
  }
}

// La tarea de ubicación se define al cargar el bundle, antes del router: el
// sistema puede despertarla sin que ninguna pantalla exista.
require("./src/tracking/location-task");

require("expo-router/entry");

import { server } from "@/test/server";

type NodeFetchGlobals = Pick<
  typeof globalThis,
  "fetch" | "Request" | "Response" | "Headers"
>;

// Guardado por tests/jest/environment.js: el fetch de Node, que es el que msw
// sabe interceptar. Tiene que volver antes de server.listen().
const nodeFetch = (globalThis as unknown as { __nodeFetch: NodeFetchGlobals })
  .__nodeFetch;
for (const [name, value] of Object.entries(nodeFetch)) {
  Object.defineProperty(globalThis, name, {
    value,
    writable: true,
    configurable: true,
  });
}

// Escucha ya, no en beforeAll: openapi-fetch captura globalThis.fetch al
// crear el cliente, y el cliente se crea al importar el test, antes de
// cualquier beforeAll. Tiene que capturar el fetch que msw ya parcheó.
server.listen({ onUnhandledFrame: "error" });
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

// expo-secure-store es nativo: en jest se reemplaza por un Map en memoria que
// se vacía entre tests, para que ninguno herede la sesión de otro.
const mockSecureStoreItems = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(
    async (key: string) => mockSecureStoreItems.get(key) ?? null,
  ),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStoreItems.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureStoreItems.delete(key);
  }),
}));
afterEach(() => mockSecureStoreItems.clear());

// Sin SafeAreaProvider el hook falla; los tests no miden insets, así que
// basta el mock que trae la librería.
jest.mock(
  "react-native-safe-area-context",
  () => jest.requireActual("react-native-safe-area-context/jest/mock").default,
);

// expo-location, expo-task-manager, expo-battery, expo-network y expo-camera
// son nativos.
// Los dobles viven en src/test/native-doubles.ts; cada test cambia permisos,
// posiciones y red desde allí, y esto los devuelve al estado de partida.
jest.mock("expo-location", () =>
  jest.requireActual("@/test/native-doubles").createLocationDouble(),
);
jest.mock("expo-task-manager", () =>
  jest.requireActual("@/test/native-doubles").createTaskManagerDouble(),
);
jest.mock("expo-battery", () =>
  jest.requireActual("@/test/native-doubles").createBatteryDouble(),
);
jest.mock("expo-network", () =>
  jest.requireActual("@/test/native-doubles").createNetworkDouble(),
);
jest.mock("expo-camera", () =>
  jest.requireActual("@/test/native-doubles").createCameraDouble(),
);
afterEach(() => {
  jest.requireActual("@/test/native-doubles").resetNativeDoubles();
});

// expo-file-system es nativo: la cola offline escribe en este doble en
// memoria, que se vacía entre tests, y la cola misma también.
jest.mock("expo-file-system", () =>
  jest.requireActual("@/test/file-system-double").createFileSystemDouble(),
);
afterEach(() => {
  jest.requireActual("@/test/file-system-double").resetFileSystemDouble();
});

// La cola offline es un store global: cada test arranca con ella vacía, antes
// de montar nada (así ninguna pantalla vea el cambio fuera de act).
beforeEach(() => {
  jest
    .requireActual("@/offline/queue-store")
    .useQueueStore.setState({ actions: [], notices: [] });
  jest.requireActual("@/pod/draft-store").usePodDraftStore.setState({
    drafts: {},
  });
});

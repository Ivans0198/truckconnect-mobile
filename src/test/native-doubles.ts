// Dobles de los módulos nativos de E2. `jest.mock` los registra desde
// jest.setup.ts con `jest.requireActual("@/test/native-doubles")`; cada test
// cambia permisos, posiciones y red con las funciones `set*` y `emit*`, y
// `resetNativeDoubles` lo devuelve todo al estado de partida entre tests.

type PermissionStatus = "granted" | "denied" | "undetermined";
type PermissionResponse = {
  status: PermissionStatus;
  granted: boolean;
  canAskAgain: boolean;
  expires: "never";
};

export type FakeFix = {
  coords: {
    latitude: number;
    longitude: number;
    accuracy: number | null;
    speed: number | null;
    heading: number | null;
    altitude: number | null;
    altitudeAccuracy: number | null;
  };
  timestamp: number;
};

type TaskExecutor = (body: {
  data: { locations: FakeFix[] };
  error: Error | null;
}) => void | Promise<void>;

export type NetworkState = {
  isConnected: boolean;
  isInternetReachable: boolean;
};

function permission(status: PermissionStatus): PermissionResponse {
  return {
    status,
    granted: status === "granted",
    canAskAgain: status !== "denied",
    expires: "never",
  };
}

export const state = {
  foreground: "granted" as PermissionStatus,
  background: "granted" as PermissionStatus,
  lastKnown: null as FakeFix | null,
  servicesEnabled: true,
  updatesRunning: false,
  updatesOptions: null as unknown,
  positionWatchers: new Set<(position: FakeFix) => void>(),
  tasks: new Map<string, TaskExecutor>(),
  batteryLevel: 0.8 as number,
  network: { isConnected: true, isInternetReachable: true } as NetworkState,
  networkListeners: new Set<(next: NetworkState) => void>(),
  camera: "granted" as PermissionStatus,
  pictureUri: "file:///cache/Camera/picture.jpg",
};

export function fix(latitude: number, longitude: number): FakeFix {
  return {
    coords: {
      latitude,
      longitude,
      accuracy: 10,
      speed: 0,
      heading: 0,
      altitude: null,
      altitudeAccuracy: null,
    },
    timestamp: Date.UTC(2026, 10, 27, 1, 35),
  };
}

export function setLocationPermission(
  foreground: PermissionStatus,
  background: PermissionStatus = foreground,
): void {
  state.foreground = foreground;
  state.background = background;
}

export function setLastKnownPosition(position: FakeFix | null): void {
  state.lastKnown = position;
}

// El camión se mueve con la app abierta: lo recibe quien mira la posición.
export function movePosition(position: FakeFix): void {
  state.lastKnown = position;
  for (const watcher of state.positionWatchers) watcher(position);
}

export function setLocationServices(enabled: boolean): void {
  state.servicesEnabled = enabled;
}

export function setBatteryLevel(level: number): void {
  state.batteryLevel = level;
}

export function setNetwork(next: NetworkState): void {
  state.network = next;
  for (const listener of state.networkListeners) listener(next);
}

// Lo que haría el sistema al entregar posiciones a la tarea registrada.
export async function emitLocations(
  taskName: string,
  locations: FakeFix[],
): Promise<void> {
  const executor = state.tasks.get(taskName);
  if (executor === undefined) throw new Error(`No task named ${taskName}`);
  await executor({ data: { locations }, error: null });
}

export function setCameraPermission(status: PermissionStatus): void {
  state.camera = status;
}

export function setCameraPictureUri(uri: string): void {
  state.pictureUri = uri;
}

export function resetNativeDoubles(): void {
  state.foreground = "granted";
  state.background = "granted";
  state.lastKnown = null;
  state.servicesEnabled = true;
  state.updatesRunning = false;
  state.updatesOptions = null;
  state.positionWatchers.clear();
  state.tasks.clear();
  state.batteryLevel = 0.8;
  state.network = { isConnected: true, isInternetReachable: true };
  state.networkListeners.clear();
  state.camera = "granted";
  state.pictureUri = "file:///cache/Camera/picture.jpg";
}

export function createLocationDouble() {
  return {
    Accuracy: { Balanced: 3, High: 4 },
    ActivityType: { AutomotiveNavigation: 2 },
    getForegroundPermissionsAsync: jest.fn(async () =>
      permission(state.foreground),
    ),
    getBackgroundPermissionsAsync: jest.fn(async () =>
      permission(state.background),
    ),
    requestForegroundPermissionsAsync: jest.fn(async () =>
      permission(state.foreground),
    ),
    requestBackgroundPermissionsAsync: jest.fn(async () =>
      permission(state.background),
    ),
    getLastKnownPositionAsync: jest.fn(async () => state.lastKnown),
    hasServicesEnabledAsync: jest.fn(async () => state.servicesEnabled),
    watchPositionAsync: jest.fn(
      async (_options: unknown, onPosition: (position: FakeFix) => void) => {
        state.positionWatchers.add(onPosition);
        return {
          remove: () => void state.positionWatchers.delete(onPosition),
        };
      },
    ),
    startLocationUpdatesAsync: jest.fn(
      async (_task: string, options: unknown) => {
        state.updatesRunning = true;
        state.updatesOptions = options;
      },
    ),
    stopLocationUpdatesAsync: jest.fn(async () => {
      state.updatesRunning = false;
    }),
    hasStartedLocationUpdatesAsync: jest.fn(async () => state.updatesRunning),
  };
}

export function createTaskManagerDouble() {
  return {
    defineTask: jest.fn((name: string, executor: TaskExecutor) => {
      state.tasks.set(name, executor);
    }),
    isTaskDefined: jest.fn((name: string) => state.tasks.has(name)),
    isTaskRegisteredAsync: jest.fn(async () => state.updatesRunning),
  };
}

export function createBatteryDouble() {
  return {
    getBatteryLevelAsync: jest.fn(async () => state.batteryLevel),
  };
}

export function createNetworkDouble() {
  return {
    NetworkStateType: { NONE: "NONE", WIFI: "WIFI", CELLULAR: "CELLULAR" },
    getNetworkStateAsync: jest.fn(async () => state.network),
    addNetworkStateListener: jest.fn((listener: (s: NetworkState) => void) => {
      state.networkListeners.add(listener);
      return { remove: () => state.networkListeners.delete(listener) };
    }),
  };
}

// expo-camera: `CameraView` es una vista vacía que deja `takePictureAsync` en
// su ref; `useCameraPermissions` lee y pide el permiso que el test fijó.
export function createCameraDouble() {
  const React = jest.requireActual<typeof import("react")>("react");
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native");

  const CameraView = React.forwardRef(function CameraView(
    props: Record<string, unknown>,
    ref: React.Ref<unknown>,
  ) {
    React.useImperativeHandle(ref, () => ({
      takePictureAsync: jest.fn(async () => ({
        uri: state.pictureUri,
        width: 1600,
        height: 1200,
      })),
    }));
    return React.createElement(View, { testID: "camera-view", ...props });
  });

  function useCameraPermissions(): [
    PermissionResponse,
    () => Promise<PermissionResponse>,
  ] {
    const [status, setStatus] = React.useState(state.camera);
    return [
      permission(status),
      async () => {
        setStatus(state.camera);
        return permission(state.camera);
      },
    ];
  }

  return { CameraView, useCameraPermissions };
}

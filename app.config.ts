import type { ExpoConfig } from "expo/config";

type Env = Record<string, string | undefined>;

const PRODUCTION_PACKAGE = "au.com.truckconnect.driver";

const baseConfig: ExpoConfig = {
  name: "TruckConnect Driver",
  slug: "truckconnect-driver",
  owner: "truckconnect",
  extra: { eas: { projectId: "0f1388e7-7c9d-475e-9600-09d7bf7d32f6" } },
  scheme: "truckconnect",
  version: "0.1.0",
  orientation: "portrait",
  userInterfaceStyle: "light",
  android: { package: PRODUCTION_PACKAGE },
  ios: {
    bundleIdentifier: PRODUCTION_PACKAGE,
    // TruckConnect solo usa HTTPS del sistema; sin esto TestFlight pregunta por
    // el cifrado en cada build.
    config: { usesNonExemptEncryption: false },
  },
  web: { output: "single" },
  plugins: [
    "expo-router",
    "expo-font",
    "expo-status-bar",
    // La app no usa biometría: sin texto de Face ID ni la clave por defecto.
    ["expo-secure-store", { faceIDPermission: false }],
    "expo-splash-screen",
    "@react-native-community/datetimepicker",
    [
      "expo-camera",
      {
        cameraPermission:
          "TruckConnect uses the camera to photograph loads, deliveries and your compliance documents.",
        recordAudioAndroid: false,
        microphonePermission: false,
      },
    ],
    [
      "expo-image-picker",
      {
        cameraPermission:
          "TruckConnect uses the camera to photograph loads, deliveries and your compliance documents.",
        // La app solo usa launchCameraAsync, pero el módulo enlaza la API de
        // fotos y App Store Connect exige el texto (ITMS-90683).
        photosPermission:
          "TruckConnect only uses your photo library if you choose a photo for a load, a delivery or a compliance document.",
        microphonePermission: false,
      },
    ],
    [
      "expo-location",
      {
        locationWhenInUsePermission:
          "TruckConnect shares your location with dispatch while you're on an order.",
        locationAlwaysAndWhenInUsePermission:
          "TruckConnect keeps sharing your location while you drive an order, even with the app in the background.",
        locationAlwaysPermission:
          "TruckConnect keeps sharing your location while you drive an order, even with the app in the background.",
        // La app no lee la actividad de movimiento; sin esto Info.plist trae el
        // texto por defecto de Expo.
        motionUsagePermission: false,
        isIosBackgroundLocationEnabled: true,
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
  ],
  experiments: { typedRoutes: true },
};

// Pura y con el env como argumento para poder probarla. Una variante
// desconocida o los datos de prueba bajo el paquete de producción lanzan:
// caer en producción en silencio sería peor que no armar el build.
export function resolveAppConfig(env: Env): ExpoConfig {
  const variant = env.APP_VARIANT?.trim() || undefined;
  if (variant !== undefined && variant !== "demo") {
    throw new Error(
      `APP_VARIANT="${variant}" is not a known variant. Use "demo" or leave it unset.`,
    );
  }
  if (env.EXPO_PUBLIC_DEMO === "1" && variant !== "demo") {
    throw new Error(
      "EXPO_PUBLIC_DEMO=1 needs APP_VARIANT=demo: a build with test data cannot use the production package.",
    );
  }
  // Un perfil que arma contra la API real exige su URL antes de compilar. La
  // URL cambia cada vez que se reinicia la demo, así que vive en una variable
  // de entorno de EAS y no en eas.json. `eas submit` evalúa esta config sin el
  // env del perfil, por eso la exigencia va tras una bandera y no tras la
  // variante.
  if (env.REQUIRE_API_URL === "1" && !env.EXPO_PUBLIC_API_URL?.trim()) {
    throw new Error(
      "EXPO_PUBLIC_API_URL is not defined for this build profile. Define it in EAS with " +
        "`eas env:create --environment preview --name EXPO_PUBLIC_API_URL --value <https url> --visibility plaintext`, " +
        "or change it with `eas env:update --environment preview`.",
    );
  }
  if (variant !== "demo") return baseConfig;
  return {
    ...baseConfig,
    name: "TruckConnect DEMO",
    scheme: "truckconnect-demo",
    android: { ...baseConfig.android, package: `${PRODUCTION_PACKAGE}.demo` },
    ios: { ...baseConfig.ios, bundleIdentifier: `${PRODUCTION_PACKAGE}.demo` },
  };
}

export default (): ExpoConfig => resolveAppConfig(process.env);

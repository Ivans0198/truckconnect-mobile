import { resolveAppConfig } from "../../app.config";

const CAMERA_TEXT =
  "TruckConnect uses the camera to photograph deliveries and your compliance documents.";

type PluginEntry = string | [string, Record<string, unknown>];

function optionsOf(name: string): Record<string, unknown> | undefined {
  const plugins = resolveAppConfig({}).plugins as PluginEntry[];
  const entry = plugins.find(
    (plugin) => Array.isArray(plugin) && plugin[0] === name,
  );
  return Array.isArray(entry) ? entry[1] : undefined;
}

describe("camera permission in app.config.ts", () => {
  it("explains the camera for deliveries and documents, without audio", () => {
    expect(optionsOf("expo-camera")).toEqual({
      cameraPermission: CAMERA_TEXT,
      recordAudioAndroid: false,
      microphonePermission: false,
    });
  });

  it("uses the same text in the image picker", () => {
    expect(optionsOf("expo-image-picker")).toMatchObject({
      cameraPermission: CAMERA_TEXT,
    });
  });
});

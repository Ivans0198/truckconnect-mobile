import { Asset } from "expo-asset";
import * as DocumentPicker from "expo-document-picker";

import type { PickResult } from "./pick-file";

export type { PickedFile, PickResult } from "./pick-file";

// En Expo web no hay cámara: la foto fija de pruebas, como en el POD (E3),
// para que Playwright vea miniaturas.
const TEST_PHOTO = require("../../assets/test/pod-photo.jpg") as number;
const FALLBACK_FILE_MIME_TYPE = "application/octet-stream";

// Un test fija antes de cargar la página los permisos que quiere ver
// negados: `window.__truckconnectDeniedMedia = ["camera", "gallery"]`.
function isDenied(source: "camera" | "gallery"): boolean {
  const scope = globalThis as { __truckconnectDeniedMedia?: string[] };
  return scope.__truckconnectDeniedMedia?.includes(source) === true;
}

// Un test pide un archivo que la app rechaza, o un selector que falla:
// `window.__truckconnectPickedFile = { mimeType?, sizeBytes?, fails? }`.
type PickedOverride = {
  mimeType?: string;
  sizeBytes?: number;
  fails?: boolean;
};

function pickedOverride(): PickedOverride {
  const scope = globalThis as { __truckconnectPickedFile?: PickedOverride };
  return scope.__truckconnectPickedFile ?? {};
}

async function testPhoto(): Promise<PickResult> {
  const { uri } = Asset.fromModule(TEST_PHOTO);
  const body = await (await fetch(uri)).blob();
  return {
    kind: "picked",
    file: {
      uri,
      name: "pod-photo.jpg",
      mimeType: "image/jpeg",
      sizeBytes: body.size,
    },
  };
}

export async function takePhoto(): Promise<PickResult> {
  return isDenied("camera") ? { kind: "permission-denied" } : testPhoto();
}

export async function pickFromGallery(): Promise<PickResult> {
  if (isDenied("gallery")) return { kind: "permission-denied" };
  const { fails, ...changes } = pickedOverride();
  if (fails === true) throw new Error("The test picker failed");
  const result = await testPhoto();
  return result.kind === "picked"
    ? { kind: "picked", file: { ...result.file, ...changes } }
    : result;
}

export async function chooseFile(
  types: readonly string[],
): Promise<PickResult> {
  const result = await DocumentPicker.getDocumentAsync({ type: [...types] });
  const asset = result.assets?.[0];
  if (result.canceled || !asset) return { kind: "cancelled" };
  return {
    kind: "picked",
    file: {
      uri: asset.uri,
      name: asset.name,
      mimeType: asset.mimeType ?? FALLBACK_FILE_MIME_TYPE,
      sizeBytes: asset.size ?? 0,
    },
  };
}

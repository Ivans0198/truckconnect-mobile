import { Asset } from "expo-asset";
import * as DocumentPicker from "expo-document-picker";

import type { PickResult } from "./pick-file";

export type { PickedFile, PickResult } from "./pick-file";

// En Expo web no hay cámara: la foto fija de pruebas, como en el POD (E3),
// para que Playwright vea miniaturas.
const TEST_PHOTO = require("../../assets/test/pod-photo.jpg") as number;
const FALLBACK_FILE_MIME_TYPE = "application/octet-stream";

export async function takePhoto(): Promise<PickResult> {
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

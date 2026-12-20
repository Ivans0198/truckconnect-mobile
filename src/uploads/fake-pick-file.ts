import { Asset } from "expo-asset";
import { File, Paths } from "expo-file-system";

import type { PickResult } from "./pick-file";
import { setPickerOverride } from "./picker-override";

// Solo para el build de desarrollo con mocks: la galería y la cámara del sistema cambian con la
// versión de Android y los flujos de Maestro no las pueden manejar.
const PHOTO = require("../../assets/test/pod-photo.jpg") as number;
const PDF_TYPE = "application/pdf";
const PDF_NAME = "e2e-document.pdf";
const PDF_CONTENT =
  "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";

async function fakePhoto(): Promise<PickResult> {
  const { localUri } = await Asset.fromModule(PHOTO).downloadAsync();
  if (localUri === null) throw new Error("The fixture photo is not available");
  return {
    kind: "picked",
    file: {
      uri: localUri,
      name: "e2e-photo.jpg",
      mimeType: "image/jpeg",
      sizeBytes: new File(localUri).size,
    },
  };
}

async function fakeDocument(): Promise<PickResult> {
  const file = new File(Paths.cache, PDF_NAME);
  await file.write(PDF_CONTENT);
  return {
    kind: "picked",
    file: {
      uri: file.uri,
      name: PDF_NAME,
      mimeType: PDF_TYPE,
      sizeBytes: file.size,
    },
  };
}

export function installFakePicker(): void {
  setPickerOverride({
    photo: fakePhoto,
    file: (types) => (types.includes(PDF_TYPE) ? fakeDocument() : fakePhoto()),
  });
}

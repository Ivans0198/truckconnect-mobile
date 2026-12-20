import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";

import { pickerOverride } from "./picker-override";

// Un archivo elegido, con el tamaño que el contrato de subida pide.
export type PickedFile = {
  uri: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
};

export type PickResult =
  | { kind: "picked"; file: PickedFile }
  | { kind: "cancelled" }
  | { kind: "permission-denied" };

const PHOTO_QUALITY = 0.8;
const FALLBACK_PHOTO_NAME = "photo.jpg";
const FALLBACK_PHOTO_MIME_TYPE = "image/jpeg";
const FALLBACK_FILE_MIME_TYPE = "application/octet-stream";

// El selector no siempre trae el tamaño: `File` lo sabe (research R7).
function sizeOf(reported: number | undefined, uri: string): number {
  return reported ?? new File(uri).size;
}

function pickedImage(result: ImagePicker.ImagePickerResult): PickResult {
  const asset = result.assets?.[0];
  if (result.canceled || !asset) return { kind: "cancelled" };
  return {
    kind: "picked",
    file: {
      uri: asset.uri,
      name: asset.fileName ?? FALLBACK_PHOTO_NAME,
      mimeType: asset.mimeType ?? FALLBACK_PHOTO_MIME_TYPE,
      sizeBytes: sizeOf(asset.fileSize, asset.uri),
    },
  };
}

// Pide el permiso de cámara y abre la cámara del sistema. Quien la llama ya
// explicó por qué (CameraRationale): este es el único lugar que lo pide.
export async function takePhoto(): Promise<PickResult> {
  const fake = pickerOverride();
  if (fake) return fake.photo();

  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) return { kind: "permission-denied" };

  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ["images"],
    quality: PHOTO_QUALITY,
  });
  return pickedImage(result);
}

// La galería del sistema. `Compatible` hace que iOS entregue JPEG y no HEIC,
// que el admin no puede mostrar.
export async function pickFromGallery(): Promise<PickResult> {
  const fake = pickerOverride();
  if (fake) return fake.photo();

  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return { kind: "permission-denied" };

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: PHOTO_QUALITY,
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  return pickedImage(result);
}

export async function chooseFile(
  types: readonly string[],
): Promise<PickResult> {
  const fake = pickerOverride();
  if (fake) return fake.file(types);

  const result = await DocumentPicker.getDocumentAsync({
    type: [...types],
    copyToCacheDirectory: true,
  });
  const asset = result.assets?.[0];
  if (result.canceled || !asset) return { kind: "cancelled" };
  return {
    kind: "picked",
    file: {
      uri: asset.uri,
      name: asset.name,
      mimeType: asset.mimeType ?? FALLBACK_FILE_MIME_TYPE,
      sizeBytes: sizeOf(asset.size, asset.uri),
    },
  };
}

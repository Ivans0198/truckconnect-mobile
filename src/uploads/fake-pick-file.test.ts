import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";

import { files } from "@/test/file-system-double";

import { installFakePicker } from "./fake-pick-file";
import { chooseFile, pickFromGallery, takePhoto } from "./pick-file";
import { setPickerOverride } from "./picker-override";

jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("expo-image-picker", () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));
jest.mock("expo-asset", () => ({
  Asset: {
    fromModule: () => ({
      downloadAsync: async () => {
        const { files: disk } = jest.requireActual("@/test/file-system-double");
        disk.set("file:///cache/pod-photo.jpg", "photo-bytes");
        return { localUri: "file:///cache/pod-photo.jpg" };
      },
    }),
  },
}));

const photo = {
  kind: "picked",
  file: {
    uri: "file:///cache/pod-photo.jpg",
    name: "e2e-photo.jpg",
    mimeType: "image/jpeg",
    sizeBytes: 11,
  },
};

beforeEach(() => {
  jest.clearAllMocks();
  installFakePicker();
});

afterEach(() => setPickerOverride(null));

describe("the e2e picker", () => {
  it.each([
    ["the camera", takePhoto],
    ["the gallery", pickFromGallery],
  ])("answers %s with the fixture photo", async (_name, pick) => {
    expect(await pick()).toEqual(photo);
  });

  it("answers a document request with a PDF written on the phone", async () => {
    const result = await chooseFile(["application/pdf"]);

    if (result.kind !== "picked") throw new Error("Nothing was picked");
    expect(result.file).toMatchObject({
      name: "e2e-document.pdf",
      mimeType: "application/pdf",
    });
    expect(files.get(result.file.uri)).toMatch(/^%PDF-/);
    expect(result.file.sizeBytes).toBe(files.get(result.file.uri)?.length);
  });

  it("answers with the photo when a PDF is not accepted", async () => {
    expect(await chooseFile(["image/jpeg"])).toEqual(photo);
  });

  it("never opens anything of the system", async () => {
    await takePhoto();
    await pickFromGallery();
    await chooseFile(["application/pdf"]);

    expect(ImagePicker.requestCameraPermissionsAsync).not.toHaveBeenCalled();
    expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
    expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
    expect(DocumentPicker.getDocumentAsync).not.toHaveBeenCalled();
  });
});

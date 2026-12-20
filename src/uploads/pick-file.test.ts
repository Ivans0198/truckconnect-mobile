import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";

import { chooseFile, pickFromGallery, takePhoto } from "./pick-file";

jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("expo-image-picker", () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  UIImagePickerPreferredAssetRepresentationMode: { Compatible: "compatible" },
}));

const mockFileSize = jest.fn();
jest.mock("expo-file-system", () => ({
  Paths: { document: "file:///documents/" },
  File: jest.fn().mockImplementation(() => ({
    exists: false,
    write: jest.fn().mockResolvedValue(undefined),
    get size() {
      return mockFileSize();
    },
  })),
}));

const mockPermission = jest.mocked(ImagePicker.requestCameraPermissionsAsync);
const mockCamera = jest.mocked(ImagePicker.launchCameraAsync);
const mockDocuments = jest.mocked(DocumentPicker.getDocumentAsync);

const granted = { granted: true } as Awaited<
  ReturnType<typeof ImagePicker.requestCameraPermissionsAsync>
>;
const denied = { granted: false } as typeof granted;

beforeEach(() => {
  jest.clearAllMocks();
  mockFileSize.mockReturnValue(777);
});

describe("chooseFile", () => {
  it("opens the system picker with the types it receives", async () => {
    mockDocuments.mockResolvedValue({ canceled: true, assets: null });

    await chooseFile(["image/png", "application/pdf"]);

    expect(mockDocuments).toHaveBeenCalledWith(
      expect.objectContaining({ type: ["image/png", "application/pdf"] }),
    );
  });

  it("returns the file with the size the asset reports", async () => {
    mockDocuments.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///cache/policy.pdf",
          name: "policy.pdf",
          mimeType: "application/pdf",
          size: 2048,
        },
      ],
    } as Awaited<ReturnType<typeof DocumentPicker.getDocumentAsync>>);

    expect(await chooseFile(["application/pdf"])).toEqual({
      kind: "picked",
      file: {
        uri: "file:///cache/policy.pdf",
        name: "policy.pdf",
        mimeType: "application/pdf",
        sizeBytes: 2048,
      },
    });
  });

  it("reads the size from the file when the asset has none", async () => {
    mockDocuments.mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///cache/a.pdf", name: "a.pdf" }],
    } as Awaited<ReturnType<typeof DocumentPicker.getDocumentAsync>>);

    const result = await chooseFile(["application/pdf"]);

    expect(result).toMatchObject({
      kind: "picked",
      file: { sizeBytes: 777, mimeType: "application/octet-stream" },
    });
  });

  it("is cancelled when the driver backs out", async () => {
    mockDocuments.mockResolvedValue({ canceled: true, assets: null });

    expect(await chooseFile(["application/pdf"])).toEqual({
      kind: "cancelled",
    });
  });
});

describe("takePhoto", () => {
  it("is permission-denied without asking the camera to open", async () => {
    mockPermission.mockResolvedValue(denied);

    expect(await takePhoto()).toEqual({ kind: "permission-denied" });
    expect(mockCamera).not.toHaveBeenCalled();
  });

  it("returns the photo with the size the asset reports", async () => {
    mockPermission.mockResolvedValue(granted);
    mockCamera.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///cache/shot.jpg",
          fileName: "shot.jpg",
          mimeType: "image/jpeg",
          fileSize: 4096,
        },
      ],
    } as Awaited<ReturnType<typeof ImagePicker.launchCameraAsync>>);

    expect(await takePhoto()).toEqual({
      kind: "picked",
      file: {
        uri: "file:///cache/shot.jpg",
        name: "shot.jpg",
        mimeType: "image/jpeg",
        sizeBytes: 4096,
      },
    });
  });

  it("reads the size from the file when the asset has none", async () => {
    mockPermission.mockResolvedValue(granted);
    mockCamera.mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///cache/shot.jpg" }],
    } as Awaited<ReturnType<typeof ImagePicker.launchCameraAsync>>);

    expect(await takePhoto()).toMatchObject({
      kind: "picked",
      file: { name: "photo.jpg", mimeType: "image/jpeg", sizeBytes: 777 },
    });
  });

  it("is cancelled when the driver closes the camera", async () => {
    mockPermission.mockResolvedValue(granted);
    mockCamera.mockResolvedValue({ canceled: true, assets: null });

    expect(await takePhoto()).toEqual({ kind: "cancelled" });
  });
});

describe("pickFromGallery", () => {
  const permission = jest.mocked(
    ImagePicker.requestMediaLibraryPermissionsAsync,
  );
  const library = jest.mocked(ImagePicker.launchImageLibraryAsync);

  it("is permission-denied without opening the gallery", async () => {
    permission.mockResolvedValue(denied);

    expect(await pickFromGallery()).toEqual({ kind: "permission-denied" });
    expect(library).not.toHaveBeenCalled();
  });

  it("asks iOS for a compatible format, so a HEIC photo arrives as JPEG", async () => {
    permission.mockResolvedValue(granted);
    library.mockResolvedValue({ canceled: true, assets: null });

    expect(await pickFromGallery()).toEqual({ kind: "cancelled" });
    expect(library).toHaveBeenCalledWith(
      expect.objectContaining({
        preferredAssetRepresentationMode: "compatible",
      }),
    );
  });
});

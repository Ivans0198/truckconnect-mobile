import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";
import { Linking } from "react-native";

import { chooseFile, takePhoto } from "@/uploads/pick-file";

import { EvidenceSection } from "./evidence-section";
import type { EvidenceFile } from "./types";

jest.mock("@/uploads/pick-file", () => ({
  takePhoto: jest.fn(),
  chooseFile: jest.fn(),
}));

const mockTakePhoto = jest.mocked(takePhoto);
const mockChooseFile = jest.mocked(chooseFile);

const PHOTO: EvidenceFile = {
  uri: "file:///cache/photo.jpg",
  name: "photo.jpg",
  mimeType: "image/jpeg",
  sizeBytes: 250_000,
};
const PDF: EvidenceFile = {
  uri: "file:///cache/report.pdf",
  name: "report.pdf",
  mimeType: "application/pdf",
  sizeBytes: 90_000,
};

function file(n: number): EvidenceFile {
  return { ...PHOTO, uri: `file:///cache/${n}.jpg`, name: `shot-${n}.jpg` };
}

function Host({
  initial = [],
}: {
  initial?: EvidenceFile[];
}): React.JSX.Element {
  const [evidence, setEvidence] = useState(initial);
  return (
    <EvidenceSection
      evidence={evidence}
      onAdd={(added) => setEvidence((current) => [...current, added])}
      onRemove={(index) =>
        setEvidence((current) => current.filter((_, i) => i !== index))
      }
    />
  );
}

const button = (name: string) => screen.getByRole("button", { name });

beforeEach(() => {
  jest.resetAllMocks();
});

describe("EvidenceSection: the camera", () => {
  it("explains the camera before it asks for the permission", async () => {
    await render(<Host />);

    await fireEvent.press(button("Take photo"));

    expect(
      screen.getByText(/TruckConnect needs the camera to photograph/),
    ).toBeOnTheScreen();
    expect(mockTakePhoto).not.toHaveBeenCalled();
  });

  it("opens the camera after Continue and shows the photo as a thumbnail", async () => {
    mockTakePhoto.mockResolvedValue({ kind: "picked", file: PHOTO });
    await render(<Host />);

    await fireEvent.press(button("Take photo"));
    await fireEvent.press(button("Continue"));

    expect(await screen.findByText("photo.jpg")).toBeOnTheScreen();
    expect(screen.getByLabelText("Preview of photo.jpg")).toBeOnTheScreen();
    expect(screen.getByText("1 of 5")).toBeOnTheScreen();
  });

  it("goes back to the buttons with Not now, without asking", async () => {
    await render(<Host />);

    await fireEvent.press(button("Take photo"));
    await fireEvent.press(button("Not now"));

    expect(button("Take photo")).toBeOnTheScreen();
    expect(mockTakePhoto).not.toHaveBeenCalled();
  });

  it("explains how to enable the camera and offers the settings when it is denied", async () => {
    mockTakePhoto.mockResolvedValue({ kind: "permission-denied" });
    const openSettings = jest
      .spyOn(Linking, "openSettings")
      .mockResolvedValue(undefined);
    await render(<Host />);

    await fireEvent.press(button("Take photo"));
    await fireEvent.press(button("Continue"));

    expect(await screen.findByText(/Camera access is off/)).toBeOnTheScreen();
    await fireEvent.press(button("Open settings"));
    expect(openSettings).toHaveBeenCalledTimes(1);
    expect(button("Choose file")).toBeEnabled();
  });
});

describe("EvidenceSection: choosing a file", () => {
  it("asks the picker for photos and PDFs only", async () => {
    mockChooseFile.mockResolvedValue({ kind: "cancelled" });
    await render(<Host />);

    await fireEvent.press(button("Choose file"));

    expect(mockChooseFile).toHaveBeenCalledWith([
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/pdf",
    ]);
  });

  it("shows a PDF with its name and a PDF icon instead of a picture", async () => {
    mockChooseFile.mockResolvedValue({ kind: "picked", file: PDF });
    await render(<Host />);

    await fireEvent.press(button("Choose file"));

    expect(await screen.findByText("report.pdf")).toBeOnTheScreen();
    expect(screen.getByLabelText("PDF file")).toBeOnTheScreen();
    expect(screen.queryByLabelText(/Preview of/)).not.toBeOnTheScreen();
  });

  it("rejects a file type outside JPEG, PNG, WebP and PDF and says why", async () => {
    mockChooseFile.mockResolvedValue({
      kind: "picked",
      file: {
        ...PDF,
        name: "clip.mp4",
        mimeType: "video/mp4" as EvidenceFile["mimeType"],
      },
    });
    await render(<Host />);

    await fireEvent.press(button("Choose file"));

    expect(
      await screen.findByText(/Use a JPEG, PNG, WebP or PDF file/),
    ).toBeOnTheScreen();
    expect(screen.queryByText("clip.mp4")).not.toBeOnTheScreen();
    expect(screen.getByText("0 of 5")).toBeOnTheScreen();
  });

  it("accepts a file of exactly 10 MB and rejects one byte more", async () => {
    mockChooseFile.mockResolvedValueOnce({
      kind: "picked",
      file: { ...PDF, name: "exact.pdf", sizeBytes: 10_485_760 },
    });
    mockChooseFile.mockResolvedValueOnce({
      kind: "picked",
      file: { ...PDF, name: "big.pdf", sizeBytes: 10_485_761 },
    });
    await render(<Host />);

    await fireEvent.press(button("Choose file"));
    expect(await screen.findByText("exact.pdf")).toBeOnTheScreen();
    await fireEvent.press(button("Choose file"));

    expect(await screen.findByText(/larger than 10 MB/)).toBeOnTheScreen();
    expect(screen.queryByText("big.pdf")).not.toBeOnTheScreen();
  });

  it("tells the driver when the picker fails and keeps what was attached", async () => {
    mockChooseFile.mockRejectedValue(new Error("picker crashed"));
    await render(<Host initial={[file(1)]} />);

    await fireEvent.press(button("Choose file"));

    expect(await screen.findByText(/Could not open that/)).toBeOnTheScreen();
    expect(screen.getByText("shot-1.jpg")).toBeOnTheScreen();
  });
});

describe("EvidenceSection: the limit and removing", () => {
  it("counts the files out of 5", async () => {
    await render(<Host initial={[file(1), file(2), file(3)]} />);

    expect(screen.getByText("3 of 5")).toBeOnTheScreen();
    expect(button("Take photo")).toBeEnabled();
  });

  it("disables both buttons at 5 files and says Maximum 5 files", async () => {
    await render(<Host initial={[1, 2, 3, 4, 5].map(file)} />);

    expect(screen.getByText("5 of 5")).toBeOnTheScreen();
    expect(button("Take photo")).toBeDisabled();
    expect(button("Choose file")).toBeDisabled();
    expect(screen.getByText("Maximum 5 files")).toBeOnTheScreen();
  });

  it("removes a file with its X", async () => {
    await render(<Host initial={[file(1), file(2)]} />);

    await fireEvent.press(button("Remove shot-1.jpg"));

    expect(screen.queryByText("shot-1.jpg")).not.toBeOnTheScreen();
    expect(screen.getByText("shot-2.jpg")).toBeOnTheScreen();
    expect(screen.getByText("1 of 5")).toBeOnTheScreen();
  });
});

import { waitFor } from "@testing-library/react-native";

import { directories, failingUris, files } from "@/test/file-system-double";

import {
  discardDraft,
  draftKeyOf,
  releaseDraft,
  usePodDraftStore,
} from "./draft-store";
import type { CapturedFile } from "./types";

const DRAFTS_FILE = "file:///documents/pod-drafts.json";
const ORDER = { driverId: "driver-1", orderId: "order-1" };
const FOLDER = "file:///documents/pod/driver-1/order-1/";

const photo: CapturedFile = {
  uri: `${FOLDER}photo.jpg`,
  mimeType: "image/jpeg",
  capturedAt: "2026-11-30T01:00:00.000Z",
};
const signature: CapturedFile = {
  uri: `${FOLDER}signature.png`,
  mimeType: "image/png",
  capturedAt: "2026-11-30T01:02:00.000Z",
};

function draftOf(key = ORDER) {
  return usePodDraftStore.getState().drafts[draftKeyOf(key)];
}

function startDraft(key = ORDER) {
  usePodDraftStore.getState().createDraft({ ...key, photo });
}

beforeEach(() => {
  usePodDraftStore.setState({ drafts: {} });
});

describe("pod draft store", () => {
  it("creates a draft on the photo step with the photo and nothing else", () => {
    startDraft();

    expect(draftOf()).toEqual({
      ...ORDER,
      step: "photo",
      photo,
      signature: null,
      receiverName: "",
      receiverRole: "",
      notes: "",
      expiresAt: null,
    });
  });

  it("keeps one draft per driver and order", () => {
    startDraft();
    usePodDraftStore.getState().setNotes(ORDER, "Left at dock 3");
    const retaken = { ...photo, capturedAt: "2026-11-30T01:05:00.000Z" };

    usePodDraftStore.getState().createDraft({ ...ORDER, photo: retaken });
    startDraft({ driverId: "driver-2", orderId: "order-1" });
    startDraft({ driverId: "driver-1", orderId: "order-2" });

    expect(Object.keys(usePodDraftStore.getState().drafts)).toHaveLength(3);
    expect(draftOf()?.photo).toEqual(retaken);
    expect(draftOf()?.notes).toBe("");
  });

  it("changes the step, signature, receiver and notes", () => {
    startDraft();
    const store = usePodDraftStore.getState();

    store.setStep(ORDER, "signature");
    store.setSignature(ORDER, signature);
    store.setReceiver(ORDER, { name: "Sam Lee", role: "Dock manager" });
    store.setNotes(ORDER, "Two pallets damaged");

    expect(draftOf()).toMatchObject({
      step: "signature",
      signature,
      receiverName: "Sam Lee",
      receiverRole: "Dock manager",
      notes: "Two pallets damaged",
    });
  });

  it("returns a new state and a new draft on every change", () => {
    startDraft();
    const store = usePodDraftStore.getState();
    const drafts = store.drafts;
    const draft = draftOf();

    store.setStep(ORDER, "confirm");
    store.setSignature(ORDER, signature);
    store.setReceiver(ORDER, { name: "Sam", role: "" });
    store.setNotes(ORDER, "ok");

    expect(usePodDraftStore.getState().drafts).not.toBe(drafts);
    expect(draft?.step).toBe("photo");
    expect(draft?.signature).toBeNull();
    expect(draft?.receiverName).toBe("");
    expect(draft?.notes).toBe("");
  });

  it("ignores a change for an order with no draft", () => {
    usePodDraftStore.getState().setNotes(ORDER, "nothing to attach to");

    expect(usePodDraftStore.getState().drafts).toEqual({});
  });

  it("discards the draft and its files", async () => {
    startDraft();
    directories.add(FOLDER);
    files.set(`${FOLDER}photo.jpg`, "jpeg-bytes");

    await discardDraft(ORDER);

    expect(draftOf()).toBeUndefined();
    expect(files.has(`${FOLDER}photo.jpg`)).toBe(false);
    expect(directories.has(FOLDER)).toBe(false);
  });

  it("keeps the draft when its files cannot be deleted", async () => {
    startDraft();
    directories.add(FOLDER);
    failingUris.add(FOLDER);

    await expect(discardDraft(ORDER)).rejects.toThrow(FOLDER);

    expect(draftOf()).toBeDefined();
  });

  it("releases the draft and leaves the files for the queued POD", () => {
    startDraft();
    directories.add(FOLDER);
    files.set(`${FOLDER}photo.jpg`, "jpeg-bytes");

    releaseDraft(ORDER);

    expect(draftOf()).toBeUndefined();
    expect(files.get(`${FOLDER}photo.jpg`)).toBe("jpeg-bytes");
  });

  it("writes to pod-drafts.json and reads the draft back", async () => {
    startDraft();
    await waitFor(() => expect(files.get(DRAFTS_FILE)).toContain("order-1"));

    usePodDraftStore.setState({ drafts: {} });
    await usePodDraftStore.persist.rehydrate();

    expect(draftOf()?.photo).toEqual(photo);
  });
});

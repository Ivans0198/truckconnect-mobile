import { waitFor } from "@testing-library/react-native";

import { directories, failingUris, files } from "@/test/file-system-double";

import { queuedPod } from "@/test/queue-fixtures";
import { atDeliveryOrder, cancelledOrder } from "@/test/order-fixtures";

import {
  discardDraft,
  draftKeyOf,
  expireDraft,
  purgeExpiredDrafts,
  releaseDraft,
  restoreRejectedPod,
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

describe("a POD that comes back from the queue", () => {
  const NOW = Date.parse("2026-12-01T00:00:00.000Z");
  const WEEK_MS = 7 * 86_400_000;
  const pod = queuedPod({
    driverId: ORDER.driverId,
    orderId: ORDER.orderId,
    files: { photo, signature },
    receiver: { name: "Sam Lee", role: "Dock manager" },
    notes: "Two pallets damaged",
    keys: { photo: "pod/photo-key", signature: null },
  });

  it("becomes the draft of the order at step 3 with everything loaded and no upload keys", () => {
    restoreRejectedPod(pod, atDeliveryOrder, NOW);

    expect(draftOf()).toEqual({
      ...ORDER,
      step: "confirm",
      photo,
      signature,
      receiverName: "Sam Lee",
      receiverRole: "Dock manager",
      notes: "Two pallets damaged",
      expiresAt: null,
    });
  });

  it("fills the empty role and notes with empty text", () => {
    restoreRejectedPod(
      { ...pod, receiver: { name: "Sam", role: null }, notes: null },
      atDeliveryOrder,
      NOW,
    );

    expect(draftOf()).toMatchObject({ receiverRole: "", notes: "" });
  });

  it("replaces a previous draft of the order", () => {
    startDraft();
    usePodDraftStore.getState().setNotes(ORDER, "an older note");

    restoreRejectedPod(pod, atDeliveryOrder, NOW);

    expect(draftOf()?.notes).toBe("Two pallets damaged");
    expect(Object.keys(usePodDraftStore.getState().drafts)).toHaveLength(1);
  });

  it.each([
    ["cancelled", cancelledOrder],
    ["unknown", null],
  ])("expires in 7 days when the order is %s", (_name, order) => {
    restoreRejectedPod(pod, order, NOW);

    expect(draftOf()?.expiresAt).toBe(new Date(NOW + WEEK_MS).toISOString());
  });

  it("expires a draft that a rejection with a connection left behind", () => {
    startDraft();

    expireDraft(ORDER, NOW);

    expect(draftOf()?.expiresAt).toBe(new Date(NOW + WEEK_MS).toISOString());
  });

  it("stops expiring when the driver reopens the flow (FR-028)", () => {
    restoreRejectedPod(pod, cancelledOrder, NOW);

    usePodDraftStore.getState().keepDraft(ORDER);

    expect(draftOf()?.expiresAt).toBeNull();
  });

  describe("purgeExpiredDrafts", () => {
    const OTHER = { driverId: "driver-1", orderId: "order-2" };
    const OTHER_FOLDER = "file:///documents/pod/driver-1/order-2/";

    it("deletes the expired drafts with their folder and keeps the rest", async () => {
      restoreRejectedPod(pod, cancelledOrder, NOW);
      directories.add(FOLDER);
      files.set(`${FOLDER}photo.jpg`, "bytes");
      startDraft(OTHER);
      directories.add(OTHER_FOLDER);

      await purgeExpiredDrafts(NOW + WEEK_MS);

      expect(draftOf()).toBeUndefined();
      expect(directories.has(FOLDER)).toBe(false);
      expect(files.has(`${FOLDER}photo.jpg`)).toBe(false);
      expect(draftOf(OTHER)).toBeDefined();
      expect(directories.has(OTHER_FOLDER)).toBe(true);
    });

    it("keeps a draft that has not expired yet and one that never does", async () => {
      restoreRejectedPod(pod, cancelledOrder, NOW);
      startDraft(OTHER);

      await purgeExpiredDrafts(NOW + WEEK_MS - 1);

      expect(draftOf()).toBeDefined();
      expect(draftOf(OTHER)).toBeDefined();
    });

    it("keeps the draft when its folder cannot be deleted, to try again", async () => {
      const logged = jest.spyOn(console, "error").mockImplementation(() => {});
      restoreRejectedPod(pod, cancelledOrder, NOW);
      directories.add(FOLDER);
      failingUris.add(FOLDER);

      await purgeExpiredDrafts(NOW + WEEK_MS);

      expect(draftOf()).toBeDefined();
      logged.mockRestore();
    });
  });
});

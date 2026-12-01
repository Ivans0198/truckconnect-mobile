import { waitFor } from "@testing-library/react-native";

import { useSessionStore } from "@/auth/session-store";
import { useQueueStore } from "@/offline/queue-store";
import { directories, failingUris, files } from "@/test/file-system-double";
import { queuedIncident } from "@/test/queue-fixtures";

import {
  discardDraft,
  purgeExpiredIncidentDrafts,
  restoreRejectedIncident,
  useIncidentDraftStore,
} from "./draft-store";

const retention = { days: 15 };
jest.mock("./config", () => ({
  get INCIDENT_DRAFT_RETENTION_DAYS() {
    return retention.days;
  },
}));

const DRAFTS_FILE = "file:///documents/incident-drafts.json";
const NOW = Date.parse("2026-12-01T00:00:00.000Z");
const DAY_MS = 86_400_000;
const MESSAGE = "The order is not yours.";

function setRetentionDays(days: number): void {
  retention.days = days;
}

function folderOf(driverId: string, id: string): string {
  return `file:///documents/incidents/${driverId}/${id}/`;
}

function rejectedAction(id = "report-1") {
  const folder = folderOf("driver-1", id);
  return queuedIncident({
    id,
    driverId: "driver-1",
    orderId: "order-1",
    body: {
      title: "Flat tyre",
      reason: "OTHER",
      reasonOther: "Dock gate stuck",
      description: "The gate would not open for ten minutes.",
      orderId: "order-1",
    },
    files: [
      {
        uri: `${folder}1.jpg`,
        name: "gate.jpg",
        mimeType: "image/jpeg",
        sizeBytes: 2048,
        fileKey: "incidents/old-key",
      },
    ],
  });
}

function draftOf(id = "report-1") {
  return useIncidentDraftStore.getState().drafts[id];
}

function putFolder(driverId: string, id: string): void {
  directories.add(folderOf(driverId, id));
  files.set(`${folderOf(driverId, id)}1.jpg`, "bytes");
}

beforeEach(() => {
  setRetentionDays(15);
  useIncidentDraftStore.setState({ drafts: {}, openDraftId: null });
  useQueueStore.setState({ notices: [] });
});

describe("restoreRejectedIncident", () => {
  it("creates a draft with the action id, the fields, the message and no keys", () => {
    restoreRejectedIncident(rejectedAction(), MESSAGE, NOW);

    expect(draftOf()).toEqual({
      id: "report-1",
      driverId: "driver-1",
      form: {
        title: "Flat tyre",
        reason: "OTHER",
        reasonOther: "Dock gate stuck",
        description: "The gate would not open for ten minutes.",
        orderId: "order-1",
      },
      evidence: [
        {
          uri: `${folderOf("driver-1", "report-1")}1.jpg`,
          name: "gate.jpg",
          mimeType: "image/jpeg",
          sizeBytes: 2048,
        },
      ],
      rejectedAt: new Date(NOW).toISOString(),
      expiresAt: new Date(NOW + 15 * DAY_MS).toISOString(),
      message: MESSAGE,
    });
  });

  it("uses an empty reasonOther and no order when the report had none", () => {
    const action = queuedIncident({ id: "report-2", orderId: null });

    restoreRejectedIncident(action, MESSAGE, NOW);

    expect(draftOf("report-2")?.form).toMatchObject({
      reasonOther: "",
      orderId: null,
    });
  });

  it.each([15, 30])("expires %p days after the rejection", (days) => {
    setRetentionDays(days);

    restoreRejectedIncident(rejectedAction(), MESSAGE, NOW);

    expect(draftOf()?.expiresAt).toBe(
      new Date(NOW + days * DAY_MS).toISOString(),
    );
  });

  it("does not mutate the previous state", () => {
    const before = useIncidentDraftStore.getState().drafts;

    restoreRejectedIncident(rejectedAction(), MESSAGE, NOW);

    expect(before).toEqual({});
    expect(useIncidentDraftStore.getState().drafts).not.toBe(before);
  });

  it("writes to incident-drafts.json and reads the draft back with the same expiry", async () => {
    restoreRejectedIncident(rejectedAction(), MESSAGE, NOW);
    const expiresAt = draftOf()?.expiresAt;
    await waitFor(() => expect(files.get(DRAFTS_FILE)).toContain("report-1"));

    setRetentionDays(30);
    useIncidentDraftStore.setState({ drafts: {} });
    await useIncidentDraftStore.persist.rehydrate();

    expect(draftOf()?.expiresAt).toBe(expiresAt);
  });

  it("survives a logout", () => {
    restoreRejectedIncident(rejectedAction(), MESSAGE, NOW);

    useSessionStore.getState().signOut(null);

    expect(draftOf()).toBeDefined();
  });
});

describe("removing a draft", () => {
  it("removeDraft drops it and leaves the files alone", () => {
    restoreRejectedIncident(rejectedAction(), MESSAGE, NOW);
    putFolder("driver-1", "report-1");

    useIncidentDraftStore.getState().removeDraft("report-1");

    expect(draftOf()).toBeUndefined();
    expect(files.has(`${folderOf("driver-1", "report-1")}1.jpg`)).toBe(true);
  });

  it("discardDraft drops it and deletes its folder", async () => {
    restoreRejectedIncident(rejectedAction(), MESSAGE, NOW);
    putFolder("driver-1", "report-1");

    await discardDraft("report-1");

    expect(draftOf()).toBeUndefined();
    expect(directories.has(folderOf("driver-1", "report-1"))).toBe(false);
    expect(files.has(`${folderOf("driver-1", "report-1")}1.jpg`)).toBe(false);
  });

  it("discardDraft keeps the draft when the disk fails, so it can be retried", async () => {
    restoreRejectedIncident(rejectedAction(), MESSAGE, NOW);
    putFolder("driver-1", "report-1");
    failingUris.add(folderOf("driver-1", "report-1"));

    await expect(discardDraft("report-1")).rejects.toThrow();

    expect(draftOf()).toBeDefined();
  });

  it("removeDraft does not mutate the previous state", () => {
    restoreRejectedIncident(rejectedAction(), MESSAGE, NOW);
    const before = useIncidentDraftStore.getState().drafts;

    useIncidentDraftStore.getState().removeDraft("report-1");

    expect(before["report-1"]).toBeDefined();
  });
});

describe("setOpenDraft", () => {
  it("says which draft is open in the form", () => {
    useIncidentDraftStore.getState().setOpenDraft("report-1");
    expect(useIncidentDraftStore.getState().openDraftId).toBe("report-1");

    useIncidentDraftStore.getState().setOpenDraft(null);
    expect(useIncidentDraftStore.getState().openDraftId).toBeNull();
  });
});

describe("purgeExpiredIncidentDrafts", () => {
  function restoreAt(id: string, rejectedAt: number): void {
    restoreRejectedIncident(rejectedAction(id), MESSAGE, rejectedAt);
    putFolder("driver-1", id);
  }

  it("deletes the expired drafts with their folder and keeps the current ones", async () => {
    restoreAt("old", NOW - 16 * DAY_MS);
    restoreAt("fresh", NOW - DAY_MS);

    await purgeExpiredIncidentDrafts(NOW, { keep: null });

    expect(draftOf("old")).toBeUndefined();
    expect(directories.has(folderOf("driver-1", "old"))).toBe(false);
    expect(draftOf("fresh")).toBeDefined();
    expect(files.has(`${folderOf("driver-1", "fresh")}1.jpg`)).toBe(true);
  });

  it("deletes a draft exactly at its expiry", async () => {
    restoreAt("edge", NOW - 15 * DAY_MS);

    await purgeExpiredIncidentDrafts(NOW, { keep: null });

    expect(draftOf("edge")).toBeUndefined();
  });

  it("keeps the draft open in the form even when expired", async () => {
    restoreAt("open", NOW - 20 * DAY_MS);
    restoreAt("other", NOW - 20 * DAY_MS);

    await purgeExpiredIncidentDrafts(NOW, { keep: "open" });

    expect(draftOf("open")).toBeDefined();
    expect(draftOf("other")).toBeUndefined();
  });

  it("removes the incident notice of a draft it deletes", async () => {
    restoreAt("old", NOW - 20 * DAY_MS);
    restoreAt("fresh", NOW - DAY_MS);
    useQueueStore.getState().addNotice({
      subject: "incident",
      draftId: "old",
      message: MESSAGE,
    });
    useQueueStore.getState().addNotice({
      subject: "incident",
      draftId: "fresh",
      message: MESSAGE,
    });

    await purgeExpiredIncidentDrafts(NOW, { keep: null });

    expect(useQueueStore.getState().notices).toEqual([
      { subject: "incident", draftId: "fresh", message: MESSAGE },
    ]);
  });

  it("keeps a draft whose folder cannot be deleted and goes on with the rest", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    restoreAt("stuck", NOW - 20 * DAY_MS);
    restoreAt("old", NOW - 20 * DAY_MS);
    failingUris.add(folderOf("driver-1", "stuck"));

    await purgeExpiredIncidentDrafts(NOW, { keep: null });

    expect(draftOf("stuck")).toBeDefined();
    expect(draftOf("old")).toBeUndefined();
    error.mockRestore();
  });
});

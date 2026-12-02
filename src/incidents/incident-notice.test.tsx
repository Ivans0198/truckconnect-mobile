import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";

import { useQueueStore } from "@/offline/queue-store";
import { rejectedDraft, seedDrafts } from "@/test/incident-draft-fixtures";
import { renderWithQuery } from "@/test/render";

import { useIncidentDraftStore } from "./draft-store";
import { IncidentNotices } from "./incident-notice";

const MESSAGE =
  'Your report "Report r1" was not accepted: The order is no longer yours. Open it to fix and send it again. It will be deleted in 15 days if you don\'t send it.';
const onOpen = jest.fn();

beforeEach(() => {
  onOpen.mockClear();
  useQueueStore.setState({ actions: [], notices: [] });
  seedDrafts(rejectedDraft("r1", 15));
});

function addNotice(draftId = "r1", message = MESSAGE): void {
  useQueueStore.getState().addNotice({ subject: "incident", draftId, message });
}

describe("IncidentNotices", () => {
  it("shows the message of the back and the days left in a live region", async () => {
    addNotice();
    await renderWithQuery(<IncidentNotices onOpen={onOpen} />);

    const message = await screen.findByText(MESSAGE);
    expect(message).toBeOnTheScreen();
    expect(screen.getByLabelText("Report not sent")).toHaveProp(
      "accessibilityLiveRegion",
      "polite",
    );
  });

  it("opens the draft from Open report", async () => {
    addNotice();
    await renderWithQuery(<IncidentNotices onOpen={onOpen} />);

    fireEvent.press(await screen.findByRole("button", { name: "Open report" }));

    expect(onOpen).toHaveBeenCalledWith("r1");
  });

  it("closes the notice and keeps the draft", async () => {
    addNotice();
    await renderWithQuery(<IncidentNotices onOpen={onOpen} />);

    await fireEvent.press(
      await screen.findByRole("button", { name: "Dismiss" }),
    );

    await waitFor(() =>
      expect(screen.queryByText(MESSAGE)).not.toBeOnTheScreen(),
    );
    expect(useQueueStore.getState().notices).toEqual([]);
    expect(useIncidentDraftStore.getState().drafts.r1).toBeDefined();
  });

  it("never shows an order notice", async () => {
    useQueueStore.getState().addNotice({
      subject: "order",
      orderId: "o1",
      orderNumber: "TC-1",
      message: "The order moved on.",
    });
    await renderWithQuery(<IncidentNotices onOpen={onOpen} />);

    expect(screen.queryByText("The order moved on.")).not.toBeOnTheScreen();
  });

  it("hides the notice of a draft that is gone or belongs to another driver", async () => {
    addNotice("gone");
    seedDrafts(
      rejectedDraft("r1", 15),
      rejectedDraft("other", 15, { driverId: "another-driver" }),
    );
    addNotice("other", "Not yours.");
    await renderWithQuery(<IncidentNotices onOpen={onOpen} />);

    await act(async () => {});
    expect(screen.queryByText("Not yours.")).not.toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Open report" })).toBeNull();
  });
});

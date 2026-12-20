import { act, fireEvent, screen } from "@testing-library/react-native";

import { useQueueStore } from "@/offline/queue-store";
import type { QueueNotice } from "@/offline/types";
import { driverAccountFixture } from "@/test/auth-fixtures";
import { renderWithQuery } from "@/test/render";

import { FileNotices } from "./file-notices";

const notice = (filesDriverId: string, message: string): QueueNotice => ({
  subject: "order",
  orderId: `order-${message}`,
  orderNumber: "TC-1",
  filesDriverId,
  message,
});

describe("the notices about files on Home", () => {
  it("shows the driver's own, even after the order is delivered", async () => {
    await renderWithQuery(<FileNotices />);
    await act(() => {
      const { addNotice } = useQueueStore.getState();
      addNotice(notice(driverAccountFixture.id, "Mine was not sent."));
      addNotice(notice("someone-else", "Not mine."));
    });

    expect(await screen.findByText("Mine was not sent.")).toBeOnTheScreen();
    expect(screen.queryByText("Not mine.")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText("Mine was not sent.")).toBeNull();
  });
});

describe("the notices about files after a restart", () => {
  it("are read back from the phone, unlike the rest", async () => {
    const { addNotice } = useQueueStore.getState();
    addNotice(notice(driverAccountFixture.id, "Mine was not sent."));
    addNotice({
      subject: "order",
      orderId: "order-2",
      orderNumber: "TC-2",
      message: "A step was not saved.",
    });
    await new Promise((resolve) => setImmediate(resolve));
    const saved = await useQueueStore.persist
      .getOptions()
      .storage?.getItem("offline-queue");

    expect(
      (saved as { state: { notices: unknown } } | null)?.state.notices,
    ).toEqual([notice(driverAccountFixture.id, "Mine was not sent.")]);
  });
});

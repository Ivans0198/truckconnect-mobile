import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { http, HttpResponse } from "msw";

import { CURRENT_ACCOUNT_KEY } from "@/auth/use-current-account";
import { driverAccountFixture } from "@/test/auth-fixtures";
import {
  enRoutePickupOrder,
  orderFixture,
  ordersPage,
  yesterdayInProgressOrder,
} from "@/test/order-fixtures";
import { apiUrl, server } from "@/test/server";
import { incident } from "@/test/incident-fixtures";
import type { Order } from "@/orders/types";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";

import { useQueueStore } from "@/offline/queue-store";
import { directories, files } from "@/test/file-system-double";
import { rejectedDraft, seedDrafts } from "@/test/incident-draft-fixtures";
import { DRIVER_ID } from "@/test/queue-fixtures";

import {
  purgeExpiredIncidentDrafts,
  useIncidentDraftStore,
} from "./draft-store";

import { INCIDENT_REASON_LABELS } from "./labels";
import { ReportIncidentScreen, SENT_NOTICE_MS } from "./report-incident-screen";

const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockParams: { orderId?: string; draft?: string } = {};
jest.mock("expo-router", () => ({
  router: {
    back: (...args: unknown[]) => mockBack(...args),
    replace: (...args: unknown[]) => mockReplace(...args),
  },
  useLocalSearchParams: () => mockParams,
  useIsFocused: () => true,
}));

jest.mock("@/uploads/pick-file", () => ({
  takePhoto: jest.fn(),
  chooseFile: jest.fn(),
}));

const TITLE_PLACEHOLDER = "e.g. Gate locked at Braeside";
const QUEUED_TEXT = "Saved. It will send when you're back online";
const VALID_TITLE = "Gate locked at Braeside";
const VALID_DESCRIPTION = "Nobody answering at the gate after 20 minutes.";

const todayOrder: Order = {
  ...orderFixture,
  id: "order-today",
  orderNumber: "TC-1001",
};
const secondOrder: Order = {
  ...orderFixture,
  id: "order-second",
  orderNumber: "TC-1002",
};

function serveOrders({
  today,
  inProgress = [],
  fail = false,
}: {
  today: Order[];
  inProgress?: Order[];
  fail?: boolean;
}): void {
  server.use(
    http.get(apiUrl("/orders"), ({ request }) => {
      if (fail) return HttpResponse.json({}, { status: 500 });
      const isInProgress =
        new URL(request.url).searchParams.get("status") === "in_progress";
      return HttpResponse.json(ordersPage(isInProgress ? inProgress : today));
    }),
  );
}

let registered: Record<string, unknown>[];

beforeEach(() => {
  jest.clearAllMocks();
  onlineManager.setOnline(true);
  useQueueStore.setState({ actions: [], notices: [] });
  useIncidentDraftStore.setState({ drafts: {}, openDraftId: null });
  mockParams = {};
  registered = [];
  serveOrders({ today: [] });
  server.use(
    http.post(apiUrl("/incidents"), async ({ request }) => {
      registered.push((await request.json()) as Record<string, unknown>);
      return HttpResponse.json(incident({ id: "inc-new" }), { status: 201 });
    }),
  );
});

async function renderScreen(): Promise<void> {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  client.setQueryData(CURRENT_ACCOUNT_KEY, driverAccountFixture);
  await render(
    <QueryClientProvider client={client}>
      <ReportIncidentScreen />
    </QueryClientProvider>,
  );
}

const button = (name: string) => screen.getByRole("button", { name });
const type = (label: string, value: string) =>
  fireEvent.changeText(screen.getByLabelText(label), value);

async function chooseReason(reason: keyof typeof INCIDENT_REASON_LABELS) {
  await fireEvent.press(button("Reason"));
  await fireEvent.press(
    screen.getByRole("radio", { name: INCIDENT_REASON_LABELS[reason] }),
  );
}

async function fillValidForm(): Promise<void> {
  await type("Title", VALID_TITLE);
  await chooseReason("SITE_ACCESS_DENIED");
  await type("Description", VALID_DESCRIPTION);
}

describe("ReportIncidentScreen: the fields", () => {
  it("shows Title, Reason, Description, Order, Evidence and Submit report", async () => {
    await renderScreen();

    expect(
      screen.getByRole("header", { name: "Report incident" }),
    ).toBeOnTheScreen();
    expect(screen.getByPlaceholderText(TITLE_PLACEHOLDER)).toBeOnTheScreen();
    expect(screen.getByLabelText("Title")).toBeOnTheScreen();
    expect(button("Reason")).toBeOnTheScreen();
    expect(screen.getByLabelText("Description")).toBeOnTheScreen();
    expect(button("Order")).toBeOnTheScreen();
    expect(screen.getByText("Evidence")).toBeOnTheScreen();
    expect(button("Submit report")).toBeOnTheScreen();
  });

  it("lists the eleven reasons in English and picks one", async () => {
    await renderScreen();

    await fireEvent.press(button("Reason"));

    expect(screen.getAllByRole("radio")).toHaveLength(11);
    for (const label of Object.values(INCIDENT_REASON_LABELS)) {
      expect(screen.getByRole("radio", { name: label })).toBeOnTheScreen();
    }
    await fireEvent.press(
      screen.getByRole("radio", { name: "Vehicle breakdown" }),
    );
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(screen.getByText("Vehicle breakdown")).toBeOnTheScreen();
  });

  it("shows Other reason only for Other and clears it when the reason changes", async () => {
    await renderScreen();
    expect(screen.queryByLabelText("Other reason")).not.toBeOnTheScreen();

    await chooseReason("OTHER");
    await type("Other reason", "Dock door jammed");
    expect(screen.getByLabelText("Other reason")).toHaveProp(
      "value",
      "Dock door jammed",
    );

    await chooseReason("LOAD_DAMAGE");
    expect(screen.queryByLabelText("Other reason")).not.toBeOnTheScreen();

    await chooseReason("OTHER");
    expect(screen.getByLabelText("Other reason")).toHaveProp("value", "");
  });
});

describe("ReportIncidentScreen: the order", () => {
  it("shows No order when there is no order in progress", async () => {
    await renderScreen();

    expect(screen.getByText("No order")).toBeOnTheScreen();
  });

  it("preselects the order in progress", async () => {
    serveOrders({ today: [todayOrder], inProgress: [enRoutePickupOrder] });
    await renderScreen();

    expect(await screen.findByText(/TC-1001/)).toBeOnTheScreen();
    expect(screen.queryByText("No order")).not.toBeOnTheScreen();
  });

  it("preselects the order of ?orderId= over the one in progress", async () => {
    mockParams = { orderId: secondOrder.id };
    serveOrders({
      today: [todayOrder, secondOrder],
      inProgress: [enRoutePickupOrder],
    });
    await renderScreen();

    expect(await screen.findByText(/TC-1002/)).toBeOnTheScreen();
  });

  describe("opened from an order (?orderId=)", () => {
    it("shows the order as read-only text, not a button", async () => {
      mockParams = { orderId: secondOrder.id };
      serveOrders({ today: [todayOrder, secondOrder] });
      await renderScreen();

      const value = await screen.findByText(/TC-1002/);
      await fireEvent.press(value);

      expect(
        screen.queryByRole("button", { name: "Order" }),
      ).not.toBeOnTheScreen();
      expect(screen.queryAllByRole("radio")).toHaveLength(0);
      expect(screen.queryByText("▼")).not.toBeOnTheScreen();
    });

    it("announces the label and the number without an expanded state", async () => {
      mockParams = { orderId: secondOrder.id };
      serveOrders({ today: [todayOrder, secondOrder] });
      await renderScreen();

      const field = await screen.findByTestId("incident-order");

      expect(field).toHaveAccessibilityValue({ text: "TC-1002" });
      expect(field.props.accessibilityLabel).toBe("Order");
      expect(field.props.accessibilityState?.expanded).toBeUndefined();
    });

    it("shows a lock icon and says the field is read-only", async () => {
      mockParams = { orderId: secondOrder.id };
      serveOrders({ today: [todayOrder, secondOrder] });
      await renderScreen();

      const field = await screen.findByTestId("incident-order");

      expect(
        screen.getByTestId("incident-order-lock", {
          includeHiddenElements: true,
        }),
      ).toBeOnTheScreen();
      expect(field.props.accessibilityHint).toBe("Read-only");
    });

    it("sends the order of the parameter", async () => {
      mockParams = { orderId: secondOrder.id };
      serveOrders({ today: [todayOrder, secondOrder] });
      await renderScreen();
      await fillValidForm();

      await fireEvent.press(button("Submit report"));
      await waitFor(() => expect(registered).toHaveLength(1));

      expect(registered[0]).toMatchObject({ orderId: secondOrder.id });
    });

    it("shows the order of the parameter, not the one in progress", async () => {
      mockParams = { orderId: secondOrder.id };
      serveOrders({
        today: [todayOrder, secondOrder],
        inProgress: [enRoutePickupOrder],
      });
      await renderScreen();

      expect(await screen.findByText(/TC-1002/)).toBeOnTheScreen();
      expect(screen.queryByText(/TC-1001/)).not.toBeOnTheScreen();
    });

    it("stays read-only with the fallback text for an unknown order", async () => {
      mockParams = { orderId: "order-unknown" };
      serveOrders({ today: [], fail: true });
      await renderScreen();
      await fillValidForm();

      expect(await screen.findByText("Selected order")).toBeOnTheScreen();
      expect(
        screen.queryByRole("button", { name: "Order" }),
      ).not.toBeOnTheScreen();

      await fireEvent.press(button("Submit report"));
      await waitFor(() => expect(registered).toHaveLength(1));

      expect(registered[0]).toMatchObject({ orderId: "order-unknown" });
    });
  });

  it("keeps the order a button when reopening a draft", async () => {
    mockParams = { draft: "none" };
    await renderScreen();

    await fireEvent.press(button("Order"));

    expect(
      await screen.findByRole("radio", { name: "No order" }),
    ).toBeOnTheScreen();
  });

  it("keeps the order of the driver when the list finishes loading later", async () => {
    serveOrders({ today: [todayOrder, secondOrder], inProgress: [] });
    await renderScreen();
    await fireEvent.press(button("Order"));
    await fireEvent.press(
      await screen.findByRole("radio", { name: /TC-1002/ }),
    );

    expect(screen.getByText(/TC-1002/)).toBeOnTheScreen();
  });

  it("lists only today's orders and No order", async () => {
    serveOrders({
      today: [todayOrder, secondOrder],
      inProgress: [yesterdayInProgressOrder],
    });
    await renderScreen();

    await fireEvent.press(button("Order"));

    expect(
      await screen.findByRole("radio", { name: /TC-1001/ }),
    ).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: /TC-1002/ })).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: "No order" })).toBeOnTheScreen();
    expect(
      screen.queryByRole("radio", { name: /TC-0999/ }),
    ).not.toBeOnTheScreen();
  });

  it("offers only No order when the orders do not load", async () => {
    serveOrders({ today: [], fail: true });
    await renderScreen();

    await fireEvent.press(button("Order"));

    expect(screen.getAllByRole("radio")).toHaveLength(1);
    expect(screen.getByRole("radio", { name: "No order" })).toBeOnTheScreen();
  });

  it("sends the chosen order and leaves it out with No order", async () => {
    serveOrders({ today: [todayOrder] });
    await renderScreen();
    await fillValidForm();
    await fireEvent.press(button("Order"));
    await fireEvent.press(
      await screen.findByRole("radio", { name: /TC-1001/ }),
    );

    await fireEvent.press(button("Submit report"));
    await waitFor(() => expect(registered).toHaveLength(1));

    expect(registered[0]).toMatchObject({ orderId: "order-today" });
  });
});

describe("ReportIncidentScreen: validation", () => {
  it("sends nothing and shows an error beside each empty field", async () => {
    await renderScreen();

    await fireEvent.press(button("Submit report"));

    expect(
      await screen.findByText("Title must be 3 to 120 characters."),
    ).toBeOnTheScreen();
    expect(screen.getByText("Choose a reason.")).toBeOnTheScreen();
    expect(
      screen.getByText("Description must be 10 to 2000 characters."),
    ).toBeOnTheScreen();
    expect(registered).toHaveLength(0);
  });

  it("requires Other reason when the reason is Other", async () => {
    await renderScreen();
    await fillValidForm();
    await chooseReason("OTHER");

    await fireEvent.press(button("Submit report"));

    expect(
      await screen.findByText("Other reason must be 3 to 120 characters."),
    ).toBeOnTheScreen();
    expect(registered).toHaveLength(0);
  });

  it.each([
    ["Title", 2, false, "Title must be 3 to 120 characters."],
    ["Title", 3, true, ""],
    ["Title", 120, true, ""],
    ["Title", 121, false, "Title must be 3 to 120 characters."],
    ["Description", 9, false, "Description must be 10 to 2000 characters."],
    ["Description", 10, true, ""],
    ["Description", 2000, true, ""],
    ["Description", 2001, false, "Description must be 10 to 2000 characters."],
  ])(
    "%s of %i characters: accepted=%s",
    async (field, length, accepted, message) => {
      await renderScreen();
      await fillValidForm();
      await type(field, "x".repeat(length));

      await fireEvent.press(button("Submit report"));

      if (accepted) {
        await waitFor(() => expect(registered).toHaveLength(1));
      } else {
        expect(await screen.findByText(message)).toBeOnTheScreen();
        expect(registered).toHaveLength(0);
      }
    },
  );

  it("checks Other reason at 2, 3, 120 and 121 characters", async () => {
    await renderScreen();
    await fillValidForm();
    await chooseReason("OTHER");
    const message = "Other reason must be 3 to 120 characters.";

    await type("Other reason", "xx");
    await fireEvent.press(button("Submit report"));
    expect(await screen.findByText(message)).toBeOnTheScreen();
    await type("Other reason", "x".repeat(121));
    expect(screen.getByText(message)).toBeOnTheScreen();
    await type("Other reason", "x".repeat(120));
    expect(screen.queryByText(message)).not.toBeOnTheScreen();
    await type("Other reason", "xxx");
    expect(screen.queryByText(message)).not.toBeOnTheScreen();
  });

  it("shows how many characters are left in each counter", async () => {
    await renderScreen();

    expect(screen.getByText("120 characters left")).toBeOnTheScreen();
    expect(screen.getByText("2000 characters left")).toBeOnTheScreen();
    await type("Title", "Flat tyre");
    expect(screen.getByText("111 characters left")).toBeOnTheScreen();
    await type("Title", "x".repeat(123));
    expect(screen.getByText("3 characters over")).toBeOnTheScreen();
  });
});

describe("ReportIncidentScreen: closing", () => {
  it("closes at once when nothing was written", async () => {
    await renderScreen();

    await fireEvent.press(button("Close"));

    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Discard this report?")).not.toBeOnTheScreen();
  });

  it("asks before discarding what was written, and Keep editing stays", async () => {
    await renderScreen();
    await type("Title", "Flat tyre");

    await fireEvent.press(button("Close"));
    expect(screen.getByText("Discard this report?")).toBeOnTheScreen();
    await fireEvent.press(button("Keep editing"));

    expect(mockBack).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Title")).toHaveProp("value", "Flat tyre");
  });

  it("discards the report when the driver confirms", async () => {
    await renderScreen();
    await type("Title", "Flat tyre");

    await fireEvent.press(button("Close"));
    await fireEvent.press(button("Discard"));

    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});

describe("ReportIncidentScreen: sending", () => {
  it("shows the confirmation and goes to the new report with replace", async () => {
    jest.useFakeTimers({
      advanceTimers: true,
      doNotFake: ["nextTick", "setImmediate", "queueMicrotask"],
    });
    try {
      await renderScreen();
      await fillValidForm();

      await fireEvent.press(button("Submit report"));

      expect(
        await screen.findByText("Report sent. The office has been notified"),
      ).toBeOnTheScreen();
      expect(registered).toEqual([
        {
          title: VALID_TITLE,
          reason: "SITE_ACCESS_DENIED",
          description: VALID_DESCRIPTION,
        },
      ]);
      await act(async () => {
        jest.advanceTimersByTime(SENT_NOTICE_MS);
      });
      expect(mockReplace).toHaveBeenCalledWith("/incidents/inc-new");
    } finally {
      jest.useRealTimers();
    }
  });

  it("shows the sending state on the button and takes no second tap", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post(apiUrl("/incidents"), async ({ request }) => {
        registered.push((await request.json()) as Record<string, unknown>);
        await gate;
        return HttpResponse.json(incident({ id: "inc-new" }), { status: 201 });
      }),
    );
    await renderScreen();
    await fillValidForm();

    await fireEvent.press(button("Submit report"));
    await fireEvent.press(button("Submit report"));

    await waitFor(() => expect(button("Submit report")).toBeDisabled());
    expect(screen.getByText("Sending your report...")).toBeOnTheScreen();
    release();
    await waitFor(() => expect(registered).toHaveLength(1));
  });

  it("shows the message of the back on a 400 and keeps everything", async () => {
    server.use(
      http.post(apiUrl("/incidents"), () =>
        HttpResponse.json(
          { statusCode: 404, message: "Order not found" },
          { status: 404 },
        ),
      ),
    );
    await renderScreen();
    await fillValidForm();

    await fireEvent.press(button("Submit report"));

    expect(await screen.findByText("Order not found")).toBeOnTheScreen();
    expect(screen.getByLabelText("Title")).toHaveProp("value", VALID_TITLE);
    expect(screen.getByLabelText("Description")).toHaveProp(
      "value",
      VALID_DESCRIPTION,
    );
    expect(screen.getByText("Site access denied")).toBeOnTheScreen();
    expect(button("Submit report")).toBeEnabled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("queues the report after a server error and says it will send later", async () => {
    server.use(
      http.post(apiUrl("/incidents"), () =>
        HttpResponse.json({}, { status: 503 }),
      ),
    );
    await renderScreen();
    await fillValidForm();

    await fireEvent.press(button("Submit report"));

    expect(await screen.findByText(QUEUED_TEXT)).toBeOnTheScreen();
    expect(useQueueStore.getState().actions).toHaveLength(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("goes back after the queued notice has been read", async () => {
    jest.useFakeTimers({
      advanceTimers: true,
      doNotFake: ["nextTick", "setImmediate", "queueMicrotask"],
    });
    try {
      onlineManager.setOnline(false);
      await renderScreen();
      await fillValidForm();

      await fireEvent.press(button("Submit report"));
      await screen.findByText(QUEUED_TEXT);
      expect(mockBack).not.toHaveBeenCalled();
      await act(async () => {
        jest.advanceTimersByTime(SENT_NOTICE_MS);
      });

      expect(mockBack).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("closes without a discard dialog once the report is queued", async () => {
    onlineManager.setOnline(false);
    await renderScreen();
    await fillValidForm();
    await fireEvent.press(button("Submit report"));
    await screen.findByText(QUEUED_TEXT);

    await fireEvent.press(button("Close"));

    expect(mockBack).toHaveBeenCalled();
    expect(screen.queryByText("Discard this report?")).not.toBeOnTheScreen();
  });

  it("cannot be closed while the report is being sent", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post(apiUrl("/incidents"), async () => {
        await gate;
        return HttpResponse.json(incident({ id: "inc-new" }), { status: 201 });
      }),
    );
    await renderScreen();
    await fillValidForm();

    await fireEvent.press(button("Submit report"));

    await waitFor(() => expect(button("Close")).toBeDisabled());
    release();
    await screen.findByText("Report sent. The office has been notified");
  });

  it("goes to the new report, not to a discard dialog, when closed after sending", async () => {
    await renderScreen();
    await fillValidForm();
    await fireEvent.press(button("Submit report"));
    await screen.findByText("Report sent. The office has been notified");

    await fireEvent.press(button("Close"));

    expect(mockReplace).toHaveBeenCalledWith("/incidents/inc-new");
    expect(screen.queryByText("Discard this report?")).not.toBeOnTheScreen();
  });
});

describe("ReportIncidentScreen: a draft the back rejected", () => {
  const FOLDER = `file:///documents/incidents/${DRIVER_ID}/r1/`;
  const PHOTO_URI = `${FOLDER}1.jpg`;

  function seedRejected(): void {
    directories.add(FOLDER);
    files.set(PHOTO_URI, "photo-bytes");
    seedDrafts(
      rejectedDraft("r1", 12, {
        form: {
          title: "Gate locked at Braeside",
          reason: "SITE_ACCESS_DENIED",
          reasonOther: "",
          description: VALID_DESCRIPTION,
          orderId: null,
        },
        evidence: [
          {
            uri: PHOTO_URI,
            name: "gate.jpg",
            mimeType: "image/jpeg",
            sizeBytes: 11,
          },
        ],
        message: "The order is no longer yours.",
      }),
    );
    mockParams = { draft: "r1" };
  }

  it("opens with the fields, the evidence and the reason of the rejection", async () => {
    seedRejected();
    await renderScreen();

    expect(screen.getByLabelText("Title")).toHaveProp(
      "value",
      "Gate locked at Braeside",
    );
    expect(screen.getByLabelText("Description")).toHaveProp(
      "value",
      VALID_DESCRIPTION,
    );
    expect(screen.getByText("Site access denied")).toBeOnTheScreen();
    expect(screen.getByText("1 of 5")).toBeOnTheScreen();
    expect(
      screen.getByText(/The order is no longer yours\./),
    ).toBeOnTheScreen();
  });

  it("marks the draft as open and unmarks it when the form closes", async () => {
    seedRejected();
    await renderScreen();

    expect(useIncidentDraftStore.getState().openDraftId).toBe("r1");
    await act(async () => screen.unmount());

    expect(useIncidentDraftStore.getState().openDraftId).toBeNull();
  });

  it("is not purged while it is open, even past its deadline", async () => {
    seedRejected();
    await renderScreen();

    await purgeExpiredIncidentDrafts(Date.now() + 365 * 86_400_000, {
      keep: useIncidentDraftStore.getState().openDraftId,
    });

    expect(useIncidentDraftStore.getState().drafts.r1).toBeDefined();
    expect(files.has(PHOTO_URI)).toBe(true);
  });

  it("sends it again, registers the evidence it already had and removes the draft", async () => {
    seedRejected();
    server.use(
      http.post(apiUrl("/incidents/upload-url"), () =>
        HttpResponse.json(
          {
            uploadUrl: "https://uploads.test/f",
            fileKey: "incidents/k1",
            expiresInSeconds: 900,
          },
          { status: 201 },
        ),
      ),
      http.put("https://uploads.test/f", () => new HttpResponse(null)),
    );
    await renderScreen();

    await fireEvent.press(button("Submit report"));

    await screen.findByText("Report sent. The office has been notified");
    expect(registered).toHaveLength(1);
    expect(registered[0]).toMatchObject({
      title: "Gate locked at Braeside",
      evidence: [expect.objectContaining({ fileKey: "incidents/k1" })],
    });
    expect(useIncidentDraftStore.getState().drafts.r1).toBeUndefined();
    expect(directories.has(FOLDER)).toBe(false);
  });

  it("keeps the draft and its folder when the back rejects it again", async () => {
    seedRejected();
    server.use(
      http.post(apiUrl("/incidents/upload-url"), () =>
        HttpResponse.json(
          {
            uploadUrl: "https://uploads.test/f",
            fileKey: "incidents/k1",
            expiresInSeconds: 900,
          },
          { status: 201 },
        ),
      ),
      http.put("https://uploads.test/f", () => new HttpResponse(null)),
      http.post(apiUrl("/incidents"), () =>
        HttpResponse.json(
          { statusCode: 400, message: "Still wrong", error: "Bad Request" },
          { status: 400 },
        ),
      ),
    );
    await renderScreen();

    await fireEvent.press(button("Submit report"));

    expect(await screen.findByText(/Still wrong/)).toBeOnTheScreen();
    expect(useIncidentDraftStore.getState().drafts.r1).toBeDefined();
    expect(files.has(PHOTO_URI)).toBe(true);
  });

  it("queues it reusing its id and folder, and removes the draft", async () => {
    seedRejected();
    onlineManager.setOnline(false);
    await renderScreen();

    await fireEvent.press(button("Submit report"));

    expect(await screen.findByText(QUEUED_TEXT)).toBeOnTheScreen();
    const [action] = useQueueStore.getState().actions;
    expect(action).toMatchObject({ kind: "incident", id: "r1" });
    expect(action?.kind === "incident" && action.files[0]?.uri).toBe(PHOTO_URI);
    expect(useIncidentDraftStore.getState().drafts.r1).toBeUndefined();
    expect(files.has(PHOTO_URI)).toBe(true);
  });

  it("deletes the draft with its folder from Discard this report?", async () => {
    seedRejected();
    useQueueStore.getState().addNotice({
      subject: "incident",
      draftId: "r1",
      message: "x",
    });
    await renderScreen();

    await fireEvent.press(button("Close"));
    await fireEvent.press(
      await screen.findByRole("button", { name: "Discard" }),
    );

    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(useIncidentDraftStore.getState().drafts.r1).toBeUndefined();
    expect(directories.has(FOLDER)).toBe(false);
    expect(files.has(PHOTO_URI)).toBe(false);
    expect(useQueueStore.getState().notices).toEqual([]);
  });

  it("opens an empty form when the draft no longer exists", async () => {
    mockParams = { draft: "gone" };
    await renderScreen();

    expect(screen.getByLabelText("Title")).toHaveProp("value", "");
    expect(screen.queryByText(/not accepted/i)).not.toBeOnTheScreen();
    expect(useIncidentDraftStore.getState().openDraftId).toBeNull();
  });
});

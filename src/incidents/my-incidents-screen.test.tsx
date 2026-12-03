import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";

import {
  incident,
  incidentPage,
  otherReasonIncident,
  redactedIncident,
} from "@/test/incident-fixtures";
import { useQueueStore } from "@/offline/queue-store";
import {
  DRAFT_NOW,
  rejectedDraft,
  seedDrafts,
} from "@/test/incident-draft-fixtures";
import { DRIVER_ID } from "@/test/queue-fixtures";
import { ApiFailure } from "@/api/api-failure";
import { loadErrorMessage } from "@/ui/states/messages";
import { renderedTexts } from "@/test/tree-order";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";

import { enqueueIncident } from "./enqueue-incident";
import { MyIncidentsScreen } from "./my-incidents-screen";
import type { Incident, IncidentPage } from "./types";

const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
    canGoBack: () => true,
    replace: jest.fn(),
  }),
}));

beforeEach(() => {
  useQueueStore.setState({ actions: [], notices: [] });
  mockPush.mockClear();
  mockBack.mockClear();
});

function servePages(pages: IncidentPage[]): { requested: string[] } {
  const requested: string[] = [];
  server.use(
    http.get(apiUrl("/incidents"), ({ request }) => {
      const page = new URL(request.url).searchParams.get("page") ?? "1";
      requested.push(page);
      return HttpResponse.json(pages[Number(page) - 1]);
    }),
  );
  return { requested };
}

function serveItems(items: Incident[]): void {
  servePages([incidentPage(items)]);
}

async function scrollToEnd(): Promise<void> {
  const list = screen.getByTestId("incidents-list");
  await fireEvent(list, "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 393, height: 800 } },
  });
  await fireEvent(list, "contentSizeChange", 393, 2400);
  await fireEvent.scroll(list, {
    nativeEvent: {
      contentOffset: { x: 0, y: 2000 },
      contentSize: { width: 393, height: 2400 },
      layoutMeasurement: { width: 393, height: 800 },
    },
  });
}

describe("MyIncidentsScreen", () => {
  it("goes back from the Back button", async () => {
    serveItems([]);
    await renderWithQuery(<MyIncidentsScreen />);

    fireEvent.press(await screen.findByRole("button", { name: "Back" }));

    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it("lists title, reason, Melbourne date and status in the order of the back", async () => {
    serveItems([
      // 13:30 UTC del 30 oct = 00:30 del 31 oct en Melbourne.
      incident({
        id: "a",
        title: "First one",
        status: "IN_REVIEW",
        createdAt: "2026-10-30T13:30:00.000Z",
      }),
      incident({
        id: "b",
        title: "Second one",
        reason: "LOAD_DAMAGE",
        status: "SOLVED",
        createdAt: "2026-10-29T03:00:00.000Z",
      }),
    ]);
    await renderWithQuery(<MyIncidentsScreen />);

    expect(await screen.findByText("First one")).toBeOnTheScreen();
    expect(screen.getByText("Vehicle breakdown")).toBeOnTheScreen();
    expect(screen.getByText("31 Oct 2026")).toBeOnTheScreen();
    expect(screen.getByText("In review")).toBeOnTheScreen();
    expect(screen.getByText("Load damage")).toBeOnTheScreen();
    expect(screen.getByText("29 Oct 2026")).toBeOnTheScreen();
    expect(screen.getByText("Solved")).toBeOnTheScreen();
    const titles = screen
      .getAllByText(/First one|Second one/)
      .map((node) => node.props.children);
    expect(titles).toEqual(["First one", "Second one"]);
  });

  it("shows Open for an open report", async () => {
    serveItems([incident({ id: "a" })]);
    await renderWithQuery(<MyIncidentsScreen />);

    expect(await screen.findByText("Open")).toBeOnTheScreen();
  });

  it("asks for page 2 at the end of the list and appends it", async () => {
    const { requested } = servePages([
      incidentPage([incident({ id: "a", title: "On page one" })], {
        page: 1,
        totalPages: 2,
      }),
      incidentPage([incident({ id: "b", title: "On page two" })], {
        page: 2,
        totalPages: 2,
      }),
    ]);
    await renderWithQuery(<MyIncidentsScreen />);
    await screen.findByText("On page one");

    await scrollToEnd();

    expect(await screen.findByText("On page two")).toBeOnTheScreen();
    expect(screen.getByText("On page one")).toBeOnTheScreen();
    expect(requested).toEqual(["1", "2"]);
  });

  it("keeps the loaded list and puts the error at the end when the next page fails", async () => {
    let failPage2 = true;
    server.use(
      http.get(apiUrl("/incidents"), ({ request }) => {
        const page = new URL(request.url).searchParams.get("page") ?? "1";
        if (page === "2" && failPage2) {
          return HttpResponse.json({ message: "x" }, { status: 500 });
        }
        return HttpResponse.json(
          incidentPage(
            [
              incident({
                id: `p${page}`,
                title: page === "1" ? "On page one" : "On page two",
              }),
            ],
            { page: Number(page), totalPages: 2 },
          ),
        );
      }),
    );
    await renderWithQuery(<MyIncidentsScreen />);
    await screen.findByText("On page one");

    await scrollToEnd();

    expect(
      await screen.findByText(
        loadErrorMessage("your reports", new ApiFailure("server", 500)),
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("On page one")).toBeOnTheScreen();

    failPage2 = false;
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("On page two")).toBeOnTheScreen();
    expect(screen.getByText("On page one")).toBeOnTheScreen();
    expect(screen.queryByTestId("load-error")).not.toBeOnTheScreen();
  });

  it("shows neutral labels for a status and a reason the contract does not declare", async () => {
    serveItems([
      {
        ...incident({ id: "odd", title: "Strange one" }),
        status: "ESCALATED",
        reason: "ALIEN_ENCOUNTER",
      } as unknown as Incident,
    ]);
    await renderWithQuery(<MyIncidentsScreen />);

    expect(await screen.findByText("Strange one")).toBeOnTheScreen();
    expect(screen.getByText("Unknown status")).toBeOnTheScreen();
    expect(screen.getByText("Unknown reason")).toBeOnTheScreen();
    expect(screen.queryByText(/ESCALATED|ALIEN/)).not.toBeOnTheScreen();
  });

  it("explains an empty list and opens the form from Report incident", async () => {
    serveItems([]);
    await renderWithQuery(<MyIncidentsScreen />);

    expect(await screen.findByText("No incidents yet")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Reports you send to the office will show up here with their status.",
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "Report incident" }),
    );

    expect(mockPush).toHaveBeenCalledWith("/incidents/new");
  });

  it("shows an error with Try again that loads the list", async () => {
    let fail = true;
    server.use(
      http.get(apiUrl("/incidents"), () =>
        fail
          ? HttpResponse.json({ message: "x" }, { status: 500 })
          : HttpResponse.json(incidentPage([incident({ id: "a" })])),
      ),
    );
    await renderWithQuery(<MyIncidentsScreen />);

    const retry = await screen.findByRole("button", { name: "Try again" });
    fail = false;
    await fireEvent.press(retry);

    expect(
      await screen.findByText("Flat tyre on the Monash"),
    ).toBeOnTheScreen();
  });

  it("says Details cleared for a redacted report and keeps the rest", async () => {
    serveItems([redactedIncident, otherReasonIncident]);
    await renderWithQuery(<MyIncidentsScreen />);

    expect(await screen.findByText("Details cleared")).toBeOnTheScreen();
    expect(screen.getByText("Solved")).toBeOnTheScreen();
    expect(screen.getByText("Dock door jammed")).toBeOnTheScreen();
  });

  it("opens the detail of the tapped row", async () => {
    serveItems([incident({ id: "inc-9", title: "Tap me" })]);
    await renderWithQuery(<MyIncidentsScreen />);

    await fireEvent.press(await screen.findByText("Tap me"));

    expect(mockPush).toHaveBeenCalledWith("/incidents/inc-9");
  });

  it("reloads on pull to refresh", async () => {
    let title = "Before";
    server.use(
      http.get(apiUrl("/incidents"), () =>
        HttpResponse.json(incidentPage([incident({ id: "a", title })])),
      ),
    );
    await renderWithQuery(<MyIncidentsScreen />);
    await screen.findByText("Before");

    title = "After";
    const list = screen.getByTestId("incidents-list");
    await act(async () => {
      await list.props.refreshControl.props.onRefresh();
    });

    expect(await screen.findByText("After")).toBeOnTheScreen();
  });
});

describe("MyIncidentsScreen: reports waiting in the queue", () => {
  function queue(id: string, title: string, driverId = DRIVER_ID) {
    return enqueueIncident(
      {
        orderId: null,
        body: {
          title,
          reason: "OTHER",
          reasonOther: "Dock door jammed",
          description: "d",
        },
        files: [],
      },
      { driverId, id },
    );
  }

  it("shows the queued report above the ones of the back with Pending sync", async () => {
    serveItems([incident({ id: "a", title: "From the back" })]);
    queue("q1", "Saved offline");
    await renderWithQuery(<MyIncidentsScreen />);

    expect(await screen.findByText("From the back")).toBeOnTheScreen();
    expect(screen.getByText("Saved offline")).toBeOnTheScreen();
    expect(screen.getByText("Dock door jammed")).toBeOnTheScreen();
    expect(screen.getByText("Pending sync")).toBeOnTheScreen();
    const titles = screen
      .getAllByText(/From the back|Saved offline/)
      .map((node) => node.props.children);
    expect(titles).toEqual(["Saved offline", "From the back"]);
  });

  it("shows the tap time of the queued report in Melbourne time", async () => {
    serveItems([]);
    const action = queue("q1", "Saved offline");
    useQueueStore.setState({
      actions: [{ ...action, createdAt: "2026-10-30T23:10:00.000Z" }],
    });
    await renderWithQuery(<MyIncidentsScreen />);

    expect(await screen.findByText("31 Oct 2026, 10:10 AM")).toBeOnTheScreen();
  });

  it("puts Pending sync in a live region", async () => {
    serveItems([]);
    queue("q1", "Saved offline");
    await renderWithQuery(<MyIncidentsScreen />);

    const badge = await screen.findByLabelText("Pending sync");
    expect(badge).toHaveProp("accessibilityLiveRegion", "polite");
  });

  it("does not navigate when the queued row is tapped", async () => {
    serveItems([]);
    queue("q1", "Saved offline");
    await renderWithQuery(<MyIncidentsScreen />);

    await fireEvent.press(await screen.findByText("Saved offline"));

    expect(mockPush).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: /Saved offline/ }),
    ).not.toBeOnTheScreen();
  });

  it("does not explain an empty list while a report is waiting", async () => {
    serveItems([]);
    queue("q1", "Saved offline");
    await renderWithQuery(<MyIncidentsScreen />);

    await screen.findByText("Saved offline");
    expect(screen.queryByText("No incidents yet")).not.toBeOnTheScreen();
  });

  it("shows the queued report even when the list does not load", async () => {
    server.use(
      http.get(apiUrl("/incidents"), () =>
        HttpResponse.json({ message: "x" }, { status: 500 }),
      ),
    );
    queue("q1", "Saved offline");
    await renderWithQuery(<MyIncidentsScreen />);

    expect(await screen.findByText("Saved offline")).toBeOnTheScreen();
    expect(
      await screen.findByRole("button", { name: "Try again" }),
    ).toBeOnTheScreen();
  });

  it("hides the reports of another driver", async () => {
    serveItems([]);
    queue("q1", "Not mine", "another-driver");
    await renderWithQuery(<MyIncidentsScreen />);

    expect(await screen.findByText("No incidents yet")).toBeOnTheScreen();
    expect(screen.queryByText("Not mine")).not.toBeOnTheScreen();
  });

  it("swaps the queued row for the one of the back once it is registered", async () => {
    serveItems([]);
    queue("q1", "Saved offline");
    await renderWithQuery(<MyIncidentsScreen />);
    await screen.findByText("Pending sync");
    serveItems([incident({ id: "new", title: "Saved offline" })]);

    await act(async () => {
      useQueueStore.getState().remove(["q1"]);
    });
    const list = screen.getByTestId("incidents-list");
    await act(async () => {
      await list.props.refreshControl.props.onRefresh();
    });

    const row = await screen.findByRole("button", { name: /Saved offline/ });
    expect(within(row).getByText("Open")).toBeOnTheScreen();
    expect(screen.queryByText("Pending sync")).not.toBeOnTheScreen();
    expect(screen.getAllByText("Saved offline")).toHaveLength(1);
  });
});

describe("MyIncidentsScreen: reports the back rejected", () => {
  beforeEach(() => {
    jest.useFakeTimers({ advanceTimers: true, now: DRAFT_NOW });
  });
  afterEach(() => jest.useRealTimers());

  function queue(id: string, title: string) {
    return enqueueIncident(
      {
        orderId: null,
        body: { title, reason: "VEHICLE_BREAKDOWN", description: "d" },
        files: [],
      },
      { driverId: DRIVER_ID, id },
    );
  }

  it("shows the notice on top, with Open report", async () => {
    serveItems([]);
    seedDrafts(rejectedDraft("r1", 12));
    useQueueStore.getState().addNotice({
      subject: "incident",
      draftId: "r1",
      message: "Your report was not accepted: bad order.",
    });
    await renderWithQuery(<MyIncidentsScreen />);

    expect(
      await screen.findByText("Your report was not accepted: bad order."),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByRole("button", { name: "Open report" }));
    expect(mockPush).toHaveBeenCalledWith("/incidents/new?draft=r1");
  });

  it("lists the Not sent rows first, with the days left", async () => {
    serveItems([incident({ id: "a", title: "Of the back" })]);
    seedDrafts(
      rejectedDraft("twelve", 12),
      rejectedDraft("one", 1, {
        form: { ...rejectedDraft("one", 1).form, title: "One day" },
      }),
      rejectedDraft("today", 0, {
        form: { ...rejectedDraft("today", 0).form, title: "Today" },
      }),
    );
    queue("q1", "Saved offline");
    await renderWithQuery(<MyIncidentsScreen />);

    expect(await screen.findByText("Deleted in 12 days")).toBeOnTheScreen();
    expect(screen.getByText("Deleted in 1 day")).toBeOnTheScreen();
    expect(screen.getByText("Deleted today")).toBeOnTheScreen();
    expect(screen.getAllByText("Not sent")).toHaveLength(3);
    const texts = renderedTexts();
    expect(texts.indexOf("Deleted in 12 days")).toBeLessThan(
      texts.indexOf("Pending sync"),
    );
    expect(texts.indexOf("Pending sync")).toBeLessThan(
      texts.indexOf("Of the back"),
    );
    expect(screen.queryByText("No incidents yet")).not.toBeOnTheScreen();
  });

  it("opens the form with the draft when a Not sent row is tapped", async () => {
    serveItems([]);
    seedDrafts(rejectedDraft("r1", 12));
    await renderWithQuery(<MyIncidentsScreen />);

    fireEvent.press(
      await screen.findByRole("button", { name: /Report r1.*Not sent/ }),
    );

    expect(mockPush).toHaveBeenCalledWith("/incidents/new?draft=r1");
  });

  it("hides the drafts of another driver", async () => {
    serveItems([]);
    seedDrafts(rejectedDraft("r1", 12, { driverId: "another-driver" }));
    await renderWithQuery(<MyIncidentsScreen />);

    expect(await screen.findByText("No incidents yet")).toBeOnTheScreen();
    expect(screen.queryByText("Not sent")).not.toBeOnTheScreen();
  });
});

import { act, fireEvent, screen } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";

import {
  incident,
  incidentPage,
  otherReasonIncident,
  redactedIncident,
} from "@/test/incident-fixtures";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";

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

  it("explains an empty list and opens the form from Report incident", async () => {
    serveItems([]);
    await renderWithQuery(<MyIncidentsScreen />);

    expect(await screen.findByText("No incidents yet")).toBeOnTheScreen();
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

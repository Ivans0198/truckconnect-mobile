import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";
import { Linking } from "react-native";

import {
  incident,
  inReviewIncident,
  openIncident,
  otherReasonIncident,
  pdfIncident,
  redactedIncident,
  solvedIncident,
} from "@/test/incident-fixtures";
import { ApiFailure } from "@/api/api-failure";
import { loadErrorMessage } from "@/ui/states/messages";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";

import { IncidentDetailScreen } from "./incident-detail-screen";
import type { Incident } from "./types";

const mockReplace = jest.fn();
const mockBack = jest.fn();
jest.mock("expo-router", () => ({
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
    back: (...args: unknown[]) => mockBack(...args),
    canGoBack: () => true,
  },
}));

let requests = 0;

function serveIncident(body: Incident): void {
  server.use(
    http.get(apiUrl("/incidents/:id"), () => {
      requests += 1;
      return HttpResponse.json(body);
    }),
  );
}

function serveStatus(status: number): void {
  server.use(
    http.get(apiUrl("/incidents/:id"), () => {
      requests += 1;
      return HttpResponse.json({ message: "nope" }, { status });
    }),
  );
}

async function renderDetail(body: Incident): Promise<void> {
  serveIncident(body);
  await renderWithQuery(<IncidentDetailScreen incidentId={body.id} />);
  await screen.findByLabelText(/^Status:/);
}

beforeEach(() => {
  requests = 0;
  mockReplace.mockClear();
  mockBack.mockClear();
});

describe("IncidentDetailScreen", () => {
  it("goes back from the arrow in the header", async () => {
    await renderDetail(openIncident);

    await fireEvent.press(screen.getByRole("button", { name: "Back" }));

    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Back")).not.toBeOnTheScreen();
  });

  it("shows the status, title, reason, description, order and creation date", async () => {
    await renderDetail(openIncident);

    expect(screen.getByLabelText("Status: Open")).toBeOnTheScreen();
    expect(
      screen.getByRole("header", { name: "Flat tyre on the Monash" }),
    ).toBeOnTheScreen();
    expect(screen.getByText("Vehicle breakdown")).toBeOnTheScreen();
    expect(
      screen.getByText("Rear left tyre blew out near the Clyde Road exit."),
    ).toBeOnTheScreen();
    expect(screen.getByText("TC-1001")).toBeOnTheScreen();
    expect(screen.getByText("27 Nov 2026, 9:10 AM")).toBeOnTheScreen();
    expect(screen.queryByText("Reviewed")).not.toBeOnTheScreen();
    expect(screen.queryByText("Solved")).not.toBeOnTheScreen();
  });

  it("shows the free text of an Other reason", async () => {
    await renderDetail(otherReasonIncident);

    expect(screen.getByText("Dock door jammed")).toBeOnTheScreen();
  });

  it("leaves out the order row when the incident has no order", async () => {
    await renderDetail(inReviewIncident);

    expect(screen.queryByText("Order")).not.toBeOnTheScreen();
  });

  it("shows Reviewed and Solved in Melbourne time when they exist", async () => {
    await renderDetail(solvedIncident);

    expect(screen.getByText("Reviewed")).toBeOnTheScreen();
    expect(screen.getByText("27 Nov 2026, 11:00 AM")).toBeOnTheScreen();
    // Una vez en la etiqueta de estado y otra en la fila de la fecha.
    expect(screen.getAllByText("Solved")).toHaveLength(2);
    expect(screen.getByText("27 Nov 2026, 12:00 PM")).toBeOnTheScreen();
  });

  it("shows each photo as a thumbnail and opens one full size", async () => {
    await renderDetail(openIncident);

    expect(screen.getAllByLabelText(/^Open photo \d of 2$/)).toHaveLength(2);
    expect(screen.queryByLabelText("Close photo")).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText("Open photo 2 of 2"));

    expect(await screen.findByLabelText("Close photo")).toBeOnTheScreen();
    expect(screen.getByLabelText("Photo 2 of 2, full size")).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText("Close photo"));

    await waitFor(() =>
      expect(screen.queryByLabelText("Close photo")).not.toBeOnTheScreen(),
    );
  });

  it("asks for the incident again, once, when a photo fails to load", async () => {
    await renderDetail(openIncident);
    expect(requests).toBe(1);

    await fireEvent(screen.getByLabelText("Photo 1 of 2"), "error");
    await waitFor(() => expect(requests).toBe(2));

    await fireEvent(screen.getByLabelText("Photo 2 of 2"), "error");
    await fireEvent(screen.getByLabelText("Photo 1 of 2"), "error");
    await screen.findByLabelText(/^Status:/);
    expect(requests).toBe(2);
  });

  it("opens a PDF with the phone's viewer", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await renderDetail(pdfIncident);

    await fireEvent.press(screen.getByLabelText("Open PDF 1"));

    expect(openURL).toHaveBeenCalledWith(
      "https://files.test/incidents/ev-pdf.pdf",
    );
  });

  it("shows no evidence section when there is no evidence", async () => {
    await renderDetail(incident({ id: "inc-none", evidence: [] }));

    expect(screen.queryByText("Evidence")).not.toBeOnTheScreen();
  });

  it("explains a redacted report and keeps reason, status and dates", async () => {
    await renderDetail({
      ...redactedIncident,
      reviewedAt: "2026-11-27T00:00:00.000Z",
      solvedAt: "2026-11-27T01:00:00.000Z",
    });

    expect(
      screen.getByText(
        "This report's details were cleared under the retention policy",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Status: Solved")).toBeOnTheScreen();
    expect(screen.getByText("Vehicle breakdown")).toBeOnTheScreen();
    expect(screen.getByText("27 Nov 2026, 9:10 AM")).toBeOnTheScreen();
    expect(screen.getByText("27 Nov 2026, 11:00 AM")).toBeOnTheScreen();
    expect(screen.getByText("27 Nov 2026, 12:00 PM")).toBeOnTheScreen();
    expect(screen.queryByText("Description")).not.toBeOnTheScreen();
    expect(screen.queryByText("Evidence")).not.toBeOnTheScreen();
  });

  it.each([403, 404])(
    "says the report isn't available on a %i and goes back to the list",
    async (status) => {
      serveStatus(status);
      await renderWithQuery(<IncidentDetailScreen incidentId="inc-x" />);

      expect(
        await screen.findByText("This report isn't available"),
      ).toBeOnTheScreen();
      await fireEvent.press(
        screen.getByRole("button", { name: "Back to my incidents" }),
      );

      expect(mockReplace).toHaveBeenCalledWith("/incidents");
    },
  );

  it("offers Try again on any other error and loads the report", async () => {
    serveStatus(500);
    await renderWithQuery(<IncidentDetailScreen incidentId="inc-open" />);

    expect(await screen.findByText(/Could not load/)).toBeOnTheScreen();

    serveIncident(openIncident);
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("header", { name: "Flat tyre on the Monash" }),
    ).toBeOnTheScreen();
  });

  it("shows neutral labels for a status and a reason the contract does not declare", async () => {
    serveIncident({
      ...openIncident,
      status: "ESCALATED",
      reason: "ALIEN_ENCOUNTER",
    } as unknown as Incident);
    await renderWithQuery(<IncidentDetailScreen incidentId="inc-open" />);

    expect(
      await screen.findByLabelText("Status: Unknown status"),
    ).toBeOnTheScreen();
    expect(screen.getByText("Unknown reason")).toBeOnTheScreen();
  });

  it("says what failed and why with the shared message, then Try again", async () => {
    serveStatus(500);
    await renderWithQuery(<IncidentDetailScreen incidentId="inc-open" />);

    expect(
      await screen.findByText(
        loadErrorMessage("this report", new ApiFailure("server", 500)),
      ),
    ).toBeOnTheScreen();
  });

  it("has no edit, delete or close action", async () => {
    await renderDetail(openIncident);

    const names = screen
      .getAllByRole("button")
      .map((button) => button.props.accessibilityLabel as string);
    expect(names.join("|")).not.toMatch(/edit|delete|close|accept|cancel/i);
  });
});

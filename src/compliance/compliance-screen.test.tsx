import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { http, HttpResponse } from "msw";
import { StyleSheet } from "react-native";

import {
  COMPLIANCE_NOW,
  approvedExpiringIn,
  documentsPage,
} from "@/test/compliance-fixtures";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";
import { ApiFailure } from "@/api/api-failure";
import { loadErrorMessage, loadingLabel } from "@/ui/states/messages";
import { PROFILE_VEHICLES_KEY } from "@/profile/queries";
import { fontSize, TOUCH_TARGET_MIN } from "@/theme/tokens";

import { ComplianceScreen } from "./compliance-screen";
import type { ComplianceDocument } from "./types";

const mockPush = jest.fn();
const mockFocusCallbacks: (() => void)[] = [];
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    useRouter: () => ({ push: mockPush }),
    useIsFocused: () => true,
    useFocusEffect: (callback: () => void) => {
      mockFocusCallbacks.push(callback);
      useEffect(() => {
        callback();
      }, [callback]);
    },
  };
});

function serveDocuments(items: ComplianceDocument[]): { calls: () => number } {
  let calls = 0;
  server.use(
    http.get(apiUrl("/compliance/documents"), () => {
      calls += 1;
      return HttpResponse.json(documentsPage(items));
    }),
  );
  return { calls: () => calls };
}

function serveVehicles(ids: string[]): void {
  server.use(
    http.get(apiUrl("/vehicles"), () =>
      HttpResponse.json({
        items: ids.map((id) => ({ id, isActive: true })),
        total: ids.length,
        page: 1,
        limit: 100,
        totalPages: 1,
      }),
    ),
  );
}

// Los tres obligatorios, vigentes y lejos de vencer.
const farAway = [
  approvedExpiringIn("a", "DRIVER_LICENCE", 400),
  approvedExpiringIn("b", "VEHICLE_REGO", 180),
  approvedExpiringIn("p", "PUBLIC_LIABILITY", 300),
];
const withoutLiability = farAway.filter(
  (document) => document.docType !== "PUBLIC_LIABILITY",
);

beforeEach(() => {
  mockPush.mockClear();
  mockFocusCallbacks.length = 0;
  serveVehicles([]);
  jest.useFakeTimers({
    advanceTimers: true,
    now: COMPLIANCE_NOW,
    doNotFake: ["nextTick", "setImmediate", "queueMicrotask"],
  });
});

afterEach(() => {
  jest.useRealTimers();
});

describe("ComplianceScreen", () => {
  it("titles the screen without a back arrow and offers the add button", async () => {
    serveDocuments(farAway);
    await renderWithQuery(<ComplianceScreen />);

    expect(
      screen.getByRole("header", { name: "Compliance" }),
    ).toBeOnTheScreen();
    expect(screen.queryByLabelText(/back/i)).not.toBeOnTheScreen();
    const add = screen.getByRole("button", { name: "Add document" });
    expect(
      StyleSheet.flatten(add.props.style).minHeight,
    ).toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
  });

  it("draws one card per document and no banner when all is valid", async () => {
    serveDocuments(farAway);
    await renderWithQuery(<ComplianceScreen />);

    expect(await screen.findByText("Driver Licence")).toBeOnTheScreen();
    expect(screen.getByText("Vehicle Registration")).toBeOnTheScreen();
    expect(screen.getAllByText("Valid")).toHaveLength(3);
    expect(screen.queryByText(/need.* attention/)).not.toBeOnTheScreen();
  });

  it("shows the count and the most urgent document on top", async () => {
    serveDocuments([
      approvedExpiringIn("a", "PUBLIC_LIABILITY", 32),
      approvedExpiringIn("b", "DRIVER_LICENCE", 400),
      approvedExpiringIn("c", "VEHICLE_REGO", 180),
    ]);
    await renderWithQuery(<ComplianceScreen />);

    expect(
      await screen.findByText("1 document needs attention"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Public Liability expires in 32 days. Renew before 29 Dec 2026 to avoid being blocked from new orders.",
      ),
    ).toBeOnTheScreen();
  });

  it("explains how the alerts work at the end of the list", async () => {
    serveDocuments(farAway);
    await renderWithQuery(<ComplianceScreen />);

    expect(await screen.findByText("How alerts work")).toBeOnTheScreen();
    expect(
      screen.getByText(/90, 60, 30, 14 and 7 days before expiry/),
    ).toBeOnTheScreen();
    expect(screen.getByText(/can't accept new ones/)).toBeOnTheScreen();
  });

  it("invites the driver to add the first document when there are none", async () => {
    serveDocuments([]);
    await renderWithQuery(<ComplianceScreen />);

    expect(await screen.findByText("No documents yet")).toBeOnTheScreen();
    expect(screen.getByText(/so you can keep taking orders/)).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "Add your first document" }),
    );
    expect(mockPush).toHaveBeenCalledWith("/documents/new");
  });

  it("shows a skeleton while the documents are on their way", async () => {
    serveDocuments(farAway);
    await renderWithQuery(<ComplianceScreen />);

    expect(
      screen.getByRole("progressbar", { name: loadingLabel("your documents") }),
    ).toBeOnTheScreen();
    await screen.findByText("Driver Licence");
    expect(screen.queryByRole("progressbar")).not.toBeOnTheScreen();
  });

  it("shows an error with Try again that asks again, and does not crash", async () => {
    server.use(
      http.get(apiUrl("/compliance/documents"), () =>
        HttpResponse.json({ message: "boom" }, { status: 500 }),
      ),
    );
    await renderWithQuery(<ComplianceScreen />);

    expect(
      await screen.findByText(
        loadErrorMessage("your documents", new ApiFailure("server", 500)),
      ),
    ).toBeOnTheScreen();
    const documents = serveDocuments(farAway);
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Driver Licence")).toBeOnTheScreen();
    expect(documents.calls()).toBe(1);
  });

  it("shows the error when the network is down", async () => {
    server.use(
      http.get(apiUrl("/compliance/documents"), () => HttpResponse.error()),
    );
    await renderWithQuery(<ComplianceScreen />);

    expect(
      await screen.findByRole("button", { name: "Try again" }),
    ).toBeOnTheScreen();
  });

  it("says the account has no permission on a 403, not that the signal is gone", async () => {
    server.use(
      http.get(apiUrl("/compliance/documents"), () =>
        HttpResponse.json({ message: "no" }, { status: 403 }),
      ),
    );
    await renderWithQuery(<ComplianceScreen />);

    expect(
      await screen.findByText(
        loadErrorMessage("your documents", new ApiFailure("forbidden", 403)),
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/No signal/)).not.toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "Try again" }),
    ).not.toBeOnTheScreen();
  });

  it("keeps the list and the other cards when a document has a status the contract does not declare", async () => {
    serveDocuments([
      ...withoutLiability,
      {
        ...approvedExpiringIn("c", "PUBLIC_LIABILITY", 100),
        status: "ARCHIVED" as ComplianceDocument["status"],
      },
    ]);
    await renderWithQuery(<ComplianceScreen />);

    expect(await screen.findByText("Public Liability")).toBeOnTheScreen();
    expect(screen.getByText("Status unknown")).toBeOnTheScreen();
    expect(screen.getAllByText("Valid")).toHaveLength(2);
  });

  it("asks again when the tab gets the focus back", async () => {
    const documents = serveDocuments(farAway);
    await renderWithQuery(<ComplianceScreen />);
    await screen.findByText("Driver Licence");
    const before = documents.calls();

    await act(async () => {
      mockFocusCallbacks.at(-1)?.();
    });

    await waitFor(() => expect(documents.calls()).toBeGreaterThan(before));
  });

  it("asks again when the driver pulls down", async () => {
    const documents = serveDocuments(farAway);
    await renderWithQuery(<ComplianceScreen />);
    await screen.findByText("Driver Licence");
    const before = documents.calls();

    const { refreshControl } = screen.getByTestId("compliance-scroll").props;
    await act(async () => {
      await refreshControl.props.onRefresh();
    });

    expect(documents.calls()).toBeGreaterThan(before);
  });

  it("opens the upload form for the type of the card", async () => {
    serveDocuments([approvedExpiringIn("a", "PUBLIC_LIABILITY", 32)]);
    await renderWithQuery(<ComplianceScreen />);

    await fireEvent.press(
      await screen.findByRole("button", { name: "Upload renewed document" }),
    );

    expect(mockPush).toHaveBeenCalledWith(
      "/documents/new?type=PUBLIC_LIABILITY",
    );
  });

  it("opens the empty upload form from the plus button", async () => {
    serveDocuments(farAway);
    await renderWithQuery(<ComplianceScreen />);

    await fireEvent.press(screen.getByRole("button", { name: "Add document" }));

    expect(mockPush).toHaveBeenCalledWith("/documents/new");
  });

  it("draws no text under the body size", async () => {
    serveDocuments([
      approvedExpiringIn("a", "PUBLIC_LIABILITY", 32),
      approvedExpiringIn("b", "DRIVER_LICENCE", 400),
    ]);
    await renderWithQuery(<ComplianceScreen />);
    await screen.findByText("Driver Licence");

    const sizes = screen
      .getAllByText(/.+/)
      .map((text) => StyleSheet.flatten(text.props.style)?.fontSize);
    for (const size of sizes)
      expect(size).toBeGreaterThanOrEqual(fontSize.body);
  });
});

describe("ComplianceScreen: missing required documents", () => {
  it("shows a Missing card for Public Liability and counts it", async () => {
    serveDocuments(withoutLiability);
    await renderWithQuery(<ComplianceScreen />);

    expect(
      await screen.findByText("Public Liability · Missing"),
    ).toBeOnTheScreen();
    expect(screen.getByText("1 document needs attention")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Public Liability is missing. Add it so you can get new orders.",
      ),
    ).toBeOnTheScreen();
  });

  it.each([
    ["DRIVER_LICENCE", "Driver Licence"],
    ["PUBLIC_LIABILITY", "Public Liability"],
    ["VEHICLE_REGO", "Vehicle Registration"],
  ] as const)("opens the upload form with %s chosen", async (type, name) => {
    serveDocuments(farAway.filter((document) => document.docType !== type));
    await renderWithQuery(<ComplianceScreen />);

    await fireEvent.press(
      await screen.findByRole("button", { name: `Add document: ${name}` }),
    );

    expect(mockPush).toHaveBeenCalledWith(`/documents/new?type=${type}`);
  });

  it("shows no Missing card when the driver has the three required documents", async () => {
    serveDocuments(farAway);
    await renderWithQuery(<ComplianceScreen />);

    await screen.findByText("Driver Licence");
    expect(screen.queryByText(/Missing/)).not.toBeOnTheScreen();
    expect(screen.queryByText(/missing/)).not.toBeOnTheScreen();
  });

  it("does not ask for the optional types", async () => {
    serveDocuments(farAway);
    await renderWithQuery(<ComplianceScreen />);

    await screen.findByText("Driver Licence");
    expect(screen.queryByText(/Trailer|Dangerous/)).not.toBeOnTheScreen();
  });

  it.each(["PENDING_REVIEW", "REJECTED", "EXPIRED"] as const)(
    "does not call a %s document missing",
    async (status) => {
      serveDocuments([
        ...withoutLiability,
        { ...approvedExpiringIn("p", "PUBLIC_LIABILITY", 300), status },
      ]);
      await renderWithQuery(<ComplianceScreen />);

      await screen.findByText("Public Liability");
      expect(screen.queryByText(/Missing/)).not.toBeOnTheScreen();
    },
  );

  it("adds the missing ones to the documents that need attention and names both", async () => {
    serveDocuments([
      approvedExpiringIn("a", "DRIVER_LICENCE", 32),
      approvedExpiringIn("b", "VEHICLE_REGO", 180),
    ]);
    await renderWithQuery(<ComplianceScreen />);

    expect(
      await screen.findByText("2 documents need attention"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Public Liability is missing. Add it so you can get new orders.",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(/^Driver Licence expires in 32 days/),
    ).toBeOnTheScreen();
  });

  it("names two missing documents in one sentence", async () => {
    serveDocuments([approvedExpiringIn("a", "DRIVER_LICENCE", 400)]);
    await renderWithQuery(<ComplianceScreen />);

    expect(
      await screen.findByText(
        "Vehicle Registration and Public Liability are missing. Add them so you can get new orders.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("2 documents need attention")).toBeOnTheScreen();
  });

  it("shows the three Missing cards to a driver with no documents at all", async () => {
    serveDocuments([]);
    await renderWithQuery(<ComplianceScreen />);

    expect(
      await screen.findByText("3 documents need attention"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Driver Licence, Vehicle Registration and Public Liability are missing. Add them so you can get new orders.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getAllByText(/· Missing$/)).toHaveLength(3);
  });

  it("calls the rego missing when the only one belongs to another vehicle", async () => {
    serveVehicles(["vehicle-mine"]);
    serveDocuments(
      farAway.map((document) =>
        document.docType === "VEHICLE_REGO"
          ? { ...document, vehicleId: "vehicle-old" }
          : document,
      ),
    );
    await renderWithQuery(<ComplianceScreen />);

    expect(
      await screen.findByText("Vehicle Registration · Missing"),
    ).toBeOnTheScreen();
  });

  it("does not call the rego missing when it belongs to the driver's vehicle", async () => {
    serveVehicles(["vehicle-mine"]);
    serveDocuments(
      withoutLiability.map((document) =>
        document.docType === "VEHICLE_REGO"
          ? { ...document, vehicleId: "vehicle-mine" }
          : document,
      ),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    await render(
      <QueryClientProvider client={client}>
        <ComplianceScreen />
      </QueryClientProvider>,
    );

    await screen.findByText("Public Liability · Missing");
    await waitFor(() =>
      expect(client.getQueryData(PROFILE_VEHICLES_KEY)).toHaveLength(1),
    );
    expect(
      screen.queryByText("Vehicle Registration · Missing"),
    ).not.toBeOnTheScreen();
  });

  it.each([
    ["the tab gets the focus back", () => mockFocusCallbacks.at(-1)?.()],
    [
      "the driver pulls down",
      () =>
        void screen
          .getByTestId("compliance-scroll")
          .props.refreshControl.props.onRefresh(),
    ],
  ])("reads the vehicles again when %s", async (_when, trigger) => {
    serveDocuments(
      farAway.map((document) =>
        document.docType === "VEHICLE_REGO"
          ? { ...document, vehicleId: "vehicle-old" }
          : document,
      ),
    );
    await renderWithQuery(<ComplianceScreen />);
    await screen.findByText("Driver Licence");
    expect(screen.queryByText(/Missing/)).not.toBeOnTheScreen();

    serveVehicles(["vehicle-new"]);
    await act(async () => {
      trigger();
    });

    expect(
      await screen.findByText("Vehicle Registration · Missing"),
    ).toBeOnTheScreen();
  });

  it("falls back to the document type when the vehicles cannot be read", async () => {
    server.use(http.get(apiUrl("/vehicles"), () => HttpResponse.error()));
    serveDocuments(withoutLiability);
    await renderWithQuery(<ComplianceScreen />);

    await screen.findByText("Public Liability · Missing");
    expect(
      screen.queryByText("Vehicle Registration · Missing"),
    ).not.toBeOnTheScreen();
  });
});

import { screen } from "@testing-library/react-native";

import { renderWithQuery } from "@/test/render";

import { MyIncidentsScreen } from "./my-incidents-screen";
import { ReportIncidentScreen } from "./report-incident-screen";

jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));

describe("the incident screens", () => {
  it.each([
    ["Report incident", <ReportIncidentScreen key="new" />],
    ["My incidents", <MyIncidentsScreen key="list" />],
  ])("shows the title %p", async (title, element) => {
    await renderWithQuery(element);

    expect(screen.getByRole("header", { name: title })).toBeOnTheScreen();
  });
});

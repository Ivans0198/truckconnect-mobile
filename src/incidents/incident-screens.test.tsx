import { render, screen } from "@testing-library/react-native";

import { IncidentDetailScreen } from "./incident-detail-screen";
import { MyIncidentsScreen } from "./my-incidents-screen";
import { ReportIncidentScreen } from "./report-incident-screen";

describe("the incident screens", () => {
  it.each([
    ["Report incident", <ReportIncidentScreen key="new" />],
    ["My incidents", <MyIncidentsScreen key="list" />],
    ["Incident", <IncidentDetailScreen key="detail" />],
  ])("shows the title %p", async (title, element) => {
    await render(element);

    expect(screen.getByRole("header", { name: title })).toBeOnTheScreen();
  });
});

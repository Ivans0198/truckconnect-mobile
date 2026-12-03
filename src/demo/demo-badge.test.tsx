import { render, screen } from "@testing-library/react-native";

import { DemoBadge } from "./demo-badge";

const mockIsDemo = jest.fn<boolean, []>();
jest.mock("./is-demo", () => ({
  get isDemo() {
    return mockIsDemo();
  },
}));

describe("DemoBadge", () => {
  it("renders DEMO with its accessibility label when demo is on", async () => {
    mockIsDemo.mockReturnValue(true);

    await render(<DemoBadge />);

    expect(screen.getByText("DEMO")).toBeOnTheScreen();
    expect(screen.getByLabelText("Demo build, test data")).toBeOnTheScreen();
  });

  it("does not block the touches of what is underneath", async () => {
    mockIsDemo.mockReturnValue(true);

    await render(<DemoBadge />);

    expect(screen.getByTestId("demo-badge").props.pointerEvents).toBe("none");
  });

  it("is announced once and does not grab the focus", async () => {
    mockIsDemo.mockReturnValue(true);

    await render(<DemoBadge />);

    const badge = screen.getByTestId("demo-badge");
    expect(badge.props.accessible).toBe(true);
    expect(badge.props.autoFocus).toBeUndefined();
    expect(badge.props.importantForAccessibility).not.toBe("yes");
  });

  it("returns null when demo is off", async () => {
    mockIsDemo.mockReturnValue(false);

    await render(<DemoBadge />);

    expect(screen.queryByText("DEMO")).toBeNull();
    expect(screen.queryByTestId("demo-badge")).toBeNull();
  });
});

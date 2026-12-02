import { render, screen } from "@testing-library/react-native";

import { Skeleton } from "./skeleton";

describe("Skeleton", () => {
  it("is a progressbar with the given label", async () => {
    await render(<Skeleton label="Loading your hours" />);

    expect(
      screen.getByRole("progressbar", { name: "Loading your hours" }),
    ).toBeTruthy();
  });

  it("draws one block per height given", async () => {
    await render(<Skeleton label="Loading" blocks={[40, 80, 80]} />);

    expect(screen.getAllByTestId("skeleton-block")).toHaveLength(3);
  });
});

import { fireEvent, render, screen } from "@testing-library/react-native";

import { ApiFailure } from "@/api/api-failure";

import { LoadError } from "./load-error";
import { loadErrorMessage, RETRY_LABEL } from "./messages";

const server = new ApiFailure("server", 500);

describe("LoadError", () => {
  it("shows the shared message and announces it", async () => {
    await render(
      <LoadError subject="your hours" failure={server} onRetry={jest.fn()} />,
    );

    const message = screen.getByText(loadErrorMessage("your hours", server));
    expect(message.props.accessibilityLiveRegion).toBe("polite");
  });

  it("retries on press when the failure is retryable", async () => {
    const onRetry = jest.fn();
    await render(
      <LoadError subject="your hours" failure={server} onRetry={onRetry} />,
    );

    await fireEvent.press(screen.getByRole("button", { name: RETRY_LABEL }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it.each(["forbidden", "not-found", "rejected"] as const)(
    "has no retry button for a %s failure",
    async (kind) => {
      await render(
        <LoadError
          subject="this order"
          failure={new ApiFailure(kind, 403)}
          onRetry={jest.fn()}
        />,
      );

      expect(screen.queryByText(RETRY_LABEL)).toBeNull();
    },
  );

  it("uses the not-found reason the screen passes", async () => {
    const failure = new ApiFailure("not-found", 404);
    await render(
      <LoadError
        subject="this order"
        failure={failure}
        notFoundReason="This order is no longer yours."
        onRetry={jest.fn()}
      />,
    );

    expect(
      screen.getByText(
        loadErrorMessage(
          "this order",
          failure,
          "This order is no longer yours.",
        ),
      ),
    ).toBeTruthy();
  });

  it("fills the screen by default and not as a section", async () => {
    const { rerender } = await render(
      <LoadError subject="your hours" failure={server} onRetry={jest.fn()} />,
    );
    const screenStyle = screen.getByTestId("load-error").props.style;

    await rerender(
      <LoadError
        subject="your hours"
        failure={server}
        onRetry={jest.fn()}
        variant="section"
      />,
    );
    const sectionStyle = screen.getByTestId("load-error").props.style;

    expect(JSON.stringify(screenStyle)).toContain('"flex":1');
    expect(JSON.stringify(sectionStyle)).not.toContain('"flex":1');
  });
});

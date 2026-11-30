import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";

import { drag } from "@/test/touch";

import { SignaturePad, type Stroke } from "./signature-pad";

function Harness({
  showEmptyError = false,
}: {
  showEmptyError?: boolean;
}): React.JSX.Element {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  return (
    <SignaturePad
      strokes={strokes}
      onStrokesChange={setStrokes}
      savedUri={null}
      onClearSaved={jest.fn()}
      svgRef={{ current: null }}
      onLayoutSize={jest.fn()}
      showEmptyError={showEmptyError}
    />
  );
}

const strokeCount = () => screen.queryAllByTestId("signature-stroke").length;

describe("SignaturePad", () => {
  it("is announced as a signature pad", async () => {
    await render(<Harness />);

    expect(screen.getByLabelText("Signature pad")).toBeOnTheScreen();
    expect(screen.getByText("Customer signature")).toBeOnTheScreen();
  });

  it("adds one stroke per gesture", async () => {
    await render(<Harness />);
    const pad = screen.getByLabelText("Signature pad");

    await drag(pad, [
      [10, 10],
      [40, 30],
      [80, 20],
    ]);
    expect(strokeCount()).toBe(1);

    await drag(pad, [
      [20, 60],
      [90, 70],
    ]);
    expect(strokeCount()).toBe(2);
  });

  it("draws a dot for a tap", async () => {
    await render(<Harness />);

    await drag(screen.getByLabelText("Signature pad"), [[30, 30]]);

    expect(strokeCount()).toBe(1);
  });

  it("empties the pad with Clear", async () => {
    await render(<Harness />);
    await drag(screen.getByLabelText("Signature pad"), [
      [10, 10],
      [40, 30],
    ]);

    await fireEvent.press(screen.getByRole("button", { name: "Clear" }));

    expect(strokeCount()).toBe(0);
  });

  it("says the pad is empty when asked to", async () => {
    await render(<Harness showEmptyError />);

    expect(screen.getByText("Ask the receiver to sign")).toBeOnTheScreen();
  });

  it("does not nag before the first attempt", async () => {
    await render(<Harness />);

    expect(screen.queryByText("Ask the receiver to sign")).toBeNull();
  });
});

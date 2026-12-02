import { render, screen } from "@testing-library/react-native";

import { Caption, MAX_FONT_SCALE, Text, TextInput } from "./text";

describe("Text", () => {
  it("caps the system font scale at MAX_FONT_SCALE", async () => {
    await render(<Text>Ready</Text>);

    expect(screen.getByText("Ready").props.maxFontSizeMultiplier).toBe(
      MAX_FONT_SCALE,
    );
  });

  it("caps the font scale at 130%", () => {
    expect(MAX_FONT_SCALE).toBe(1.3);
  });

  it("keeps the style and the other props it was given", async () => {
    await render(
      <Text style={{ fontSize: 20 }} testID="label">
        Ready
      </Text>,
    );

    expect(screen.getByTestId("label").props.style).toEqual(
      expect.objectContaining({ fontSize: 20 }),
    );
  });
});

describe("TextInput", () => {
  it("caps the system font scale at MAX_FONT_SCALE", async () => {
    await render(<TextInput accessibilityLabel="Email" />);

    expect(screen.getByLabelText("Email").props.maxFontSizeMultiplier).toBe(
      MAX_FONT_SCALE,
    );
  });
});

describe("Caption", () => {
  it("is marked as a legend so the 16px minimum does not apply", async () => {
    await render(<Caption>Updated 2 min ago</Caption>);

    expect(screen.getByText("Updated 2 min ago").props.dataSet).toEqual({
      caption: "true",
    });
  });

  it("also caps the font scale", async () => {
    await render(<Caption>Updated 2 min ago</Caption>);

    expect(
      screen.getByText("Updated 2 min ago").props.maxFontSizeMultiplier,
    ).toBe(MAX_FONT_SCALE);
  });
});

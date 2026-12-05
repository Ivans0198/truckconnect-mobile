import { act, fireEvent, render, screen } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { createGestureController } from "react-native-gesture-handler/jest-utils";
import * as Reanimated from "react-native-reanimated";

import { TOUCH_TARGET_MIN } from "@/theme/tokens";

import {
  ARROW_PATH,
  NEXT_STEP_LOCK_MS,
  NextStepButton,
  SWIPE_THRESHOLD,
  THUMB_SIZE,
  swipeTravel,
} from "./next-step-button";

const TRACK_WIDTH = 340;
const TRAVEL = swipeTravel(TRACK_WIDTH);
const GESTURE_ID = "next-step-thumb";
const TAP_ID = "next-step-tap";

function Root({ children }: { children: React.ReactNode }) {
  return <GestureHandlerRootView>{children}</GestureHandlerRootView>;
}

const useReducedMotion = Reanimated.useReducedMotion as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  useReducedMotion.mockReturnValue(false);
  jest.useFakeTimers({
    doNotFake: ["nextTick", "setImmediate", "queueMicrotask"],
  });
});
afterEach(() => jest.useRealTimers());

async function renderButton(label = "Arrived at Pickup") {
  const onPress = jest.fn();
  const view = await render(
    <NextStepButton label={label} onPress={onPress} />,
    {
      wrapper: Root,
    },
  );
  await act(async () => {
    fireEvent(screen.getByTestId("next-step-track"), "layout", {
      nativeEvent: { layout: { width: TRACK_WIDTH, height: 90, x: 0, y: 0 } },
    });
  });
  return { onPress, ...view };
}

// Arrastra el pulgar `fraction` del recorrido y suelta.
async function swipe(fraction: number): Promise<void> {
  const pan = createGestureController(GESTURE_ID);
  await act(async () => {
    pan.begin();
    pan.activate();
    pan.update({ translationX: fraction * TRAVEL * 0.5 });
    pan.update({ translationX: fraction * TRAVEL });
    pan.end({ translationX: fraction * TRAVEL });
  });
}

describe("tap", () => {
  it("does not advance the order", async () => {
    const { onPress } = await renderButton();

    await fireEvent.press(
      screen.getByRole("button", { name: "Arrived at Pickup" }),
    );

    expect(onPress).not.toHaveBeenCalled();
  });

  it("bounces the thumb as a hint", async () => {
    const { onPress } = await renderButton();

    await act(async () => {
      const tap = createGestureController(TAP_ID);
      tap.begin();
      tap.activate();
      tap.end();
    });

    expect(Reanimated.withSequence).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("does not vibrate", async () => {
    await renderButton();

    await fireEvent.press(
      screen.getByRole("button", { name: "Arrived at Pickup" }),
    );

    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });
});

describe("swipe below threshold", () => {
  it("does not advance at 84% of the travel", async () => {
    const { onPress } = await renderButton();

    await swipe(0.84);

    expect(onPress).not.toHaveBeenCalled();
    expect(screen.queryByText(/^Done:/)).toBeNull();
  });
});

describe("cancelled gesture", () => {
  it("does not advance when the system cancels the drag past the threshold", async () => {
    const { onPress } = await renderButton();
    const pan = createGestureController(GESTURE_ID);

    await act(async () => {
      pan.begin();
      pan.activate();
      pan.update({ translationX: TRAVEL });
      pan.cancel();
    });

    expect(onPress).not.toHaveBeenCalled();
  });
});

describe("swipe past threshold", () => {
  it.each([[SWIPE_THRESHOLD], [1]])(
    "advances once at %s of the travel",
    async (fraction) => {
      const { onPress } = await renderButton();

      await swipe(fraction);

      expect(onPress).toHaveBeenCalledTimes(1);
    },
  );

  it("does not go past the end of the track", async () => {
    const { onPress } = await renderButton();

    await swipe(1.6);

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("exports a thumb at least as tall as the minimum touch target", async () => {
    expect(THUMB_SIZE).toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
  });
});

describe("confirmation state", () => {
  it("shows the completed step while the prop already changed, then the next one", async () => {
    const { rerender } = await renderButton("Arrived at Pickup");

    await swipe(1);
    await rerender(
      <NextStepButton label="Start Loading" onPress={jest.fn()} />,
    );

    expect(screen.getByText("Done: Arrived at Pickup")).toBeOnTheScreen();

    await act(async () => {
      jest.advanceTimersByTime(NEXT_STEP_LOCK_MS);
    });

    expect(screen.queryByText(/^Done:/)).toBeNull();
    expect(
      screen.getByRole("button", { name: "Start Loading" }),
    ).toBeOnTheScreen();
    expect(screen.getByText("Swipe to confirm")).toBeOnTheScreen();
  });

  it("shows the resting look: kicker, label and help text", async () => {
    await renderButton();

    expect(screen.getByText("Next step")).toBeOnTheScreen();
    expect(screen.getByText("Arrived at Pickup")).toBeOnTheScreen();
    expect(screen.getByText("Swipe to confirm")).toBeOnTheScreen();
  });

  it("shows the check in the thumb and no fixed arrow", async () => {
    await renderButton();
    await swipe(1);

    expect(screen.getByText("Done: Arrived at Pickup")).toBeOnTheScreen();
    expect(arrowPaths()).toHaveLength(0);
  });
});

type Json = ReturnType<typeof screen.toJSON>;
type JsonNode = NonNullable<Extract<Json, { type: string }>>;

// Cuenta los trazos de la flecha en el árbol renderizado y dice dentro de qué
// testIDs están.
function arrowPaths(): { insideThumb: boolean }[] {
  const found: { insideThumb: boolean }[] = [];
  const walk = (node: unknown, insideThumb: boolean): void => {
    if (Array.isArray(node)) {
      node.forEach((child) => walk(child, insideThumb));
      return;
    }
    if (typeof node !== "object" || node === null) return;
    const { props, children } = node as JsonNode;
    const inThumb = insideThumb || props?.testID === "next-step-thumb";
    if (props?.d === ARROW_PATH) found.push({ insideThumb: inThumb });
    walk(children, inThumb);
  };
  walk(screen.toJSON(), false);
  return found;
}

describe("resting look", () => {
  it("shows a single arrow, inside the thumb", async () => {
    await renderButton();

    expect(arrowPaths()).toEqual([{ insideThumb: true }]);
  });
});

describe("lock", () => {
  it("ignores a second swipe during the confirmation", async () => {
    const { onPress } = await renderButton();

    await swipe(1);
    await swipe(1);

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("accepts another swipe once the lock ends", async () => {
    const { onPress } = await renderButton();

    await swipe(1);
    await act(async () => {
      jest.advanceTimersByTime(NEXT_STEP_LOCK_MS);
    });
    await swipe(1);

    expect(onPress).toHaveBeenCalledTimes(2);
  });
});

describe("haptics", () => {
  it("vibrates with success when the swipe completes", async () => {
    await renderButton();

    await swipe(1);

    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it("gives a medium impact when crossing the threshold", async () => {
    await renderButton();

    await swipe(1);

    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Medium,
    );
  });

  it("stays quiet on a short drag", async () => {
    await renderButton();

    await swipe(0.4);

    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });
});

describe("accessibility", () => {
  it("is a button named after the step, with a hint", async () => {
    await renderButton();

    const control = screen.getByRole("button", { name: "Arrived at Pickup" });

    expect(control.props.accessibilityHint).toBe("Swipe right to confirm");
  });

  it("advances with the activate accessibility action", async () => {
    const { onPress } = await renderButton();

    await fireEvent(
      screen.getByRole("button", { name: "Arrived at Pickup" }),
      "accessibilityAction",
      { nativeEvent: { actionName: "activate" } },
    );

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Done: Arrived at Pickup")).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
  });

  it("announces the confirmation in a polite live region", async () => {
    await renderButton();

    await swipe(1);

    const done = screen.getByText("Done: Arrived at Pickup");
    expect(done.props.accessibilityLiveRegion).toBe("polite");
  });
});

describe("reduced motion", () => {
  it("confirms without springs or bounces", async () => {
    useReducedMotion.mockReturnValue(true);
    const { onPress } = await renderButton();

    await swipe(1);

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Done: Arrived at Pickup")).toBeOnTheScreen();
    expect(Reanimated.withSpring).not.toHaveBeenCalled();
    expect(Reanimated.withSequence).not.toHaveBeenCalled();
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
  });

  it("does not bounce on a tap", async () => {
    useReducedMotion.mockReturnValue(true);
    await renderButton();

    await fireEvent.press(
      screen.getByRole("button", { name: "Arrived at Pickup" }),
    );

    expect(Reanimated.withSequence).not.toHaveBeenCalled();
  });
});

describe("unmount", () => {
  it("leaves no timer alive when unmounted during the confirmation", async () => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    const { unmount } = await renderButton();

    await swipe(1);
    await unmount();
    await act(async () => {
      jest.advanceTimersByTime(NEXT_STEP_LOCK_MS * 2);
    });

    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});

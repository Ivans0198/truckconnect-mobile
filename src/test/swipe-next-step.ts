import { act, fireEvent, type screen } from "@testing-library/react-native";
import { createGestureController } from "react-native-gesture-handler/jest-utils";

import { swipeTravel, THUMB_GESTURE_ID } from "@/orders/next-step-button";

const TRACK_WIDTH = 340;

// Desliza el control de "Next step" hasta el final, como el dedo del
// conductor: mide la pista, arrastra el pulgar y suelta.
export async function swipeNextStep(
  control: ReturnType<typeof screen.getByTestId>,
): Promise<void> {
  await act(async () => {
    fireEvent(control, "layout", {
      nativeEvent: { layout: { width: TRACK_WIDTH, height: 90, x: 0, y: 0 } },
    });
  });
  const pan = createGestureController(THUMB_GESTURE_ID);
  await act(async () => {
    pan.begin();
    pan.activate();
    pan.update({ translationX: swipeTravel(TRACK_WIDTH) });
    pan.end({ translationX: swipeTravel(TRACK_WIDTH) });
  });
}

import { fireEvent, type screen } from "@testing-library/react-native";

type ReactTestInstance = ReturnType<typeof screen.getByLabelText>;

// Lo que PanResponder lee de un toque: el historial que React Native arma en
// el sistema de respuesta.
function touchEvent(x: number, y: number) {
  return {
    nativeEvent: { locationX: x, locationY: y, pageX: x, pageY: y },
    touchHistory: {
      indexOfSingleActiveTouch: 0,
      mostRecentTimeStamp: 1,
      numberActiveTouches: 1,
      touchBank: [
        {
          touchActive: true,
          startPageX: x,
          startPageY: y,
          startTimeStamp: 1,
          currentPageX: x,
          currentPageY: y,
          currentTimeStamp: 1,
          previousPageX: x,
          previousPageY: y,
          previousTimeStamp: 1,
        },
      ],
    },
  };
}

// Un dedo que baja en el primer punto, pasa por el resto y se levanta.
export async function drag(
  target: ReactTestInstance,
  points: readonly [number, number][],
): Promise<void> {
  const [first, ...rest] = points;
  if (first === undefined) return;
  await fireEvent(target, "responderGrant", touchEvent(...first));
  for (const point of rest) {
    await fireEvent(target, "responderMove", touchEvent(...point));
  }
  const last = points.at(-1) ?? first;
  await fireEvent(target, "responderRelease", touchEvent(...last));
}

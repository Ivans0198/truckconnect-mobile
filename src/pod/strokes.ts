export type Point = { x: number; y: number };
// Un trazo es lo que se dibuja entre bajar y levantar el dedo.
export type Stroke = Point[];

// "M x y L x y ...": un toque suelto es un trazo de un punto, que se dibuja
// como un punto gracias al extremo redondo.
export function pathOf(stroke: Stroke): string {
  const [first, ...rest] = stroke;
  if (first === undefined) return "";
  const lines = (rest.length === 0 ? [first] : rest).map(
    ({ x, y }) => `L${x} ${y}`,
  );
  return [`M${first.x} ${first.y}`, ...lines].join(" ");
}

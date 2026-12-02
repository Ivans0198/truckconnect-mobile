import type { ReactTestInstance } from "react-test-renderer";
import { screen } from "@testing-library/react-native";

// Los textos de la pantalla en el orden en que se dibujan: para probar que un
// bloque queda arriba de otro.
export function renderedTexts(): string[] {
  const texts: string[] = [];
  const visit = (node: ReactTestInstance | string): void => {
    if (typeof node === "string") return;
    if (String(node.type) === "Text") {
      const content = node.props.children;
      texts.push(Array.isArray(content) ? content.join("") : String(content));
      return;
    }
    node.children.forEach(visit);
  };
  visit(screen.root as unknown as ReactTestInstance);
  return texts;
}

import { ESLint } from "eslint";

// Los imports de Text y TextInput tienen que venir de @/ui/text: ahí vive el
// tope de letra del 130%.
async function lint(filePath: string, code: string) {
  // eslint.config.js se carga con require: el import dinámico de ESLint no
  // corre dentro de jest sin --experimental-vm-modules.
  const eslint = new ESLint({
    cwd: process.cwd(),
    overrideConfigFile: true,
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    overrideConfig: require("../../eslint.config.js"),
  });
  const results = await eslint.lintText(code, { filePath });
  const result = results[0]!;
  return result.messages.filter((m) => m.ruleId === "no-restricted-imports");
}

describe("no-restricted-imports para Text y TextInput", () => {
  it("falla si un archivo importa Text de react-native", async () => {
    const messages = await lint(
      "src/orders/x.tsx",
      'import { Text } from "react-native";\nexport const X = Text;\n',
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]?.severity).toBe(2);
  });

  it("falla con TextInput junto a otros imports", async () => {
    const messages = await lint(
      "app/x.tsx",
      'import { View, TextInput } from "react-native";\nexport const X = [View, TextInput];\n',
    );
    expect(messages).toHaveLength(1);
  });

  it("permite el import en src/ui/text.tsx", async () => {
    const messages = await lint(
      "src/ui/text.tsx",
      'import { Text } from "react-native";\nexport const X = Text;\n',
    );
    expect(messages).toHaveLength(0);
  });

  it("permite el resto de los imports de react-native", async () => {
    const messages = await lint(
      "src/orders/x.tsx",
      'import { View } from "react-native";\nexport const X = View;\n',
    );
    expect(messages).toHaveLength(0);
  });
});

import { ESLint } from "eslint";

async function lint(filePath: string, code: string) {
  const eslint = new ESLint({
    cwd: process.cwd(),
    overrideConfigFile: true,
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    overrideConfig: require("../../eslint.config.js"),
  });
  const results = await eslint.lintText(code, { filePath });
  return results[0]!.messages.filter(
    (m) => m.ruleId === "no-restricted-syntax",
  );
}

const CODE =
  'import { palette } from "@/theme/tokens";\nexport const X = palette.blue600;\n';

describe("no-restricted-syntax para palette", () => {
  it("falla si un archivo de src lee palette", async () => {
    const messages = await lint("src/orders/x.tsx", CODE);
    expect(messages).toHaveLength(1);
    expect(messages[0]?.severity).toBe(2);
  });

  it("falla en app/", async () => {
    expect(await lint("app/x.tsx", CODE)).toHaveLength(1);
  });

  it("lo permite en src/theme/tokens.ts", async () => {
    expect(await lint("src/theme/tokens.ts", CODE)).toHaveLength(0);
  });

  it("lo permite en los tests de src/theme", async () => {
    expect(await lint("src/theme/tokens.test.ts", CODE)).toHaveLength(0);
  });

  it("no toca los roles", async () => {
    const code =
      'import { colors } from "@/theme/tokens";\nexport const X = colors.primary;\n';
    expect(await lint("src/orders/x.tsx", code)).toHaveLength(0);
  });
});

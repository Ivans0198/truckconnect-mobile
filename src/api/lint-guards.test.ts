import path from "node:path";

import { ESLint } from "eslint";

const ROOT = path.resolve(__dirname, "../..");
// Jest no deja que ESLint cargue la config con import() dinámico: se carga
// con require y se le pasa ya resuelta.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const config = require("../../eslint.config.js");
const eslint = new ESLint({
  cwd: ROOT,
  overrideConfigFile: true,
  overrideConfig: config,
});

async function fetchErrors(filePath: string): Promise<number> {
  const [result] = await eslint.lintText("export const x = fetch('/a');\n", {
    filePath: path.join(ROOT, filePath),
  });
  return (result?.messages ?? []).filter(
    (m) => m.ruleId === "no-restricted-globals",
  ).length;
}

describe("fetch outside the generated client", () => {
  it("is an error in app code", async () => {
    expect(await fetchErrors("src/orders/x.ts")).toBe(1);
    expect(await fetchErrors("app/x.tsx")).toBe(1);
  });

  it.each([
    "src/api/client.ts",
    "src/uploads/presigned-upload.ts",
    "src/uploads/pick-file.web.ts",
    "src/uploads/read-file.web.ts",
    "src/pod/pod-files.web.ts",
    "src/incidents/incident-files.web.ts",
  ])("is allowed in %s", async (file) => {
    expect(await fetchErrors(file)).toBe(0);
  });
});

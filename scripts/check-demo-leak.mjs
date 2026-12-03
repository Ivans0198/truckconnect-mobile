// Uso: node scripts/check-demo-leak.mjs <dir del export de producción>
// Exporta el bundle demo a un directorio temporal, busca los marcadores de los
// datos de prueba en los dos y falla si producción los trae o si el control
// positivo (el demo) no los encuentra.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { checkLeak } from "./demo-leak-lib.mjs";

const prodDir = process.argv[2];
if (!prodDir) {
  console.error(
    "Usage: node scripts/check-demo-leak.mjs <production export dir>",
  );
  process.exit(64);
}

const demoDir = mkdtempSync(join(tmpdir(), "tc-demo-export-"));
try {
  const result = spawnSync(
    "pnpm",
    [
      "exec",
      "expo",
      "export",
      "--platform",
      "android",
      "--output-dir",
      demoDir,
    ],
    {
      stdio: "inherit",
      env: { ...process.env, EXPO_PUBLIC_DEMO: "1", APP_VARIANT: "demo" },
    },
  );
  if (result.status !== 0) {
    console.error("The demo export failed, so the guard cannot run.");
    process.exit(1);
  }
  const problems = checkLeak({ prodDir, demoDir });
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log("Demo guard OK: no test data in the production bundle.");
} finally {
  rmSync(demoDir, { recursive: true, force: true });
}

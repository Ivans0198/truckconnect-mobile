import { Buffer } from "node:buffer";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// Strings de los datos de prueba (src/mocks). Se listan aquí a propósito: el
// guardia no importa código de la app. El bundle es bytecode de Hermes y los
// strings quedan en su tabla, así que se busca en binario.
export const MARKERS = ["driver@truckconnect.test", "driver-password"];

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else yield path;
  }
}

/** Devuelve { marker, file } por cada marcador que aparece en algún archivo. */
export function findMarkers(dir, markers = MARKERS) {
  const found = [];
  for (const file of walk(dir)) {
    const content = readFileSync(file);
    for (const marker of markers) {
      if (content.includes(Buffer.from(marker, "utf8"))) {
        found.push({ marker, file });
      }
    }
  }
  return found;
}

/**
 * Producción no debe traer ningún marcador. El export demo es el control
 * positivo: si ahí no aparece cada marcador, la búsqueda no sirve y el
 * resultado de producción no prueba nada. Devuelve la lista de problemas.
 */
export function checkLeak({ prodDir, demoDir, markers = MARKERS }) {
  const problems = [];
  for (const { marker, file } of findMarkers(prodDir, markers)) {
    problems.push(`LEAK: "${marker}" found in production bundle file ${file}`);
  }
  const inDemo = new Set(findMarkers(demoDir, markers).map((f) => f.marker));
  for (const marker of markers) {
    if (!inDemo.has(marker)) {
      problems.push(
        `POSITIVE CONTROL FAILED: "${marker}" not found in the demo bundle, so the search proves nothing`,
      );
    }
  }
  return problems;
}

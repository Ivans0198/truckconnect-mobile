import type { Vehicle } from "@/profile/queries";

import { DOC_TYPES, type ComplianceDocument, type DocType } from "./types";

// Lo que el back exige para asignar un pedido (AssignmentService).
const REQUIRED_DOC_TYPES: readonly DocType[] = [
  "DRIVER_LICENCE",
  "VEHICLE_REGO",
  "PUBLIC_LIABILITY",
];

// La rego es por vehículo. Sin vehículos conocidos (cargando, con error o sin
// ninguno activo) no hay contra qué comparar y alcanza con que exista una.
function covers(
  document: ComplianceDocument,
  docType: DocType,
  vehicles: readonly Vehicle[] | undefined,
): boolean {
  if (document.docType !== docType) return false;
  if (docType !== "VEHICLE_REGO" || !vehicles || vehicles.length === 0) {
    return true;
  }
  return vehicles.some((vehicle) => vehicle.id === document.vehicleId);
}

// Los tipos obligatorios sin ningún documento, en el orden de las tarjetas. Un
// documento en revisión, rechazado o vencido no falta: ya tiene su tarjeta.
export function missingDocTypes(
  documents: readonly ComplianceDocument[],
  vehicles: readonly Vehicle[] | undefined,
): DocType[] {
  return DOC_TYPES.filter(
    (docType) =>
      REQUIRED_DOC_TYPES.includes(docType) &&
      !documents.some((document) => covers(document, docType, vehicles)),
  );
}

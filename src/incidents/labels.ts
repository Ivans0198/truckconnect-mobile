import { labelFor } from "@/format/enum-label";

import type { Incident, IncidentReason, IncidentStatus } from "./types";

// Orden del contrato (IncidentReason).
export const INCIDENT_REASON_LABELS: Record<IncidentReason, string> = {
  VEHICLE_BREAKDOWN: "Vehicle breakdown",
  TRAFFIC_ACCIDENT: "Traffic accident",
  LOAD_DAMAGE: "Load damage",
  LOAD_DISCREPANCY: "Load discrepancy",
  SITE_ACCESS_DENIED: "Site access denied",
  UNSAFE_SITE_CONDITIONS: "Unsafe site conditions",
  EQUIPMENT_FAILURE: "Equipment failure",
  THEFT_OR_VANDALISM: "Theft or vandalism",
  INJURY_OR_MEDICAL: "Injury or medical",
  WEATHER_OR_ROAD: "Weather or road",
  OTHER: "Other",
};

export const INCIDENT_STATUS_LABELS: Record<IncidentStatus, string> = {
  OPEN: "Open",
  IN_REVIEW: "In review",
  SOLVED: "Solved",
};

// El back puede mandar un valor que el contrato no declara (C-1).
export const UNKNOWN_STATUS_LABEL = "Unknown status";
export const UNKNOWN_REASON_LABEL = "Unknown reason";

export function statusLabelOf(status: string): string {
  return labelFor(INCIDENT_STATUS_LABELS, status, UNKNOWN_STATUS_LABEL);
}

export const REDACTED_TITLE_TEXT = "Details cleared";

// Los campos que la retención deja en null pasan siempre por estas funciones.
export function reasonTextOf(
  incident: Pick<Incident, "reason" | "reasonOther">,
): string {
  if (incident.reason === "OTHER" && incident.reasonOther) {
    return incident.reasonOther;
  }
  return labelFor(
    INCIDENT_REASON_LABELS,
    incident.reason,
    UNKNOWN_REASON_LABEL,
  );
}

export function titleTextOf(incident: Pick<Incident, "title">): string {
  return incident.title ?? REDACTED_TITLE_TEXT;
}

export function isRedacted(incident: Pick<Incident, "redactedAt">): boolean {
  return incident.redactedAt !== null;
}

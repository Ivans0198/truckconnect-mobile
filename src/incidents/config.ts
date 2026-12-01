import { INCIDENT_DRAFT_RETENTION_DAYS_DEFAULT } from "./constants";

// Un entero positivo se usa tal cual. Cualquier otro valor cae al defecto: un
// valor mal escrito nunca borra evidencia antes de tiempo (research R15). Una
// variable sin definir es el caso normal y no avisa.
export function resolveDraftRetentionDays(value: string | undefined): number {
  if (value === undefined) return INCIDENT_DRAFT_RETENTION_DAYS_DEFAULT;
  const days = Number(value);
  if (value.trim() !== "" && Number.isInteger(days) && days > 0) return days;
  console.warn(
    `EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS is "${value}", which is not a positive whole number. Using ${INCIDENT_DRAFT_RETENTION_DAYS_DEFAULT} days.`,
  );
  return INCIDENT_DRAFT_RETENTION_DAYS_DEFAULT;
}

// Acceso literal: Expo solo incrusta la variable al construir si se escribe así.
export const INCIDENT_DRAFT_RETENTION_DAYS = resolveDraftRetentionDays(
  process.env.EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS,
);

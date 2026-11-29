import type { components } from "@/api/schema";

import { driverAccountFixture } from "./auth-fixtures";
import type { DevRoute } from "./dev-auth-handlers";

type FatigueStatus = components["schemas"]["FatigueStatusResponseDto"];

const HTTP_OK = 200;
const HTTP_CREATED = 201;
const DAILY_LIMIT_HOURS = 12;
const WEEKLY_LIMIT_HOURS = 72;
const MS_PER_HOUR = 3_600_000;

const jsonResponse = (body: unknown, status = HTTP_OK): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

// El conductor de prueba empieza fuera de turno, sin horas hoy: el flow de
// Maestro ve "Starts your day" en "Accept & Start".
const offDuty = (): FatigueStatus => ({
  state: "off_duty",
  driverId: driverAccountFixture.id,
  hoursWorked: 0,
  breakMinutes: 0,
  dayStartedAt: null,
  lastBreakEndAt: null,
  nextBreakDueAt: null,
  hoursRemaining: DAILY_LIMIT_HOURS,
});

// Solo lo que "Accept & Start" y la regla de aceptar leen: el estado del día,
// el resumen de la semana y la lista de eventos. Con estado en memoria, como
// el back: "start-day" pone el día en marcha.
export function createDevFatigueRoutes(
  baseUrl: string,
  now: () => Date,
): DevRoute[] {
  let status = offDuty();
  return [
    {
      method: "GET",
      url: `${baseUrl}/fatigue/status`,
      handle: () => jsonResponse(status),
    },
    {
      method: "GET",
      url: `${baseUrl}/fatigue/week-summary`,
      handle: () =>
        jsonResponse({
          totalHoursWorked: 0,
          remainingHours: WEEKLY_LIMIT_HOURS,
          byDay: [],
        }),
    },
    {
      method: "GET",
      url: `${baseUrl}/fatigue/events`,
      handle: () => jsonResponse([]),
    },
    {
      method: "POST",
      url: `${baseUrl}/fatigue/start-day`,
      handle: () => {
        const startedAt = now();
        status = {
          ...status,
          state: "working",
          dayStartedAt: startedAt.toISOString(),
          nextBreakDueAt: new Date(
            startedAt.getTime() + 5.25 * MS_PER_HOUR,
          ).toISOString(),
        };
        return jsonResponse(status, HTTP_CREATED);
      },
    },
  ];
}

import { useIsFocused } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";

import { unwrapResponse } from "@/api/api-failure";
import { api } from "@/api/client";
import { startOfMelbourneDay } from "@/format/time";

import type { FatigueEvent, FatigueStatus, WeekSummary } from "./types";

export const FATIGUE_KEY = ["fatigue"] as const;
export const FATIGUE_STATUS_KEY = ["fatigue", "status"] as const;
export const FATIGUE_EVENTS_KEY = ["fatigue", "events", "today"] as const;
export const FATIGUE_WEEK_KEY = ["fatigue", "week"] as const;

const REFRESH_INTERVAL_MS = 60_000;

// El evento lo fecha el servidor y `to` sale del reloj del teléfono: sin
// margen, un teléfono atrasado deja fuera del rango lo que acaba de registrar.
const PHONE_CLOCK_LAG_TOLERANCE_MS = 5 * 60_000;

// Los fetchers lanzan un ApiFailure ante un fallo, como toda query de la app.
export async function fetchFatigueStatus(): Promise<FatigueStatus> {
  return unwrapResponse(api.GET("/fatigue/status"));
}

export async function fetchFatigueEvents(now: Date): Promise<FatigueEvent[]> {
  return unwrapResponse(
    api.GET("/fatigue/events", {
      params: {
        query: {
          from: startOfMelbourneDay(now).toISOString(),
          to: new Date(
            now.getTime() + PHONE_CLOCK_LAG_TOLERANCE_MS,
          ).toISOString(),
        },
      },
    }),
  );
}

export async function fetchWeekSummary(): Promise<WeekSummary> {
  return unwrapResponse(api.GET("/fatigue/week-summary"));
}

// Cada minuto solo mientras la pestaña está a la vista (research R2). La
// vuelta de la app desde segundo plano la cubre connectAppFocus.
function useRefreshInterval(): number | false {
  return useIsFocused() ? REFRESH_INTERVAL_MS : false;
}

export function useFatigueStatus(): UseQueryResult<FatigueStatus> {
  const refetchInterval = useRefreshInterval();
  return useQuery({
    queryKey: FATIGUE_STATUS_KEY,
    queryFn: fetchFatigueStatus,
    refetchInterval,
  });
}

export function useTodayFatigueEvents(): UseQueryResult<FatigueEvent[]> {
  const refetchInterval = useRefreshInterval();
  return useQuery({
    queryKey: FATIGUE_EVENTS_KEY,
    queryFn: () => fetchFatigueEvents(new Date()),
    refetchInterval,
  });
}

export function useWeekSummary(): UseQueryResult<WeekSummary> {
  const refetchInterval = useRefreshInterval();
  return useQuery({
    queryKey: FATIGUE_WEEK_KEY,
    queryFn: fetchWeekSummary,
    refetchInterval,
  });
}

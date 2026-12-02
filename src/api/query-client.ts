import { QueryClient } from "@tanstack/react-query";

import { ApiFailure } from "./api-failure";

// Los tres reintentos que TanStack Query hace por defecto.
const MAX_RETRIES = 3;

// Único para toda la app: endSession tiene que poder vaciar su caché.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failures, error) =>
        !(error instanceof ApiFailure && !error.isRetryable) &&
        failures < MAX_RETRIES,
    },
  },
});

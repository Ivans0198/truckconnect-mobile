import { actionErrorOf } from "@/fatigue/mutations";

export const START_DAY_LABEL = "Start Day";
export const SAVING_LABEL = "Saving...";

export function startFailureMessage(error: Error | null): string {
  const failure = actionErrorOf(error);
  const prefix = "Could not start your day.";
  if (failure?.kind === "offline") return `${prefix} No connection.`;
  if (failure?.kind === "rate-limited") {
    return `${prefix} Too many attempts, try again in a moment.`;
  }
  if (failure?.kind === "rejected") return `${prefix} ${failure.message}`;
  return `${prefix} Try again.`;
}

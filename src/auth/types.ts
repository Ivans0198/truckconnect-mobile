import type { components } from "@/api/schema";

export type AuthTokens = components["schemas"]["AuthTokensDto"];
export type Account = components["schemas"]["UserResponseDto"];

export type SignOutReason = "expired" | "inactive" | "replaced";

export type SessionState =
  | { status: "restoring" }
  | {
      status: "signedOut";
      reason: SignOutReason | null;
      // Solo con "replaced": los cambios que quedaron sin sincronizar.
      unsyncedCount?: number;
    }
  | { status: "signedIn" };

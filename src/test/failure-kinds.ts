import { http, HttpResponse } from "msw";

import type { ApiFailureKind } from "@/api/api-failure";

import { apiUrl, server } from "./server";

type Case = {
  name: string;
  respond: () => Response;
  kind: ApiFailureKind;
  status: number | undefined;
};

const CASES: Case[] = [
  {
    name: "a 500",
    respond: () => HttpResponse.json({ message: "boom" }, { status: 500 }),
    kind: "server",
    status: 500,
  },
  {
    name: "a dropped network",
    respond: () => HttpResponse.error(),
    kind: "offline",
    status: undefined,
  },
  {
    name: "a 403",
    respond: () => HttpResponse.json({ message: "no" }, { status: 403 }),
    kind: "forbidden",
    status: 403,
  },
];

// Un caso por tipo de fallo para un fetcher: rechaza con el ApiFailure del
// kind que toca (specs/148-endurecimiento, T006).
export function itRejectsWithApiFailure(
  path: string,
  call: () => Promise<unknown>,
): void {
  describe.each(CASES)("when the back answers $name", (c) => {
    it(`rejects with an ApiFailure ${c.kind}`, async () => {
      server.use(http.all(apiUrl(path), () => c.respond()));
      await expect(call()).rejects.toMatchObject({
        name: expect.stringMatching(/ApiFailure|UnavailableError/),
        kind: c.kind,
        status: c.status,
      });
    });
  });
}

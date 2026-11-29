import { http, HttpResponse } from "msw";

import type { Order, OrderStatus } from "@/orders/types";

import { fatigueStatusFixture } from "./fatigue-fixtures";
import { acceptedOrder } from "./order-fixtures";
import { apiUrl, server } from "./server";

export type World = {
  day: "off_duty" | "working";
  order: Order;
  calls: string[];
};

// Un back en memoria para "Accept & Start": cada POST cambia lo que los GET
// siguientes devuelven, como el real. `failing` hace fallar el POST de un
// paso, una sola vez; `calls` deja el orden en que se llamó a cada paso.
export function serveAcceptWorld(
  start: { day: World["day"]; order: Order },
  failing: Partial<Record<string, Response>> = {},
): World {
  const world: World = { ...start, calls: [] };
  const fail = (key: string): Response | undefined => {
    const response = failing[key];
    delete failing[key];
    return response;
  };
  server.use(
    http.get(apiUrl("/fatigue/status"), () =>
      HttpResponse.json({ ...fatigueStatusFixture, state: world.day }),
    ),
    http.get(apiUrl("/orders/:id"), () => HttpResponse.json(world.order)),
    http.post(apiUrl("/fatigue/start-day"), () => {
      world.calls.push("start-day");
      const failure = fail("start-day");
      if (failure) return failure;
      world.day = "working";
      return HttpResponse.json({ ...fatigueStatusFixture, state: "working" });
    }),
    http.post(apiUrl("/orders/:id/accept"), () => {
      world.calls.push("accept");
      const failure = fail("accept");
      if (failure) return failure;
      world.order = { ...acceptedOrder, id: world.order.id };
      return HttpResponse.json(world.order);
    }),
    http.post(apiUrl("/orders/:id/status"), async ({ request }) => {
      const body = (await request.json()) as { status: OrderStatus };
      world.calls.push(`status:${body.status}`);
      const failure = fail("status");
      if (failure) return failure;
      world.order = { ...world.order, status: body.status };
      return HttpResponse.json(world.order);
    }),
  );
  return world;
}

export const serverError = (message = "Order is no longer assignable") =>
  HttpResponse.json({ statusCode: 400, message }, { status: 400 });

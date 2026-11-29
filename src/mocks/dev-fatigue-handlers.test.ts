import { FATIGUE_NOW } from "@/test/fatigue-fixtures";
import { TEST_API_URL } from "@/test/env";

import { createDevFatigueRoutes } from "./dev-fatigue-handlers";
import { createMockedFetch } from "./mocked-fetch";

function createFetch(): typeof globalThis.fetch {
  return createMockedFetch({
    routes: createDevFatigueRoutes(TEST_API_URL, () => FATIGUE_NOW),
    realFetch: jest.fn(),
    baseUrl: TEST_API_URL,
  });
}

describe("dev fatigue handlers", () => {
  it("starts the driver off duty", async () => {
    const response = await createFetch()(`${TEST_API_URL}/fatigue/status`);

    expect(await response.json()).toMatchObject({
      state: "off_duty",
      hoursRemaining: 12,
    });
  });

  it("puts the day to work after start-day", async () => {
    const fetch = createFetch();

    const started = await fetch(`${TEST_API_URL}/fatigue/start-day`, {
      method: "POST",
    });
    const status = await (await fetch(`${TEST_API_URL}/fatigue/status`)).json();

    expect(started.ok).toBe(true);
    expect(status).toMatchObject({
      state: "working",
      dayStartedAt: FATIGUE_NOW.toISOString(),
    });
  });

  it("answers the week summary and the events the acceptance rule reads", async () => {
    const fetch = createFetch();

    const week = await (
      await fetch(`${TEST_API_URL}/fatigue/week-summary`)
    ).json();
    const events = await (await fetch(`${TEST_API_URL}/fatigue/events`)).json();

    expect(week).toMatchObject({ remainingHours: 72 });
    expect(events).toEqual([]);
  });
});

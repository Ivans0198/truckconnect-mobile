import { readFileSync } from "node:fs";
import { join } from "node:path";

import { TEST_API_URL } from "@/test/env";

import { createDevIncidentsRoutes } from "./dev-incidents-handlers";
import { createMockedFetch } from "./mocked-fetch";

type Item = { id: string; title: string | null; status: string };
type Page = { items: Item[]; total: number; page: number; limit: number };

function createFetch(): typeof globalThis.fetch {
  return createMockedFetch({
    routes: createDevIncidentsRoutes(
      TEST_API_URL,
      () => new Date("2026-12-01T01:00:00.000Z"),
    ),
    realFetch: jest.fn(),
    baseUrl: TEST_API_URL,
  });
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const report = {
  title: "Flat tyre",
  reason: "VEHICLE_BREAKDOWN",
  description: "Rear tyre blew out near the Clyde Road exit.",
};

async function list(fetch: typeof globalThis.fetch): Promise<Page> {
  const response = await fetch(`${TEST_API_URL}/incidents?page=1&limit=20`);
  return response.json();
}

describe("dev incidents handlers", () => {
  it("lists a page with one normal report and one redacted report", async () => {
    const { items, page, limit } = await list(createFetch());

    expect(items).toHaveLength(2);
    expect(items.filter((item) => item.title === null)).toHaveLength(1);
    expect(items.filter((item) => item.title !== null)).toHaveLength(1);
    expect([page, limit]).toEqual([1, 20]);
  });

  it.each(["page=1", "limit=20", ""])(
    "answers 400 when the query is %p, as the back does",
    async (query) => {
      const response = await createFetch()(
        `${TEST_API_URL}/incidents?${query}`,
      );

      expect(response.status).toBe(400);
      expect((await response.json()).message).toEqual(expect.any(String));
    },
  );

  it("returns a report by its id and 404 for one that does not exist", async () => {
    const fetch = createFetch();
    const { items } = await list(fetch);

    const found = await fetch(`${TEST_API_URL}/incidents/${items[0]!.id}`);
    const missing = await fetch(`${TEST_API_URL}/incidents/nope`);

    expect((await found.json()).id).toBe(items[0]!.id);
    expect(missing.status).toBe(404);
  });

  it("points the upload URL at the dev uploads of the same base URL and accepts the PUT", async () => {
    const fetch = createFetch();

    const response = await fetch(
      `${TEST_API_URL}/incidents/upload-url`,
      json("POST", { mimeType: "image/jpeg", fileSizeBytes: 9 }),
    );
    const target = await response.json();
    const put = await fetch(target.uploadUrl, { method: "PUT", body: "x" });

    expect(response.status).toBe(201);
    expect(target.uploadUrl).toBe(
      `${TEST_API_URL}/__dev-uploads/${target.fileKey}`,
    );
    expect(put.status).toBe(200);
  });

  it("registers a report as OPEN and lists it first", async () => {
    const fetch = createFetch();

    const created = await fetch(
      `${TEST_API_URL}/incidents`,
      json("POST", report),
    );
    const { items } = await list(fetch);

    expect(created.status).toBe(201);
    expect((await created.json()).status).toBe("OPEN");
    expect(items[0]).toMatchObject({ title: "Flat tyre", status: "OPEN" });
    expect(items).toHaveLength(3);
  });

  it("rejects a title that starts with Reject test, with a message", async () => {
    const response = await createFetch()(
      `${TEST_API_URL}/incidents`,
      json("POST", { ...report, title: "Reject test: gate" }),
    );

    expect(response.status).toBe(400);
    expect((await response.json()).message).toEqual(expect.any(String));
  });

  it("does not import msw, so Hermes can load it", () => {
    const source = readFileSync(
      join(__dirname, "dev-incidents-handlers.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/from ["']msw/);
  });
});

import fs from "node:fs";
import path from "node:path";

import { failureFromResponse, type ApiFailureKind } from "./api-failure";
import { USED_ENDPOINTS } from "./used-endpoints";
import { reasonFor } from "@/ui/states/messages";

type Spec = {
  paths: Record<string, Record<string, { responses: Record<string, unknown> }>>;
};

const ROOT = path.resolve(__dirname, "../..");
const spec = JSON.parse(
  fs.readFileSync(path.join(ROOT, "docs/openapi.json"), "utf8"),
) as Spec;

const KIND_BY_STATUS: Record<number, ApiFailureKind> = {
  400: "rejected",
  403: "forbidden",
  404: "not-found",
  429: "rate-limited",
};

const label = (e: { method: string; path: string }) =>
  `${e.method.toUpperCase()} ${e.path}`;

describe("USED_ENDPOINTS against docs/openapi.json", () => {
  it.each(USED_ENDPOINTS.map((e) => [label(e), e] as const))(
    "%s exists in the contract",
    (_name, endpoint) => {
      expect(spec.paths[endpoint.path]?.[endpoint.method]).toBeDefined();
    },
  );

  it("has no endpoint twice", () => {
    const names = USED_ENDPOINTS.map(label);
    expect(new Set(names).size).toBe(names.length);
  });

  it("matches the api.GET/POST/PATCH/DELETE calls in the code", () => {
    const found = new Set<string>();
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== "mocks" && entry.name !== "test") walk(full);
        } else if (
          /\.tsx?$/.test(entry.name) &&
          !/\.test\.tsx?$/.test(entry.name)
        ) {
          const source = fs.readFileSync(full, "utf8");
          for (const m of source.matchAll(
            /\b(?:api|authApi)\s*\.\s*(GET|POST|PATCH|DELETE)\(\s*"([^"]+)"/g,
          )) {
            found.add(`${m[1]} ${m[2]}`);
          }
        }
      }
    };
    walk(path.join(ROOT, "src"));
    walk(path.join(ROOT, "app"));
    expect([...found].sort()).toEqual(USED_ENDPOINTS.map(label).sort());
  });
});

describe("documented errors of each used endpoint", () => {
  it.each(USED_ENDPOINTS.map((e) => [label(e), e] as const))(
    "%s: every error but 401 has a kind and a shared message",
    (_name, endpoint) => {
      const responses =
        spec.paths[endpoint.path]?.[endpoint.method]?.responses ?? {};
      const errors = Object.keys(responses)
        .map(Number)
        .filter((status) => status >= 400 && status !== 401);
      for (const status of errors) {
        const failure = failureFromResponse(new Response(null, { status }));
        expect(failure.kind).toBe(KIND_BY_STATUS[status] ?? "server");
        if (failure.kind !== "not-found") {
          expect(reasonFor(failure.kind).length).toBeGreaterThan(0);
        }
      }
    },
  );
});

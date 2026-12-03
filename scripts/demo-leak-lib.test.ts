import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { MARKERS, checkLeak, findMarkers } from "./demo-leak-lib.mjs";

function bundle(content: Buffer | string): string {
  const dir = mkdtempSync(join(tmpdir(), "leak-"));
  mkdirSync(join(dir, "_expo"));
  writeFileSync(join(dir, "_expo", "index.hbc"), content);
  return dir;
}

const withMarkers = () =>
  bundle(Buffer.from(["\0\u0001", ...MARKERS, "\0"].join("\0"), "utf8"));

describe("demo leak guard", () => {
  it("lists at least the email and the password of the test driver", () => {
    expect(MARKERS).toEqual(
      expect.arrayContaining(["driver@truckconnect.test", "driver-password"]),
    );
  });

  it("finds a marker and names it and its file", () => {
    const found = findMarkers(withMarkers());
    expect(found.map((f: { marker: string }) => f.marker)).toEqual(MARKERS);
    expect(found[0]?.file).toContain("index.hbc");
  });

  it("passes when production is clean and the demo has every marker", () => {
    expect(
      checkLeak({ prodDir: bundle("clean"), demoDir: withMarkers() }),
    ).toEqual([]);
  });

  it("fails naming the marker and file when production leaks", () => {
    const problems = checkLeak({
      prodDir: withMarkers(),
      demoDir: withMarkers(),
    });
    expect(problems[0]).toContain("driver@truckconnect.test");
    expect(problems[0]).toContain("index.hbc");
  });

  it("fails the positive control when the demo lacks a marker", () => {
    const problems = checkLeak({
      prodDir: bundle("clean"),
      demoDir: withMarkers(),
      markers: [...MARKERS, "invented-marker-nowhere"],
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/POSITIVE CONTROL.*invented-marker-nowhere/);
  });
});

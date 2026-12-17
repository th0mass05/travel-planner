import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../app/helpers/tripDates.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const dates = {};
vm.runInNewContext(code, { exports: dates, Date, Intl });

function inZone(zone, run) {
  const previous = process.env.TZ;
  process.env.TZ = zone;
  try {
    assert.equal(Intl.DateTimeFormat().resolvedOptions().timeZone, zone);
    run();
  } finally {
    if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous;
  }
}

test("status follows the dates, not the saved value, and includes both end days", () => {
  const trip = { startDate: "2026-06-10", endDate: "2026-06-12", status: "upcoming" };
  const at = day => dates.tripStatus(trip, new Date(2026, 5, day, 23, 30));
  assert.equal(at(9), "upcoming");
  assert.equal(at(10), "ongoing");
  assert.equal(at(12), "ongoing");
  assert.equal(at(13), "completed");
});

test("status uses the user's own date, not UTC", () => {
  const trip = { startDate: "2026-06-10", endDate: "2026-06-12" };
  const instant = new Date("2026-06-13T02:00:00Z");
  inZone("America/New_York", () => assert.equal(dates.tripStatus(trip, instant), "ongoing"));
  inZone("Asia/Tokyo", () => assert.equal(dates.tripStatus(trip, instant), "completed"));
});

test("missing dates fall back to the saved status and year", () => {
  assert.equal(dates.tripStatus({ startDate: "", endDate: "", status: "completed" }), "completed");
  assert.equal(dates.tripStatus({}), "upcoming");
  assert.equal(dates.tripYear({ startDate: "", year: 2024 }), 2024);
  assert.equal(dates.formatDay("", { day: "numeric" }), "");
  assert.equal(dates.getDatesInRange("", "").length, 0);
});

test("days and years do not shift in any timezone", () => {
  for (const zone of ["America/Los_Angeles", "Europe/London", "Pacific/Auckland"]) inZone(zone, () => {
    assert.equal(dates.formatDay("2027-01-01", { day: "numeric" }), "1");
    assert.equal(dates.tripYear({ startDate: "2027-01-01", year: 2026 }), 2027);
  });
});

test("day lists survive clock changes", () => {
  for (const zone of ["America/New_York", "Europe/London"]) inZone(zone, () => {
    assert.equal(dates.getDatesInRange("2026-03-28", "2026-03-31").join(), "2026-03-28,2026-03-29,2026-03-30,2026-03-31");
    assert.equal(dates.getDatesInRange("2026-10-24", "2026-10-26").join(), "2026-10-24,2026-10-25,2026-10-26");
  });
});

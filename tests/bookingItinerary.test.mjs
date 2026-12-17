import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function fixture(days) {
  const records = new Map(days.map(day => [`itinerary:42:date:${day.date}`, structuredClone(day)]));
  const commits = [];
  const storage = {
    async getAll(prefix) { return [...records].filter(([key]) => key.startsWith(prefix)).map(([, value]) => structuredClone(value)); },
    async updateMany(updates) {
      commits.push(updates);
      updates.forEach(({ key, value }) => records.set(key, { ...records.get(key), ...value }));
    },
  };
  const source = readFileSync(new URL("../app/helpers/bookingItinerary.ts", import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require: () => ({ storage }) });
  return { ...exports, commits, items: date => records.get(`itinerary:42:date:${date}`)?.items ?? [] };
}

const flight = { id: 7, airline: "BA", flightNumber: "123", departure: "LHR", arrival: "JFK", date: "2026-06-01", time: "22:00", arrivalDate: "2026-06-02", arrivalTime: "01:00" };
const train = { id: 8, type: "Train", departure: "Paris", arrival: "Lyon", date: "2026-06-01", time: "09:00", arrivalTime: "11:00", details: "Seat 4" };
const museum = { id: 99, time: "12:00", activity: "Museum", location: "Town" };
const saved = [
  { date: "2026-06-01", day: 1, items: [museum, { id: 1, time: "22:00", activity: "🛫 Departure: BA 123", sourceId: "flight:7", createdByUid: "u1" }] },
  { date: "2026-06-02", day: 2, items: [{ id: 2, time: "01:00", activity: "Arrival: BA 123", sourceId: "flight:7" }] },
];

test("editing a flight updates both entries, keeps their names and moves changed dates in one save", async () => {
  const f = fixture(saved);
  await f.syncBookingEntries(42, f.flightEntries({ ...flight, flightNumber: "456", time: "08:00", arrivalDate: "2026-06-01", arrivalTime: "11:00" }));
  assert.equal(f.items("2026-06-01").map(item => `${item.time} ${item.activity}`).join("|"), "08:00 Departure: BA 456|11:00 Arrival: BA 456|12:00 Museum");
  assert.equal(f.items("2026-06-02").length, 0);
  assert.equal(f.items("2026-06-01")[0].id, 1);
  assert.equal(f.items("2026-06-01")[0].createdByUid, "u1");
  assert.equal(f.items("2026-06-01")[1].location, "JFK");
  assert.equal(f.commits.length, 1);
});

test("an entry renamed by the old edit bug is repaired, and can move to a new day", async () => {
  const f = fixture([{ date: "2026-06-01", items: [
    { id: 2, time: "05:00", activity: "Arrival: BA 123", sourceId: "flight:7" },
    { id: 1, time: "22:00", activity: "Flight: BA 123", sourceId: "flight:7" },
  ] }]);
  await f.syncBookingEntries(42, f.flightEntries({ ...flight, date: "2026-06-05", arrivalDate: "2026-06-06" }));
  assert.equal(f.items("2026-06-01").length, 0);
  assert.equal(f.items("2026-06-05")[0].activity, "Departure: BA 123");
  assert.equal(f.items("2026-06-06")[0].activity, "Arrival: BA 123");
});

test("transport updates both entries and an entry renamed by the user keeps its leg", async () => {
  const f = fixture([]);
  const [leave, arrive] = f.transportEntries(train);
  const g = fixture([{ date: "2026-06-01", items: [{ id: 1, ...leave.item }, { id: 2, ...arrive.item, activity: "Get to Lyon!" }, museum] }]);
  await g.syncBookingEntries(42, g.transportEntries({ ...train, arrival: "Nice", arrivalTime: "15:00" }));
  assert.equal(g.items("2026-06-01").map(item => `${item.time} ${item.activity}`).join("|"), "09:00 Leaving: Paris (Train)|12:00 Museum|15:00 Arriving: Nice (Train)");
});

test("deleted entries stay deleted, other bookings are untouched and hotels still sync", async () => {
  const f = fixture([saved[0]]);
  await f.syncBookingEntries(42, f.flightEntries(flight));
  assert.equal(f.items("2026-06-02").length, 0);
  await f.syncBookingEntries(42, f.transportEntries(train));
  assert.equal(f.commits.length, 1);
  const h = fixture([{ date: "2026-06-01", items: [{ id: 3, time: "15:00", activity: "Check-in: Old", sourceId: "hotel:5" }] }]);
  await h.syncBookingEntries(42, h.hotelEntries({ id: 5, name: "Ritz", address: "Paris", checkIn: "2026-06-03" }));
  assert.equal(h.items("2026-06-01").length, 0);
  assert.equal(h.items("2026-06-03")[0].activity, "Check-in: Ritz");
});

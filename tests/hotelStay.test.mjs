import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../app/helpers/hotelStay.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
function load(globals = {}) {
  const exports = {};
  vm.runInNewContext(code, { exports, ...globals });
  return exports;
}
const h = load();

const seg = (id, location, startDate, endDate) => ({ id, location, startDate, endDate, color: "" });
const area = (lat, lng, size = 0.1) => ({ centre: { lat, lng }, box: { north: lat + size, south: lat - size, east: lng + size, west: lng - size } });
const niseko = seg("n", "Niseko", "2027-03-20", "2027-03-26"), tokyo = seg("t", "Tokyo", "2027-03-27", "2027-04-04");
const areas = { n: area(42.80, 140.69), t: area(35.68, 139.69, 0.3) };
const kutchan = { name: "Park Hyatt", address: "Iwaobetsu, Kutchan, Abuta District, Hokkaido, Japan", point: { lat: 42.85, lng: 140.63 } };
const dates = stay => `${stay.checkIn} ${stay.checkOut}`;

test("check-out is the day you move on", () => {
  assert.equal(dates(h.stayDates(niseko, [niseko, tokyo])), "2027-03-20 2027-03-27"); // Tokyo starts the day after
  assert.equal(dates(h.stayDates(tokyo, [niseko, tokyo])), "2027-03-27 2027-04-04"); // Last stop: going home
  const sameDay = seg("s", "Sapporo", "2027-03-26", "2027-03-28");
  assert.equal(dates(h.stayDates(niseko, [niseko, sameDay, tokyo])), "2027-03-20 2027-03-26");
  const monthEnd = seg("m", "Kyoto", "2027-03-29", "2027-03-31"), april = seg("a", "Osaka", "2027-04-01", "2027-04-02");
  assert.equal(dates(h.stayDates(monthEnd, [monthEnd, april])), "2027-03-29 2027-04-01");
});

test("hotels are matched by distance, even when the address names another town", () => {
  assert.equal(h.segmentForHotel(kutchan, [niseko, tokyo], areas)?.id, "n");
  assert.equal(h.segmentForHotel({ name: "Hilton", address: "Osaka", point: { lat: 34.69, lng: 135.5 } }, [niseko, tokyo], areas), undefined);
  // Kyoto and Osaka are close together, so the nearer one wins
  const kyoto = seg("k", "Kyoto", "2027-04-01", "2027-04-02"), osaka = seg("o", "Osaka", "2027-04-02", "2027-04-04");
  assert.equal(h.segmentForHotel({ name: "", address: "", point: { lat: 34.7, lng: 135.49 } }, [kyoto, osaka], { k: area(35.01, 135.77), o: area(34.69, 135.5) })?.id, "o");
});

test("a whole region matches, but a closer town comes first", () => {
  const hokkaido = seg("h", "Hokkaido", "2027-03-18", "2027-03-20");
  const all = { ...areas, h: area(43.5, 142.8, 2.5) };
  assert.equal(h.segmentForHotel(kutchan, [hokkaido], all)?.id, "h");
  assert.equal(h.segmentForHotel(kutchan, [hokkaido, niseko], all)?.id, "n");
});

test("the address is used when the map lookup is missing", () => {
  assert.equal(h.segmentForHotel({ name: "Inn", address: "1 Chome, Shinjuku, Tōkyō, Japan" }, [niseko, tokyo], {})?.id, "t");
  const york = seg("y", "York, UK", "2027-01-01", "2027-01-02");
  assert.equal(h.segmentForHotel({ name: "Inn", address: "Yorkshire" }, [york], {}), undefined);
});

test("a place visited twice uses the visit without a confirmed hotel", () => {
  const back = seg("b", "Tokyo", "2027-04-10", "2027-04-12");
  const all = { ...areas, b: areas.t };
  const hotel = { name: "", address: "", point: { lat: 35.7, lng: 139.7 } };
  const pick = booked => h.segmentForHotel(hotel, [tokyo, back], all, booked)?.id;
  assert.equal(pick([]), "t");
  assert.equal(pick([{ status: "potential", checkIn: "2027-03-27", checkOut: "2027-04-04" }]), "t");
  assert.equal(pick([{ status: "confirmed", checkIn: "2027-03-27", checkOut: "2027-04-04" }]), "b");
  assert.equal(pick([{ status: "confirmed", checkIn: "2027-03-20", checkOut: "2027-03-27" }]), "t"); // Leaves the day this one starts
  assert.equal(pick([{ status: "confirmed", checkIn: "2027-03-27", checkOut: "2027-04-30" }]), "t");
});

test("unfinished locations are ignored and the rest put in order", () => {
  const list = [tokyo, seg("x", "", "2027-01-01", "2027-01-02"), seg("y", "Rome", "2027-02-02", "2027-02-01"), seg("z", "Rome", "", ""), niseko];
  assert.equal(h.usableSegments(list).map(segment => segment.id).join(), "n,t");
  assert.equal(h.usableSegments(undefined).length, 0);
});

test("areas are joined, and looked up once unless the lookup failed", async () => {
  assert.equal(JSON.stringify(h.joinBoxes([areas.n.box, areas.t.box])), JSON.stringify({ north: 42.9, south: 35.38, east: 140.79, west: 139.39 }));
  assert.equal(h.joinBoxes([]), undefined);
  let calls = 0, fails = true;
  class Geocoder {
    async geocode() {
      calls++;
      if (fails) throw new Error("denied");
      return { results: [{ geometry: { location: { toJSON: () => areas.n.centre }, viewport: { toJSON: () => areas.n.box } } }] };
    }
  }
  const { locateArea } = load({ google: { maps: { Geocoder } }, console: { warn() {} } });
  assert.equal(await locateArea("Niseko, Japan"), null);
  fails = false;
  assert.equal((await locateArea("Niseko, Japan")).centre.lat, 42.8);
  await locateArea("Niseko, Japan");
  assert.equal(calls, 2);
});

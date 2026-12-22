import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../app/helpers/globe.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const g = {};
vm.runInNewContext(code, { exports: g });

// A stand-in for Google: a few known places, each with what kind of place it is and its country
const PLACES = {
  "USA": [39.8, -98.6, ["country", "political"], "US"],
  "New York, USA": [40.71, -74.01, ["locality", "political"], "US"],
  "Japan": [36.2, 138.3, ["country", "political"], "JP"],
  "Niseko-Tokyo, Japan": [36.2, 138.3, ["country", "political"], "JP"], // Google can't place both, so gives the country
  "Niseko, Japan": [42.8, 140.69, ["locality", "political"], "JP"],
  "Portugal": [39.4, -8.2, ["country", "political"], "PT"],
  "Lisbon, Portugal": [38.72, -9.14, ["locality", "political"], "PT"],
  "Sapporo, Japan": [43.06, 141.35, ["locality", "political"], "JP"],
  "Paris": [48.86, 2.35, ["locality", "political"], "FR"],
  "Girls, USA": [7.5, 134.6, ["locality", "political"], "PW"], // A real place with that name, in another country
};
const asked = [];
const geocode = async query => {
  asked.push(query);
  const place = PLACES[query];
  if (!place) throw new Error("ZERO_RESULTS");
  const [lat, lng, kinds, country] = place;
  return { point: { lat, lng }, kinds, country };
};
const trip = (destination, country, segments = []) => ({ destination, country, segments });
const names = (...args) => [...g.nameGuesses(...args)];
const where = async t => { const point = await g.findTripPlace(t, geocode); return point && `${point.lat},${point.lng}`; };

test("the trip's name is cleaned into place names", () => {
  assert.deepEqual(names("Niseko-Tokyo 2027", "Japan"), ["Niseko-Tokyo", "Niseko"]);
  assert.deepEqual(names("Lisbon weekend", "Portugal"), ["Lisbon"]);
  assert.deepEqual(names("Friends in Seoul", "South Korea"), ["Seoul"]);
  assert.deepEqual(names("New York City Trip '26", "USA"), ["New York City"]);
  assert.deepEqual(names("Christmas in Vienna & Prague", "Austria"), ["Vienna & Prague", "Vienna"]);
  assert.deepEqual(names("Japan 2027", "Japan"), [], "a name that is just the country adds nothing");
  assert.deepEqual(names("Summer holiday 2027", ""), []);
});

test("a city in a big country lands on the city, not the middle of the country", async () => {
  assert.equal(await where(trip("New York", "USA")), "40.71,-74.01");
});

test("a name with two places uses the first one Google can place", async () => {
  assert.equal(await where(trip("Niseko-Tokyo 2027", "Japan")), "42.8,140.69");
  assert.equal(await where(trip("Lisbon weekend", "Portugal")), "38.72,-9.14");
});

test("the first stop still comes first", async () => {
  assert.equal(await where(trip("Niseko-Tokyo 2027", "Japan", [
    { id: "b", location: "Tokyo", startDate: "2027-03-27", endDate: "2027-04-04", color: "" },
    { id: "a", location: "Sapporo", startDate: "2027-03-20", endDate: "2027-03-26", color: "" },
  ])), "43.06,141.35");
});

test("a name that isn't a place, or is somewhere outside the country, falls back to the country", async () => {
  assert.equal(await where(trip("Girls", "USA")), "39.8,-98.6");
  assert.equal(await where(trip("Our big adventure", "USA")), "39.8,-98.6");
});

test("without a country the name alone is used", async () => {
  assert.equal(await where(trip("Paris", "")), "48.86,2.35");
  assert.equal(await where(trip("Somewhere", "")), null);
});

test("a trip is looked up again when its name, first stop or country changes", () => {
  const before = g.placeKey(trip("USA trip", "USA"));
  assert.notEqual(g.placeKey(trip("New York", "USA")), before);
  assert.notEqual(g.placeKey(trip("USA trip", "Canada")), before);
  assert.equal(g.placeKey(trip("", "")), "");
  const saved = { ...trip("New York", "USA"), globe: { lat: 1, lng: 2, query: g.placeKey(trip("New York", "USA")) } };
  assert.equal(g.needsPlace(saved), false);
  assert.equal(g.needsPlace({ ...saved, destination: "Boston" }), true);
  assert.equal(g.needsPlace({ ...trip("New York", "USA"), isPendingInvite: true }), false);
});

test("the globe turns the short way round to face a place", () => {
  assert.equal(g.nearestLng(350, 10), 370);
  assert.equal(g.nearestLng(-170, 170), -190);
  assert.equal(g.nearestLng(720 + 30, 40), 760);
});

test("a place the globe faces sits in the middle, facing you", () => {
  for (const place of [{ lat: 35.68, lng: 139.69 }, { lat: 38.72, lng: -9.14 }, { lat: -50.94, lng: -73.41 }, { lat: 0, lng: 180 }]) {
    for (const zoom of [1, 1.2]) {
      const { x, y, depth } = g.pinPosition(place, { lng: place.lng + 720, lat: place.lat, zoom });
      assert.ok(Math.abs(x - 0.5) < 1e-9 && Math.abs(y - 0.5) < 1e-9, `${place.lat},${place.lng} lands at ${x},${y}`);
      assert.ok(Math.abs(depth - 1) < 1e-9);
    }
  }
});

test("the far side of the globe is out of sight, and the edge is at depth 0", () => {
  const view = { lng: 0, lat: 0, zoom: 1 };
  assert.ok(g.pinPosition({ lat: 0, lng: 180 }, view).depth < -0.99);
  const east = g.pinPosition({ lat: 0, lng: 90 }, view);
  assert.ok(Math.abs(east.depth) < 1e-9);
  assert.ok(Math.abs(east.x - 0.9) < 1e-9, "east is on the right, at the edge");
  const north = g.pinPosition({ lat: 60, lng: 0 }, view);
  assert.ok(north.y < 0.5 && Math.abs(north.x - 0.5) < 1e-9, "north is up");
});

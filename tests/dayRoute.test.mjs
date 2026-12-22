import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../app/helpers/dayRoute.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const r = {};
vm.runInNewContext(code, { exports: r });

const stop = (sourceId, leg, lat = 0, lng = 0) => ({ lat, lng, sourceId, leg });

test("a confirmed flight's departure to its arrival is drawn as a flight", () => {
  assert.equal(r.legKind(stop("flight:4", "departure"), stop("flight:4", "arrival")), "flight");
});

test("a confirmed transport's departure to its arrival is drawn as a straight journey", () => {
  assert.equal(r.legKind(stop("transport:9", "departure"), stop("transport:9", "arrival")), "transport");
});

test("everything else follows the roads", () => {
  // Hotel or place to a station, a station to a place, and two stops that are not one booking
  assert.equal(r.legKind(stop("hotel:1"), stop("transport:9", "departure")), "road");
  assert.equal(r.legKind(stop("transport:9", "arrival"), stop("place:3")), "road");
  assert.equal(r.legKind(stop("flight:4", "departure"), stop("flight:5", "arrival")), "road");
  assert.equal(r.legKind(stop("flight:4", "arrival"), stop("flight:4", "departure")), "road", "backwards is not the journey");
  assert.equal(r.legKind(stop(undefined), stop(undefined)), "road", "stops added by hand");
  assert.equal(r.legKind(stop("place:2", "departure"), stop("place:2", "arrival")), "road");
});

test("a journey line runs from one end to the other; only flights bow", () => {
  const from = stop("x", "departure", 51.5, -0.1), to = stop("x", "arrival", 40.7, -74);
  for (const kind of ["flight", "transport"]) {
    const line = r.journeyLine(from, to, kind, 10);
    assert.deepEqual([...line[0]], [-0.1, 51.5]);
    assert.ok(Math.abs(line[10][0] - -74) < 1e-9 && Math.abs(line[10][1] - 40.7) < 1e-9);
    const middle = (51.5 + 40.7) / 2;
    if (kind === "flight") assert.ok(line[5][1] > middle + 1, "the flight arcs");
    else assert.ok(Math.abs(line[5][1] - middle) < 1e-9, "transport is straight");
  }
});

test("drawing a route bit by bit keeps the gaps between its pieces", () => {
  const pieces = [[[0, 0], [1, 1], [2, 2]], [[5, 5], [6, 6]]];
  const plain = value => JSON.parse(JSON.stringify(value));
  assert.deepEqual(plain(r.drawnSoFar(pieces, 1)), [], "one point is not a line yet");
  assert.deepEqual(plain(r.drawnSoFar(pieces, 2)), [[[0, 0], [1, 1]]]);
  assert.deepEqual(plain(r.drawnSoFar(pieces, 4)), [[[0, 0], [1, 1], [2, 2]]], "the second piece starts on its own");
  assert.deepEqual(plain(r.drawnSoFar(pieces, 99)), plain(pieces), "never joined across the gap");
});

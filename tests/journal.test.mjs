import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function load(path, modules = {}) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require: id => modules[id] });
  return exports;
}
const j = load("../app/helpers/journal.ts", { "./bookingItinerary": load("../app/helpers/bookingItinerary.ts", { "../../firebaseStore": {} }) });

const date = "2027-04-17";
const item = (id, activity, extra = {}) => ({ id, activity, time: "10:00", location: "", iconType: "visit", ...extra });
const items = [
  item(1, "Coffee"),
  item(2, "Leaving: Tokyo (Shinkansen)", { sourceId: "transport:9", leg: "departure" }),
  item(3, "Lunch on board"),
  item(4, "Arriving: Kyoto (Shinkansen)", { sourceId: "transport:9", leg: "arrival" }),
  item(5, "Nishiki Market", { sourceId: "place:50" }),
];
const places = [{ id: 50, name: "Nishiki Market", imageUrl: "nishiki.jpg", imageCredit: null }];
const photo = (id, extra = {}) => ({ id, url: `${id}.jpg`, caption: "", location: "", date, ...extra });
const album = [photo(70, { location: "Nishiki Market, Kyoto" }), photo(71, { location: "Kyoto" }), photo(72, { date: "2027-04-18" })];
const stops = j.journalStops(items, [{ id: 9, type: "Shinkansen" }]);
const photos = j.journalPhotos(items, places, album, date);
const layout = (doc = {}) => j.layoutJournal(stops, photos, { date, ...doc });
const trailList = page => page.trails.map(trail => `${trail.from}-${trail.to}:${trail.mode}`).join(" ");

test("place pictures and that day's album photos are placed, beside their place when it is named", () => {
  assert.equal(photos.map(entry => `${entry.key}>${entry.stopId}`).join(" "), "place-5>5 photo-70>5 photo-71>null");
});

test("trails join places in order and follow the booking that connects them", () => {
  assert.equal(trailList(layout()), "1-2:walk 2-3:train 3-4:train 4-5:walk");
  assert.equal(trailList(layout({ modes: { "1_2": "road" } })), "1-2:road 2-3:train 3-4:train 4-5:walk");
  for (const [type, mode] of [["Metro", "train"], ["Bus", "road"], ["Ferry", "ferry"], ["Taxi", "road"], ["JR line", "train"]]) assert.equal(j.transportMode(type), mode, type);
});

test("removing a place joins its neighbours, takes its pictures and can be undone", () => {
  const removedMiddle = layout({ stops: { 3: { hidden: true } } });
  assert.equal(trailList(removedMiddle), "1-2:walk 2-4:train 4-5:walk");
  const doc = { date, stops: { 5: { hidden: true } } };
  const page = j.layoutJournal(stops, photos, doc);
  assert.equal(trailList(page), "1-2:walk 2-3:train 3-4:train");
  assert.equal(page.photos.map(entry => entry.id).join(), "photo-71");
  assert.equal(page.hidden, 1);
  const restored = j.layoutJournal(stops, photos, j.mergeJournal(doc, j.restorePatch(doc)));
  assert.equal(restored.photos.length, 3);
  assert.equal(restored.hidden, 0);
});

test("removing a place re-flows the rest into its space", () => {
  const before = layout(), after = layout({ stops: { 1: { hidden: true } } });
  assert.ok(Math.abs(after.stops[0].y - before.stops[0].y) < 30); // The second place takes the first row
  assert.ok(after.stops.at(-1).y < before.stops.at(-1).y - 100); // The last place moves up a row
});

test("moving a place carries its photos and re-routes only its own trails", () => {
  const before = layout(), after = layout({ stops: { 5: { x: 500, y: 900, side: "left" } } });
  const at = (page, id) => page.photos.find(entry => entry.id === id);
  const stop = after.stops[4];
  assert.equal(`${stop.x},${stop.y}`, "500,900");
  assert.ok(Math.abs(at(after, "place-5").y - 900) < 60);
  assert.notEqual(after.trails[3].path, before.trails[3].path);
  assert.ok(after.trails[3].path.endsWith("500 900"));
  assert.equal(after.trails[0].path, before.trails[0].path);
  // A photo moved by hand keeps its place relative to the stop
  const moved = { photos: { "place-5": { x: 30, y: 40, to: "5" } } };
  assert.equal(at(layout({ ...moved, stops: { 5: { x: 500, y: 900 } } }), "place-5").x, 530);
  assert.equal(at(layout({ ...moved, stops: { 5: { x: 300, y: 900 } } }), "place-5").x, 330);
});

test("automatic pages never overlap pictures, text or the page edge", () => {
  for (let count = 0; count <= 9; count++) for (let pictures = 0; pictures <= 5; pictures++) for (const loose of [0, 1, 3, 9]) {
    const dayItems = Array.from({ length: count }, (_, i) => item(1000 + i, `Stop ${i}`));
    const dayPhotos = [
      ...dayItems.flatMap((entry, i) => Array.from({ length: (i * 2 + pictures) % 6 }, (_, n) => ({ key: `p${i}-${n}`, url: "a", caption: "", stopId: String(entry.id) }))),
      ...Array.from({ length: loose }, (_, n) => ({ key: `l${n}`, url: "a", caption: "", stopId: null })),
    ];
    const page = j.layoutJournal(j.journalStops(dayItems, []), dayPhotos, { date });
    const boxes = [
      ...page.photos.map(entry => ({ name: entry.id, x: entry.x, y: entry.y, w: entry.w, h: entry.h })),
      ...page.stops.map(stop => ({ name: `text ${stop.id}`, x: stop.x + stop.labelDx, y: stop.y + 20, w: j.LABEL_W, h: 140 })),
    ];
    boxes.forEach((a, i) => {
      assert.ok(a.x >= 0 && a.x + a.w <= j.PAGE_W && a.y >= 0 && a.y + a.h <= page.height, `${a.name} is off the page (${count}/${pictures}/${loose})`);
      for (const b of boxes.slice(i + 1)) {
        const overlap = Math.min(a.x + a.w - b.x, b.x + b.w - a.x, a.y + a.h - b.y, b.y + b.h - a.y);
        assert.ok(overlap <= 6, `${a.name} overlaps ${b.name} by ${overlap} (${count}/${pictures}/${loose})`);
      }
    });
  }
});

test("text and pictures stay on the page when a place is moved to its edge", () => {
  for (const x of [0, 1100]) for (const side of ["left", "right"]) {
    const page = layout({ stops: { 5: { x, y: 300, side } } });
    const stop = page.stops[4];
    assert.ok(stop.x + stop.labelDx >= 0 && stop.x + stop.labelDx + j.LABEL_W <= j.PAGE_W);
    for (const entry of page.photos) assert.ok(entry.x >= 0 && entry.x + entry.w <= j.PAGE_W, entry.id);
  }
});

test("tidying forgets positions but keeps removals, added images and travel choices", () => {
  const doc = {
    date, stops: { 1: { x: 5, y: 5, hidden: true }, 2: { x: 9, y: 9 } }, photos: { "place-5": { x: 1, y: 1, to: "5" } },
    images: { "img-1": { url: "a.png", x: 10, y: 10, w: 100, rot: 0, z: 1, framed: false, ratio: 0.5 } }, modes: { "1_2": "road" },
  };
  const tidy = j.tidyJournal(doc);
  assert.equal(JSON.stringify(tidy), JSON.stringify({ date, stops: { 1: { hidden: true } }, photos: {}, images: doc.images, modes: doc.modes, texts: {} }));
  const image = j.layoutJournal([], [], tidy).photos[0];
  assert.equal(`${image.w}x${image.h}`, "100x50");
});

test("journey notes stay off the journal, other notes stay on", () => {
  const notes = j.journalStops([
    item(1, "Leaving: Tokyo (Shinkansen)", { sourceId: "transport:9", leg: "departure", notes: "Platform 14" }),
    item(2, "Departure: JL1", { sourceId: "flight:3", leg: "departure", notes: "Arriving at LHR" }),
    item(3, "Bus to the hotel", { iconType: "transport", notes: "Stop B" }),
    item(4, "Nishiki Market", { sourceId: "place:50", notes: "Pickled plums" }),
  ], []).map(stop => stop.note);
  assert.equal(notes.join("|"), "|||Pickled plums");
});

test("hotel confirmation numbers stay off the journal, other hotel notes stay on", () => {
  const notes = j.journalStops([
    item(1, "Check in", { sourceId: "hotel:4", iconType: "hotel", notes: "Conf: ABC123" }),
    item(2, "Check in", { sourceId: "hotel:4", iconType: "hotel", notes: "Conf: ABC123\nLovely view" }),
  ], []).map(stop => stop.note);
  assert.equal(notes.join("|"), "|Lovely view");
});

test("the vehicle picture sits by the start of the trail, away from the text", () => {
  const right = j.trailPath({ x: 200, y: 300 }, { x: 800, y: 300 }, "road").icon;
  const left = j.trailPath({ x: 800, y: 300 }, { x: 200, y: 300 }, "road").icon;
  const under = j.trailPath({ x: 200, y: 300, label: "above" }, { x: 800, y: 300 }, "road").icon;
  assert.ok(right.x > 200 && right.x < 260 && right.y < 290 && !right.flip);
  assert.ok(left.x < 800 && left.x > 740 && left.y < 290 && left.flip);
  assert.ok(under.y > 300);
});

test("a moved vehicle picture keeps its size and angle, and follows its place", () => {
  const icon = doc => layout(doc).trails.find(trail => trail.id === "2_3").icon;
  const auto = icon();
  const icons = { "2_3": { x: 30, y: 50, w: 90, rot: 25 } };
  const moved = icon({ icons });
  assert.equal([moved.x - auto.x, moved.y - auto.y, moved.w, moved.rot].join(), "30,50,90,25");
  const place = layout().stops.find(stop => stop.id === "2");
  const followed = icon({ icons, stops: { 2: { x: place.x - 100, y: place.y + 40, side: place.side } } });
  assert.ok(followed.x < moved.x - 60 && followed.y > moved.y);
  const merged = j.mergeJournal({ date, icons }, { icons: { "3_4": { rot: 10 } } });
  assert.equal(Object.keys(merged.icons).join(), "2_3,3_4");
  assert.equal(j.tidyJournal({ date, icons }).icons, undefined);
});

test("added text survives tidying, stays on the page, and can be removed and restored", () => {
  const texts = { "text-1": { text: "Best day yet", x: 5000, y: -50, size: 20, rot: 10 } };
  const doc = j.tidyJournal({ date, texts });
  const text = layout(doc).texts[0];
  assert.equal(text.text, "Best day yet");
  assert.ok(text.x < j.PAGE_W && text.y === 0);
  const removed = j.mergeJournal(doc, { texts: { "text-1": { hidden: true } } });
  assert.equal(layout(removed).texts.length, 0);
  assert.equal(layout(removed).hidden, 1);
  assert.equal(layout(j.mergeJournal(removed, j.restorePatch(removed))).texts[0].text, "Best day yet");
  assert.ok(layout({ texts: { low: { text: "a\nb", x: 0, y: 3000, size: 20, rot: 0 } } }).height > 3052);
});

test("a text entry with no words is skipped instead of breaking the page", () => {
  assert.equal(layout({ texts: { broken: { x: 10, y: 10, size: 20, rot: 0 } } }).texts.length, 0);
});

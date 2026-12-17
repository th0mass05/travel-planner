import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function load(path, globals = {}, modules = {}) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require: id => modules[id], URL, ...globals });
  return exports;
}
const h = load("../app/helpers/tripHeader.ts");
const labels = (destination, country = "", segments = [], places = []) => h.headerIdeas({ destination, country, segments }, places).all.map(idea => idea.label).join("|");

test("header ideas come from the places in a trip's name", () => {
  assert.equal(labels("Niseko-Tokyo 2027", "Japan"), "Niseko|Tokyo|Japan");
  assert.equal(labels("Paris to Rome & Florence"), "Paris|Rome|Florence");
  assert.equal(labels("Japan Honeymoon 2026", "Japan"), "Japan");
  assert.equal(labels("Aix-en-Provence", "France"), "Aix-en-Provence|France");
  assert.equal(labels("Saint-Denis", "France"), "Saint-Denis|France");
  assert.equal(labels("New York", "USA"), "New York|USA");
  assert.equal(labels("東京 2027"), "東京");
  assert.equal(labels(""), "");
});

test("header ideas include trip locations and saved sights, but not restaurants", () => {
  const segments = [{ location: "Tokyo, Japan" }, { location: "Sapporo" }];
  const places = [
    { name: "Ichiran", category: "eat" }, { name: "Teamlab", category: "visit" },
    { name: "Senso-ji", category: "culture", confirmed: true }, { name: "tokyo", category: "visit" }, { category: "visit" },
  ];
  assert.equal(labels("Tokyo", "Japan", segments, places), "Tokyo|Sapporo|Senso-ji|Teamlab|Japan");
  const { first } = h.headerIdeas({ destination: "Tokyo", country: "Japan", segments }, places);
  assert.equal(first.length, 4);
  assert.equal(`${first[0].query},${first[0].namedOnly}`, "Tokyo Japan,false");
  assert.equal(`${first[2].query},${first[2].namedOnly}`, "Senso-ji,true");
});

test("the header falls back to the main photo, and only credits its own photo", () => {
  const credit = { source: "unsplash", name: "A", link: "https://unsplash.com/@a" };
  const main = h.headerPhoto({ imageUrl: "main.jpg", headerImageUrl: "", headerCredit: credit });
  assert.equal(`${main.url} ${main.credit} ${h.cssPosition(main.position)}`, "main.jpg null 50% 50%");
  const own = h.headerPhoto({ imageUrl: "main.jpg", headerImageUrl: "own.jpg", headerCredit: credit, headerPosition: { x: 10, y: 0 } });
  assert.equal(`${own.url} ${own.credit.name} ${h.cssPosition(own.position)}`, "own.jpg A 10% 0%");
  assert.equal(h.cssPosition(undefined), "50% 50%");
});

test("only Unsplash links are widened", () => {
  assert.equal(h.wideUrl("https://images.unsplash.com/photo-1?ixid=abc&w=1080"), "https://images.unsplash.com/photo-1?ixid=abc&w=1920");
  assert.equal(h.wideUrl("https://example.com/a.jpg?w=10"), "https://example.com/a.jpg?w=10");
});

test("trip photos are uploaded, and a smaller copy is kept if that fails", async () => {
  let uploads = 0, works = true;
  const firebase = {
    getStorage: () => ({}), ref: (_, path) => path, getDownloadURL: async path => `https://files/${path}`,
    uploadString: async () => { uploads++; if (!works) throw new Error("denied"); },
  };
  class Image { naturalWidth = 4000; naturalHeight = 3000; set src(_) { queueMicrotask(() => this.onload()); } }
  const widths = [];
  const document = { createElement: () => ({ getContext: () => ({ fillRect() {}, drawImage() {} }), toDataURL() { widths.push(this.width); return `data:${"x".repeat(this.width * 400)}`; } }) };
  const { storeTripImage } = load("../app/helpers/tripImages.ts", { Image, document, console: { warn() {} } }, { "firebase/storage": firebase });

  assert.equal(await storeTripImage(5, "https://already/there.jpg"), "https://already/there.jpg");
  assert.equal(await storeTripImage(5, ""), "");
  assert.equal(uploads, 0);
  assert.match(await storeTripImage(5, "data:abc"), /^https:\/\/files\/trips\/5\//);
  works = false;
  const inline = await storeTripImage(5, "data:abc");
  assert.ok(inline.startsWith("data:") && inline.length < 450_000);
  assert.equal(widths.join(), "1600,1280,960");
});
